import { performance } from 'node:perf_hooks';
import { zipfTrace, recencyTrace, scanTrace } from './simulator.js';

export const LOADGEN_PATTERNS = Object.freeze(['zipf', 'recency', 'scan', 'mixed']);

export const LOADGEN_LIMITS = Object.freeze({
  minRequests: 1,
  maxRequests: 5000,
  minConcurrency: 1,
  maxConcurrency: 50,
  minAlpha: 0,
  maxAlpha: 5,
  minWindowSize: 1,
  maxWindowSize: 5000,
  minUniqueKeys: 1,
  maxUniqueKeys: 5000,
});

function keyToProductId(key, uniqueKeys) {
  const idx = Number(String(key).replace('key-', ''));
  return (idx % uniqueKeys) + 1;
}

/**
 * Generates an array of product IDs (1..5000) following the requested workload pattern.
 */
export function buildProductIdTrace({
  requests = 500,
  pattern = 'zipf',
  alpha = 1.0,
  windowSize = 40,
  uniqueKeys = 500,
  seed = 42,
} = {}) {
  const normalizedPattern = String(pattern).trim().toLowerCase();
  if (!LOADGEN_PATTERNS.includes(normalizedPattern)) {
    throw new Error(
      `pattern must be one of ${LOADGEN_PATTERNS.join(', ')}; got "${pattern}"`
    );
  }

  const effectiveUnique = Math.min(5000, Math.max(1, uniqueKeys));

  if (normalizedPattern === 'zipf') {
    return zipfTrace(requests, effectiveUnique, alpha, seed).map((k) =>
      keyToProductId(k, effectiveUnique)
    );
  }
  if (normalizedPattern === 'recency') {
    return recencyTrace(requests, effectiveUnique, windowSize, seed).map((k) =>
      keyToProductId(k, effectiveUnique)
    );
  }
  if (normalizedPattern === 'scan') {
    return scanTrace(requests, effectiveUnique).map((k) =>
      keyToProductId(k, effectiveUnique)
    );
  }

  // mixed: 50% Zipfian popularity, 30% shifting recency phases, 20% sequential scan bursts
  const z = zipfTrace(requests, effectiveUnique, alpha, seed);
  const r = recencyTrace(requests, effectiveUnique, windowSize, seed + 1);
  const s = scanTrace(requests, effectiveUnique);
  const mixed = new Array(requests);
  for (let i = 0; i < requests; i++) {
    const mod = i % 10;
    if (mod < 5) mixed[i] = keyToProductId(z[i], effectiveUnique);
    else if (mod < 8) mixed[i] = keyToProductId(r[i], effectiveUnique);
    else mixed[i] = keyToProductId(s[i], effectiveUnique);
  }
  return mixed;
}

export function computePercentile(sortedValues, p) {
  if (!sortedValues || sortedValues.length === 0) return 0;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.ceil((p / 100) * sortedValues.length) - 1
  );
  return sortedValues[Math.max(0, idx)];
}

function summarizeResults({
  pattern,
  requestsSent,
  hits,
  misses,
  errors,
  latencies,
  durationMs,
  stoppedEarly,
}) {
  const sorted = [...latencies].sort((a, b) => a - b);
  const completed = hits + misses;
  const hitRate = completed === 0 ? 0 : hits / completed;
  const p50LatencyMs = Math.round(computePercentile(sorted, 50) * 100) / 100;
  const p95LatencyMs = Math.round(computePercentile(sorted, 95) * 100) / 100;
  const roundedDuration = Math.round(durationMs * 100) / 100;
  const rps = durationMs > 0 ? Math.round((completed / (durationMs / 1000)) * 10) / 10 : 0;

  return {
    pattern,
    requestsSent,
    completed,
    errors,
    hits,
    misses,
    hitRate,
    p50LatencyMs,
    p95LatencyMs,
    upstreamCallsSaved: hits,
    durationMs: roundedDuration,
    rps,
    stoppedEarly,
  };
}

/**
 * Executes a real HTTP load test against `targetBaseUrl/:id` using concurrent workers.
 */
export async function runLoadTest({
  targetBaseUrl = 'http://localhost:3000/proxy/products',
  requests = 500,
  pattern = 'zipf',
  alpha = 1.0,
  concurrency = 10,
  uniqueKeys = 500,
  windowSize = 40,
  seed = 42,
  signal,
  onProgress,
} = {}) {
  const normalizedPattern = String(pattern).trim().toLowerCase();
  const base = targetBaseUrl.replace(/\/$/, '');
  const ids = buildProductIdTrace({
    requests,
    pattern: normalizedPattern,
    alpha,
    windowSize,
    uniqueKeys,
    seed,
  });

  const latencies = [];
  let hits = 0;
  let misses = 0;
  let errors = 0;
  let cursor = 0;
  const startMs = performance.now();

  function snapshot() {
    return summarizeResults({
      pattern: normalizedPattern,
      requestsSent: ids.length,
      hits,
      misses,
      errors,
      latencies,
      durationMs: performance.now() - startMs,
      stoppedEarly: Boolean(signal?.aborted),
    });
  }

  async function worker() {
    while (!signal?.aborted) {
      const idx = cursor++;
      if (idx >= ids.length) return;

      const id = ids[idx];
      const reqStart = performance.now();
      try {
        const res = await fetch(`${base}/${id}`, { signal });
        await res.arrayBuffer();
        const elapsed = performance.now() - reqStart;
        latencies.push(elapsed);

        const xCache = (res.headers.get('x-cache') || '').toUpperCase();
        if (xCache === 'HIT') {
          hits++;
        } else {
          misses++;
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) {
          return;
        }
        errors++;
      }

      if (onProgress) {
        onProgress(snapshot());
      }
    }
  }

  const workerCount = Math.min(concurrency, ids.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return snapshot();
}
