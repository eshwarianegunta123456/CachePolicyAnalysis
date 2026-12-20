import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const PROXY_URL = process.env.PROXY_URL ?? 'http://localhost:3000';
const UPSTREAM_URL = process.env.UPSTREAM_URL ?? 'http://localhost:4000';

let passed = 0;
let failed = 0;

const summaryReport = {
  upstreamCountBeforeHit: null,
  upstreamCountAfterHit: null,
  cacheStats: null,
  replayResult: null,
};

async function runCheck(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}`);
    console.error(`  ${err?.stack || err}`);
  }
}

async function getUpstreamCount() {
  const res = await fetch(`${UPSTREAM_URL}/request-count`);
  assert.equal(res.status, 200, 'Expected 200 from upstream /request-count');
  const data = await res.json();
  return data.count;
}

async function apiJson(path, options = {}) {
  const res = await fetch(`${PROXY_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, headers: res.headers, body };
}

// Reset proxy cache/metrics at start so script is repeatable against running servers
const health = await apiJson('/api/health');
assert.equal(health.status, 200, 'Proxy /api/health must respond with 200');
await apiJson('/api/cache/clear', {
  method: 'POST',
  body: JSON.stringify({ resetStats: true }),
});
await apiJson('/api/policy', {
  method: 'POST',
  body: JSON.stringify({ policy: 'lru' }),
});
await apiJson('/api/capacity', {
  method: 'POST',
  body: JSON.stringify({ capacity: 100 }),
});

