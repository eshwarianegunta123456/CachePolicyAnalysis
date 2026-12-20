import express from 'express';
import { compareAll, normalizePolicyName } from '../core/index.js';

/**
 * Creates the /api management, stats, and replay router.
 */
export function createApiRouter({ cache, metrics, getUpstreamUrl, loadTestRunner }) {
  const router = express.Router();

  router.use(express.json());

  // Handle malformed JSON bodies cleanly with 400
  router.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body' });
      return;
    }
    next(err);
  });

  router.get('/health', (_req, res) => {
    const sharedCacheConfigured = Boolean(
      (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) ||
      (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN)
    );

    res.json({
      status: 'ok',
      uptime: process.uptime(),
      policy: cache.policyName,
      capacity: cache.capacity,
      upstreamUrl: getUpstreamUrl(),
      sharedCache: sharedCacheConfigured ? 'configured' : 'memory-only',
    });
  });

  router.get('/stats', (_req, res) => {
    const c = cache.stats();
    const m = metrics.summary();
    res.json({
      policy: c.policy,
      capacity: c.capacity,
      size: c.size,
      hits: c.hits,
      misses: c.misses,
      hitRate: c.hitRate,
      evictions: c.evictions,
      upstreamCalls: m.upstreamCalls,
      avgHitLatencyMs: m.avgHitLatencyMs,
      avgMissLatencyMs: m.avgMissLatencyMs,
      topKeys: m.topKeys,
    });
  });

  router.get('/events', (req, res) => {
    let limit = 50;
    if (req.query.limit !== undefined) {
      const parsed = Number(req.query.limit);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 500) {
        res.status(400).json({ error: 'Query parameter "limit" must be an integer between 1 and 500' });
        return;
      }
      limit = parsed;
    }

    const events = metrics.getEvents(limit);
    res.json({ events, count: events.length });
  });

  router.get('/trace', (_req, res) => {
    const trace = metrics.getTrace();
    res.json({ trace, length: trace.length });
  });

  router.post('/policy', (req, res) => {
    const rawPolicy = req.body?.policy;
    if (typeof rawPolicy !== 'string' || !rawPolicy.trim()) {
      res.status(400).json({ error: 'Body field "policy" must be a non-empty string (fifo, lru, or lfu)' });
      return;
    }

    let normalized;
    try {
      normalized = normalizePolicyName(rawPolicy);
    } catch (err) {
      res.status(400).json({ error: err.message });
      return;
    }

    cache.setPolicy(normalized);
    res.json({
      ok: true,
      policy: cache.policyName,
      capacity: cache.capacity,
      size: cache.size,
    });
  });

  router.post('/capacity', (req, res) => {
    const capacity = req.body?.capacity;
    if (!Number.isInteger(capacity) || capacity < 1) {
      res.status(400).json({ error: 'Body field "capacity" must be an integer >= 1' });
      return;
    }

    cache.setCapacity(capacity);
    res.json({
      ok: true,
      capacity: cache.capacity,
      size: cache.size,
      evictions: cache.stats().evictions,
    });
  });

  router.post('/cache/clear', (req, res) => {
    const resetStats = req.body?.resetStats === true;
    cache.clear({ resetStats });
    if (resetStats) {
      metrics.reset();
    }
    res.json({
      ok: true,
      size: cache.size,
    });
  });

  router.post('/replay', (req, res) => {
    let replayCapacity = cache.capacity;
    if (req.body && req.body.capacity !== undefined) {
      if (!Number.isInteger(req.body.capacity) || req.body.capacity < 1) {
        res.status(400).json({ error: 'Body field "capacity" must be an integer >= 1' });
        return;
      }
      replayCapacity = req.body.capacity;
    }

    const trace = metrics.getTrace();
    if (trace.length < 50) {
      res.status(400).json({
        error: `Replay requires at least 50 recorded requests in trace (currently ${trace.length})`,
      });
      return;
    }

    const comparison = compareAll(trace, replayCapacity);
    const results = Object.values(comparison).map((entry) => ({
      policy: entry.policy,
      hits: entry.hits,
      misses: entry.misses,
      hitRate: entry.hitRate,
      evictions: entry.evictions,
    }));

    const recommended = results.reduce((best, curr) => {
      if (curr.hitRate > best.hitRate) return curr;
      if (curr.hitRate === best.hitRate && curr.evictions < best.evictions) return curr;
      return best;
    }).policy;

    res.json({
      traceLength: trace.length,
      capacity: replayCapacity,
      results,
      recommended,
    });
  });

  if (loadTestRunner) {
    router.get('/load-test', (_req, res) => {
      res.json(loadTestRunner.getState());
    });

    router.post('/load-test', (req, res) => {
      try {
        const state = loadTestRunner.start(req.body ?? {});
        res.status(202).json(state);
      } catch (err) {
        res.status(err.statusCode || 400).json({ error: err.message });
      }
    });

    router.post('/load-test/stop', async (_req, res) => {
      try {
        const state = await loadTestRunner.stop();
        res.json(state);
      } catch (err) {
        res.status(err.statusCode || 409).json({ error: err.message });
      }
    });
  }

  return router;
}
