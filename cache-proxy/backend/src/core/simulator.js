import { CacheStore } from './CacheStore.js';
import { POLICY_NAMES } from './policies/createPolicy.js';

/**
 * Deterministic Mulberry32 PRNG returning floats in [0, 1).
 * @param {number} [seed=42]
 * @returns {() => number}
 */
function createRng(seed = 42) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function extractSeed(optionsOrSeed, defaultSeed = 42) {
  if (typeof optionsOrSeed === 'number') return optionsOrSeed;
  if (optionsOrSeed && typeof optionsOrSeed === 'object' && typeof optionsOrSeed.seed === 'number') {
    return optionsOrSeed.seed;
  }
  return defaultSeed;
}

/**
 * Generates a seedable Zipfian access trace (power-law popularity skew).
 *
 * @param {number} [n=10000]
 * @param {number} [uniqueKeys=1000]
 * @param {number} [alpha=1.0]
 * @param {number|{ seed?: number }} [optionsOrSeed=42]
 * @returns {string[]}
 */
export function zipfTrace(n = 10000, uniqueKeys = 1000, alpha = 1.0, optionsOrSeed = 42) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`n must be >= 0, got ${n}`);
  if (!Number.isInteger(uniqueKeys) || uniqueKeys < 1) {
    throw new RangeError(`uniqueKeys must be >= 1, got ${uniqueKeys}`);
  }
  if (typeof alpha !== 'number' || alpha < 0) {
    throw new RangeError(`alpha must be >= 0, got ${alpha}`);
  }

  const rng = createRng(extractSeed(optionsOrSeed));
  const cdf = new Float64Array(uniqueKeys);
  let sum = 0;

  for (let i = 0; i < uniqueKeys; i++) {
    sum += 1 / Math.pow(i + 1, alpha);
    cdf[i] = sum;
  }
  for (let i = 0; i < uniqueKeys; i++) {
    cdf[i] /= sum;
  }

  const trace = new Array(n);
  for (let i = 0; i < n; i++) {
    const r = rng();
    // Binary search for first rank where cdf[mid] >= r
    let lo = 0;
    let hi = uniqueKeys - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cdf[mid] < r) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    trace[i] = `key-${lo}`;
  }
  return trace;
}

/**
 * Generates a seedable recency-biased trace with shifting temporal working sets.
 * Keys inside the active sliding window receive most traffic before the window
 * advances to newer keys, causing stale frequency counters in LFU to suffer.
 *
 * @param {number} [n=10000]
 * @param {number} [uniqueKeys=1000]
 * @param {number} [windowSize=80]
 * @param {number|{ seed?: number, phaseLength?: number, noiseRate?: number }} [optionsOrSeed=42]
 * @returns {string[]}
 */
export function recencyTrace(n = 10000, uniqueKeys = 1000, windowSize = 80, optionsOrSeed = 42) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`n must be >= 0, got ${n}`);
  if (!Number.isInteger(uniqueKeys) || uniqueKeys < 1) {
    throw new RangeError(`uniqueKeys must be >= 1, got ${uniqueKeys}`);
  }
  if (!Number.isInteger(windowSize) || windowSize < 1) {
    throw new RangeError(`windowSize must be >= 1, got ${windowSize}`);
  }

  const effectiveWindow = Math.min(windowSize, uniqueKeys);
  const opts = typeof optionsOrSeed === 'object' && optionsOrSeed !== null ? optionsOrSeed : {};
  const rng = createRng(extractSeed(optionsOrSeed));
  const noiseRate = typeof opts.noiseRate === 'number' ? opts.noiseRate : 0.05;
  const defaultPhaseLen = Math.max(effectiveWindow * 5, Math.min(2000, Math.floor(n / 20) || 50));
  const phaseLength = typeof opts.phaseLength === 'number' && opts.phaseLength > 0
    ? opts.phaseLength
    : defaultPhaseLen;

  const trace = new Array(n);
  let windowStart = 0;

  for (let i = 0; i < n; i++) {
    if (i > 0 && i % phaseLength === 0) {
      windowStart = (windowStart + effectiveWindow) % uniqueKeys;
    }

    let keyIndex;
    if (rng() < noiseRate) {
      keyIndex = Math.floor(rng() * uniqueKeys);
    } else {
      keyIndex = (windowStart + Math.floor(rng() * effectiveWindow)) % uniqueKeys;
    }
    trace[i] = `key-${keyIndex}`;
  }
  return trace;
}

/**
 * Generates a sequential scan trace cycling across `uniqueKeys` distinct keys.
 *
 * @param {number} [n=10000]
 * @param {number} [uniqueKeys=1000]
 * @returns {string[]}
 */
export function scanTrace(n = 10000, uniqueKeys = 1000) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`n must be >= 0, got ${n}`);
  if (!Number.isInteger(uniqueKeys) || uniqueKeys < 1) {
    throw new RangeError(`uniqueKeys must be >= 1, got ${uniqueKeys}`);
  }

  const trace = new Array(n);
  for (let i = 0; i < n; i++) {
    trace[i] = `key-${i % uniqueKeys}`;
  }
  return trace;
}

/**
 * Replays an access trace against a given eviction policy and capacity.
 *
 * @param {string[]} trace
 * @param {'fifo'|'lru'|'lfu'} policy
 * @param {number} capacity
 */
export function simulate(trace, policy, capacity) {
  if (!Array.isArray(trace)) {
    throw new TypeError('trace must be an array of keys');
  }

  const store = new CacheStore({ policy, capacity });
  for (let i = 0; i < trace.length; i++) {
    const key = trace[i];
    if (store.get(key) === undefined) {
      store.set(key, i);
    }
  }

  const s = store.stats();
  return {
    policy: s.policy,
    capacity: s.capacity,
    requests: trace.length,
    hits: s.hits,
    misses: s.misses,
    evictions: s.evictions,
    hitRate: s.hitRate,
  };
}

/**
 * Runs simulate() across all supported policies (FIFO, LRU, LFU) for comparison.
 *
 * @param {string[]} trace
 * @param {number} capacity
 */
export function compareAll(trace, capacity) {
  const results = {};
  for (const policy of POLICY_NAMES) {
    results[policy] = simulate(trace, policy, capacity);
  }
  return results;
}