await runCheck('1. First request returns X-Cache: MISS', async () => {
  const res = await fetch(`${PROXY_URL}/proxy/products`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-cache'), 'MISS');
  const data = await res.json();
  assert.ok(Array.isArray(data.items) && data.items.length > 0);
});

await runCheck('2. Second identical request returns X-Cache: HIT', async () => {
  summaryReport.upstreamCountBeforeHit = await getUpstreamCount();
  const res = await fetch(`${PROXY_URL}/proxy/products`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-cache'), 'HIT');
  const data = await res.json();
  assert.ok(Array.isArray(data.items) && data.items.length > 0);
});

await runCheck('3. Upstream request count does not increase on HIT', async () => {
  summaryReport.upstreamCountAfterHit = await getUpstreamCount();
  assert.equal(
    summaryReport.upstreamCountAfterHit,
    summaryReport.upstreamCountBeforeHit,
    `Expected upstream count to stay ${summaryReport.upstreamCountBeforeHit}, got ${summaryReport.upstreamCountAfterHit}`
  );
});

await runCheck('4. Different query strings create different cache entries', async () => {
  const before = await getUpstreamCount();

  const elec1 = await fetch(`${PROXY_URL}/proxy/products?category=electronics`);
  assert.equal(elec1.status, 200);
  assert.equal(elec1.headers.get('x-cache'), 'MISS');
  const elecData = await elec1.json();
  assert.equal(elecData.category, 'electronics');

  const books1 = await fetch(`${PROXY_URL}/proxy/products?category=books`);
  assert.equal(books1.status, 200);
  assert.equal(books1.headers.get('x-cache'), 'MISS');
  const booksData = await books1.json();
  assert.equal(booksData.category, 'books');

  const elec2 = await fetch(`${PROXY_URL}/proxy/products?category=electronics`);
  assert.equal(elec2.headers.get('x-cache'), 'HIT');

  const books2 = await fetch(`${PROXY_URL}/proxy/products?category=books`);
  assert.equal(books2.headers.get('x-cache'), 'HIT');

  const after = await getUpstreamCount();
  assert.equal(after, before + 2);
});

await runCheck('5. TTL expiry causes another upstream request', async () => {
  const before = await getUpstreamCount();

  const r1 = await fetch(`${PROXY_URL}/proxy/ttl`);
  assert.equal(r1.status, 200);
  assert.equal(r1.headers.get('x-cache'), 'MISS');
  const b1 = await r1.json();

  const r2 = await fetch(`${PROXY_URL}/proxy/ttl`);
  assert.equal(r2.status, 200);
  assert.equal(r2.headers.get('x-cache'), 'HIT');
  const b2 = await r2.json();
  assert.equal(b2.upstreamCallNumber, b1.upstreamCallNumber);

  // Wait past Cache-Control: max-age=2
  await delay(2200);

  const r3 = await fetch(`${PROXY_URL}/proxy/ttl`);
  assert.equal(r3.status, 200);
  assert.equal(r3.headers.get('x-cache'), 'MISS');
  const b3 = await r3.json();
  assert.ok(b3.upstreamCallNumber > b1.upstreamCallNumber);

  const after = await getUpstreamCount();
  assert.equal(after, before + 2);
});

await runCheck('6. Ten simultaneous identical requests produce only one upstream call', async () => {
  const before = await getUpstreamCount();
  const slowUrl = `${PROXY_URL}/proxy/slow?batch=${Date.now()}`;

  const responses = await Promise.all(
    Array.from({ length: 10 }, () => fetch(slowUrl))
  );
  const bodies = await Promise.all(responses.map((r) => r.json()));

  const after = await getUpstreamCount();
  assert.equal(after, before + 1, `Expected 1 upstream call for 10 concurrent misses, got ${after - before}`);

  const firstCallNumber = bodies[0].upstreamCallNumber;
  for (let i = 0; i < responses.length; i++) {
    assert.equal(responses[i].status, 200);
    assert.equal(responses[i].headers.get('x-cache'), 'MISS');
    assert.equal(bodies[i].upstreamCallNumber, firstCallNumber);
  }
});

await runCheck('7. FIFO, LRU, and LFU policy switching works', async () => {
  // Ensure known entries exist in cache
  await fetch(`${PROXY_URL}/proxy/products/1`);
  await fetch(`${PROXY_URL}/proxy/products/2`);
  const beforeSwitch = await apiJson('/api/stats');
  const sizeBefore = beforeSwitch.body.size;
  assert.ok(sizeBefore >= 2);

  for (const policy of ['fifo', 'lfu', 'lru']) {
    const res = await apiJson('/api/policy', {
      method: 'POST',
      body: JSON.stringify({ policy }),
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.policy, policy);
    assert.equal(res.body.size, sizeBefore);
  }
});

await runCheck('8. Capacity changes work', async () => {
  const statsBefore = await apiJson('/api/stats');
  assert.ok(statsBefore.body.size >= 3, 'Expected >= 3 cached entries before shrink check');
  const evictionsBefore = statsBefore.body.evictions;
  const expectedEvictions = statsBefore.body.size - 2;

  const shrink = await apiJson('/api/capacity', {
    method: 'POST',
    body: JSON.stringify({ capacity: 2 }),
  });
  assert.equal(shrink.status, 200);
  assert.equal(shrink.body.capacity, 2);
  assert.equal(shrink.body.size, 2);
  assert.equal(shrink.body.evictions, evictionsBefore + expectedEvictions);

  const grow = await apiJson('/api/capacity', {
    method: 'POST',
    body: JSON.stringify({ capacity: 50 }),
  });
  assert.equal(grow.status, 200);
  assert.equal(grow.body.capacity, 50);
});

await runCheck('9. Cache clear works', async () => {
  const clearRes = await apiJson('/api/cache/clear', { method: 'POST' });
  assert.equal(clearRes.status, 200);
  assert.equal(clearRes.body.size, 0);

  const afterClear = await fetch(`${PROXY_URL}/proxy/products`);
  assert.equal(afterClear.status, 200);
  assert.equal(afterClear.headers.get('x-cache'), 'MISS');
});

await runCheck('10. Statistics and event endpoints return valid data', async () => {
  const statsRes = await apiJson('/api/stats');
  assert.equal(statsRes.status, 200);
  const s = statsRes.body;
  for (const key of [
    'policy',
    'capacity',
    'size',
    'hits',
    'misses',
    'hitRate',
    'evictions',
    'upstreamCalls',
    'avgHitLatencyMs',
    'avgMissLatencyMs',
    'topKeys',
  ]) {
    assert.ok(key in s, `Missing key "${key}" in /api/stats`);
  }
  assert.ok(s.hits > 0);
  assert.ok(s.misses > 0);
  assert.ok(Array.isArray(s.topKeys) && s.topKeys.length > 0);
  summaryReport.cacheStats = s;

  const eventsRes = await apiJson('/api/events?limit=10');
  assert.equal(eventsRes.status, 200);
  assert.ok(Array.isArray(eventsRes.body.events));
  assert.ok(eventsRes.body.events.length > 0 && eventsRes.body.events.length <= 10);
  const ev = eventsRes.body.events[0];
  assert.ok(typeof ev.ts === 'number');
  assert.ok(typeof ev.key === 'string');
  assert.ok(ev.result === 'HIT' || ev.result === 'MISS');
  assert.ok(typeof ev.latencyMs === 'number');
});

await runCheck('11. Trace recording works', async () => {
  const traceRes = await apiJson('/api/trace');
  assert.equal(traceRes.status, 200);
  assert.ok(Array.isArray(traceRes.body.trace));
  assert.equal(traceRes.body.length, traceRes.body.trace.length);
  assert.ok(traceRes.body.length > 0);
  assert.ok(traceRes.body.trace.includes('GET /products'));
});

await runCheck('12. Replay returns results for FIFO, LRU, and LFU', async () => {
  // Ensure at least 50 requests are recorded in trace before calling /api/replay
  let traceRes = await apiJson('/api/trace');
  let needed = Math.max(0, 55 - traceRes.body.length);
  for (let i = 0; i < needed; i++) {
    const id = (i % 5) + 1;
    await fetch(`${PROXY_URL}/proxy/products/${id}`);
  }

  traceRes = await apiJson('/api/trace');
  assert.ok(traceRes.body.length >= 50);

  const replayRes = await apiJson('/api/replay', {
    method: 'POST',
    body: JSON.stringify({ capacity: 3 }),
  });
  assert.equal(replayRes.status, 200);
  assert.equal(replayRes.body.traceLength, traceRes.body.length);
  assert.equal(replayRes.body.capacity, 3);
  assert.equal(replayRes.body.results.length, 3);

  const policies = replayRes.body.results.map((r) => r.policy).sort();
  assert.deepEqual(policies, ['fifo', 'lfu', 'lru']);
  for (const r of replayRes.body.results) {
    assert.equal(typeof r.hits, 'number');
    assert.equal(typeof r.misses, 'number');
    assert.equal(typeof r.hitRate, 'number');
    assert.equal(typeof r.evictions, 'number');
  }
  assert.ok(['fifo', 'lru', 'lfu'].includes(replayRes.body.recommended));
  summaryReport.replayResult = replayRes.body;
});

await runCheck('13. Invalid API inputs return HTTP 400', async () => {
  const badPolicy = await apiJson('/api/policy', {
    method: 'POST',
    body: JSON.stringify({ policy: 'bogus' }),
  });
  assert.equal(badPolicy.status, 400);

  const badCap = await apiJson('/api/capacity', {
    method: 'POST',
    body: JSON.stringify({ capacity: 0 }),
  });
  assert.equal(badCap.status, 400);

  const badEvents = await apiJson('/api/events?limit=0');
  assert.equal(badEvents.status, 400);

  const badReplay = await apiJson('/api/replay', {
    method: 'POST',
    body: JSON.stringify({ capacity: -5 }),
  });
  assert.equal(badReplay.status, 400);
});

console.log('\n--- Observed Metrics Summary ---');
console.log(
  `Upstream count before HIT: ${summaryReport.upstreamCountBeforeHit}, after HIT: ${summaryReport.upstreamCountAfterHit}`
);
if (summaryReport.cacheStats) {
  console.log('Cache Stats:', JSON.stringify(summaryReport.cacheStats, null, 2));
}
if (summaryReport.replayResult) {
  console.log('Replay Results:', JSON.stringify(summaryReport.replayResult, null, 2));
}

console.log(`\nSummary: Passed: ${passed}, Failed: ${failed}`);
if (failed > 0) {
  process.exitCode = 1;
}
