import http from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app.js';

function startFakeUpstream() {
  let callCount = 0;
  const callsByPath = new Map();

  const server = http.createServer(async (req, res) => {
    callCount++;
    callsByPath.set(req.url, (callsByPath.get(req.url) ?? 0) + 1);

    const url = new URL(req.url, 'http://127.0.0.1');

    if (url.pathname === '/slow') {
      await delay(80);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, callNumber: callCount }));
      return;
    }

    if (url.pathname === '/no-store') {
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ secret: callCount }));
      return;
    }

    if (url.pathname === '/max-age-1') {
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=1',
      });
      res.end(JSON.stringify({ seq: callCount }));
      return;
    }

    if (url.pathname === '/max-age-0') {
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'max-age=0',
      });
      res.end(JSON.stringify({ seq: callCount }));
      return;
    }

    if (url.pathname === '/error') {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'upstream failure' }));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/items') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const bodyText = Buffer.concat(chunks).toString('utf8');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ echoed: JSON.parse(bodyText || '{}'), seq: callCount }));
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'application/json',
      'X-Upstream-Header': 'preserved',
    });
    res.end(
      JSON.stringify({
        path: url.pathname,
        query: url.search,
        seq: callCount,
      })
    );
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        getCallCount: () => callCount,
        getCallsFor: (path) => callsByPath.get(path) ?? 0,
        resetCounts: () => {
          callCount = 0;
          callsByPath.clear();
        },
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

describe('Express Caching Proxy Server', () => {
  let upstream;
  let instance;

  beforeAll(async () => {
    upstream = await startFakeUpstream();
  });

  afterAll(async () => {
    await upstream.close();
  });

  beforeEach(() => {
    upstream.resetCounts();
    instance = createApp({
      upstreamUrl: upstream.url,
      capacity: 10,
      policy: 'lru',
      cleanupIntervalMs: 0,
    });
  });

  afterEach(() => {
    instance?.close();
  });

  it('caches GET 200 responses with X-Cache HIT/MISS and sorted query string keys', async () => {
    const first = await request(instance.app).get('/proxy/items?b=2&a=1');
    expect(first.status).toBe(200);
    expect(first.headers['x-cache']).toBe('MISS');
    expect(first.headers['x-upstream-header']).toBe('preserved');
    expect(first.body.seq).toBe(1);

    // Same query params in reverse order should match canonical cache key and HIT
    const second = await request(instance.app).get('/proxy/items?a=1&b=2');
    expect(second.status).toBe(200);
    expect(second.headers['x-cache']).toBe('HIT');
    expect(second.body.seq).toBe(1);
    expect(upstream.getCallCount()).toBe(1);

    // Non-GET and non-200 responses are never cached
    const postRes1 = await request(instance.app).post('/proxy/items').send({ name: 'test' });
    const postRes2 = await request(instance.app).post('/proxy/items').send({ name: 'test' });
    expect(postRes1.headers['x-cache']).toBe('MISS');
    expect(postRes2.headers['x-cache']).toBe('MISS');
    expect(postRes2.body.seq).toBe(3);

    const err1 = await request(instance.app).get('/proxy/error');
    const err2 = await request(instance.app).get('/proxy/error');
    expect(err1.status).toBe(500);
    expect(err1.headers['x-cache']).toBe('MISS');
    expect(err2.headers['x-cache']).toBe('MISS');
    expect(upstream.getCallCount()).toBe(5);
  });

  it('respects Cache-Control no-store, max-age=0, max-age=1, and DEFAULT_TTL_MS', async () => {
    // no-store is never cached
    const ns1 = await request(instance.app).get('/proxy/no-store');
    const ns2 = await request(instance.app).get('/proxy/no-store');
    expect(ns1.headers['x-cache']).toBe('MISS');
    expect(ns2.headers['x-cache']).toBe('MISS');
    expect(ns2.body.secret).toBe(2);

    // max-age=0 is never served from cache
    const ma0a = await request(instance.app).get('/proxy/max-age-0');
    const ma0b = await request(instance.app).get('/proxy/max-age-0');
    expect(ma0a.headers['x-cache']).toBe('MISS');
    expect(ma0b.headers['x-cache']).toBe('MISS');

    // max-age=1 caches for 1 second then expires
    const ma1a = await request(instance.app).get('/proxy/max-age-1');
    const ma1b = await request(instance.app).get('/proxy/max-age-1');
    expect(ma1a.headers['x-cache']).toBe('MISS');
    expect(ma1b.headers['x-cache']).toBe('HIT');
    expect(ma1b.body.seq).toBe(ma1a.body.seq);

    await delay(1050);
    const ma1c = await request(instance.app).get('/proxy/max-age-1');
    expect(ma1c.headers['x-cache']).toBe('MISS');
    expect(ma1c.body.seq).toBeGreaterThan(ma1a.body.seq);

    // Fallback DEFAULT_TTL_MS when upstream sends no Cache-Control
    instance.close();
    instance = createApp({
      upstreamUrl: upstream.url,
      capacity: 10,
      policy: 'lru',
      defaultTtlMs: 50,
      cleanupIntervalMs: 0,
    });
    const def1 = await request(instance.app).get('/proxy/default-ttl');
    const def2 = await request(instance.app).get('/proxy/default-ttl');
    expect(def1.headers['x-cache']).toBe('MISS');
    expect(def2.headers['x-cache']).toBe('HIT');
    await delay(80);
    const def3 = await request(instance.app).get('/proxy/default-ttl');
    expect(def3.headers['x-cache']).toBe('MISS');
  });

  it('coalesces concurrent misses on the same key into a single upstream call', async () => {
    const responses = await Promise.all(
      Array.from({ length: 8 }, () => request(instance.app).get('/proxy/slow'))
    );

    expect(upstream.getCallCount()).toBe(1);
    for (const res of responses) {
      expect(res.status).toBe(200);
      expect(res.headers['x-cache']).toBe('MISS');
      expect(res.body.callNumber).toBe(1);
    }

    // Subsequent request hits cache with still only 1 upstream call total
    const after = await request(instance.app).get('/proxy/slow');
    expect(after.headers['x-cache']).toBe('HIT');
    expect(upstream.getCallCount()).toBe(1);

    const stats = await request(instance.app).get('/api/stats');
    expect(stats.body.upstreamCalls).toBe(1);
    expect(stats.body.misses).toBe(8);
    expect(stats.body.hits).toBe(1);
  });

  it('supports policy switching, capacity shrinking, cache clear, stats, events, CORS, and input validation', async () => {
    // Health & CORS
    const health = await request(instance.app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    expect(health.status).toBe(200);
    expect(health.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(health.body.status).toBe('ok');

    // Populate 3 items
    await request(instance.app).get('/proxy/a');
    await request(instance.app).get('/proxy/b');
    await request(instance.app).get('/proxy/c');
    await request(instance.app).get('/proxy/a'); // hit

    // Switch policy from lru -> fifo -> lfu preserving entries
    const switchRes = await request(instance.app).post('/api/policy').send({ policy: 'fifo' });
    expect(switchRes.status).toBe(200);
    expect(switchRes.body.policy).toBe('fifo');
    expect(switchRes.body.size).toBe(3);

    // Shrink capacity from 10 to 2 -> evicts 1 item
    const capRes = await request(instance.app).post('/api/capacity').send({ capacity: 2 });
    expect(capRes.status).toBe(200);
    expect(capRes.body.capacity).toBe(2);
    expect(capRes.body.size).toBe(2);
    expect(capRes.body.evictions).toBe(1);

    // Check /api/stats shape
    const statsRes = await request(instance.app).get('/api/stats');
    expect(statsRes.status).toBe(200);
    expect(statsRes.body).toMatchObject({
      policy: 'fifo',
      capacity: 2,
      size: 2,
      hits: 1,
      misses: 3,
      hitRate: 0.25,
      evictions: 1,
      upstreamCalls: 3,
    });
    expect(typeof statsRes.body.avgHitLatencyMs).toBe('number');
    expect(typeof statsRes.body.avgMissLatencyMs).toBe('number');
    expect(statsRes.body.topKeys[0]).toEqual({ key: 'GET /a', count: 2 });

    // Check /api/events?limit=2
    const eventsRes = await request(instance.app).get('/api/events?limit=2');
    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.events).toHaveLength(2);
    expect(eventsRes.body.events[0]).toHaveProperty('ts');
    expect(eventsRes.body.events[0]).toHaveProperty('key', 'GET /a');
    expect(eventsRes.body.events[0]).toHaveProperty('result', 'HIT');

    // Check /api/cache/clear
    const clearRes = await request(instance.app).post('/api/cache/clear');
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.size).toBe(0);

    // Validation errors -> 400
    expect((await request(instance.app).post('/api/policy').send({ policy: 'random' })).status).toBe(400);
    expect((await request(instance.app).post('/api/capacity').send({ capacity: 0 })).status).toBe(400);
    expect((await request(instance.app).post('/api/capacity').send({ capacity: '10' })).status).toBe(400);
    expect((await request(instance.app).get('/api/events?limit=0')).status).toBe(400);
    expect((await request(instance.app).post('/api/replay').send({})).status).toBe(400);
  });

  it('replays recorded trace on POST /api/replay and recommends the winning policy', async () => {
    // Record 60 requests: 'hot' repeatedly plus 10 distinct keys -> LFU/LRU beat FIFO at cap 3
    for (let i = 0; i < 60; i++) {
      const path = i % 3 === 0 ? '/proxy/hot' : `/proxy/k${i % 8}`;
      await request(instance.app).get(path);
    }

    const traceRes = await request(instance.app).get('/api/trace');
    expect(traceRes.status).toBe(200);
    expect(traceRes.body.length).toBe(60);

    const replayRes = await request(instance.app).post('/api/replay').send({ capacity: 3 });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.traceLength).toBe(60);
    expect(replayRes.body.capacity).toBe(3);
    expect(replayRes.body.results).toHaveLength(3);

    for (const row of replayRes.body.results) {
      expect(['fifo', 'lru', 'lfu']).toContain(row.policy);
      expect(row).toHaveProperty('hits');
      expect(row).toHaveProperty('misses');
      expect(row).toHaveProperty('hitRate');
      expect(row).toHaveProperty('evictions');
    }

    const best = replayRes.body.results.reduce((a, b) =>
      b.hitRate > a.hitRate || (b.hitRate === a.hitRate && b.evictions < a.evictions) ? b : a
    );
    expect(replayRes.body.recommended).toBe(best.policy);

    // Invalid replay capacity -> 400
    const badReplay = await request(instance.app).post('/api/replay').send({ capacity: -5 });
    expect(badReplay.status).toBe(400);
  });

  it('exposes X-Cache via CORS and runs bounded non-overlapping load tests through /proxy', async () => {
    const corsCheck = await request(instance.app)
      .get('/proxy/products/1')
      .set('Origin', 'http://localhost:5173');
    expect(corsCheck.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(corsCheck.headers['access-control-expose-headers']).toContain('X-Cache');

    // Clear after CORS check and bind real listening socket for self-targeted load test
    await request(instance.app).post('/api/cache/clear').send({ resetStats: true });

    const server = await new Promise((resolve) => {
      const s = instance.app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const addr = server.address();
      instance.setServerPort(addr.port);

      // Validation checks -> 400
      expect((await request(instance.app).post('/api/load-test').send({ requests: 0 })).status).toBe(400);
      expect((await request(instance.app).post('/api/load-test').send({ requests: 99999 })).status).toBe(400);
      expect((await request(instance.app).post('/api/load-test').send({ concurrency: 100 })).status).toBe(400);
      expect((await request(instance.app).post('/api/load-test').send({ pattern: 'bogus' })).status).toBe(400);
      expect((await request(instance.app).post('/api/load-test/stop').send()).status).toBe(409);

      // Start bounded load test
      const startRes = await request(instance.app).post('/api/load-test').send({
        requests: 40,
        concurrency: 4,
        pattern: 'zipf',
        alpha: 1.0,
        uniqueKeys: 8,
      });
      expect(startRes.status).toBe(202);
      expect(startRes.body.status).toBe('running');

      // Overlapping test is rejected with 409
      const overlapRes = await request(instance.app).post('/api/load-test').send({ requests: 10 });
      expect(overlapRes.status).toBe(409);

      // Poll until completed
      let finalState;
      for (let i = 0; i < 40; i++) {
        const poll = await request(instance.app).get('/api/load-test');
        expect(poll.status).toBe(200);
        if (poll.body.status !== 'running') {
          finalState = poll.body;
          break;
        }
        await delay(25);
      }

      expect(finalState.status).toBe('completed');
      expect(finalState.result.completed).toBe(40);
      expect(finalState.result.hits + finalState.result.misses).toBe(40);
      expect(finalState.result.hits).toBeGreaterThan(0);
      expect(finalState.result.upstreamCallsSaved).toBe(finalState.result.hits);

      const stats = await request(instance.app).get('/api/stats');
      expect(stats.body.hits + stats.body.misses).toBe(40);
    } finally {
      instance.close();
      await new Promise((done) => server.close(done));
    }
  });
});
