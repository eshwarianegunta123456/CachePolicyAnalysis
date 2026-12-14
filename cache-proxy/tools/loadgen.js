import { parseArgs } from 'node:util';
import { performance } from 'node:perf_hooks';
import { zipfTrace, recencyTrace, scanTrace } from '../backend/src/core/index.js';

const { values } = parseArgs({
  options: {
    requests: { type: 'string', short: 'n', default: '500' },
    pattern: { type: 'string', short: 'p', default: 'zipf' },
    alpha: { type: 'string', short: 'a', default: '1.0' },
    concurrency: { type: 'string', short: 'c', default: '10' },
    unique: { type: 'string', short: 'k', default: '500' },
    window: { type: 'string', short: 'w', default: '40' },
    seed: { type: 'string', short: 's', default: '42' },
    target: { type: 'string', short: 't', default: 'http://localhost:3000/proxy/products' },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (values.help) {
  console.log(`Usage: node tools/loadgen.js [options]

Options:
  -n, --requests <num>     Total requests to send (default: 500)
  -p, --pattern <name>     zipf | recency | scan | mixed (default: zipf)
  -a, --alpha <num>        Zipf skewness parameter (default: 1.0)
  -c, --concurrency <num>  Concurrent worker count (default: 10)
  -k, --unique <num>       Unique product IDs in range 1..5000 (default: 500)
  -w, --window <num>       Working-set window size for recency pattern (default: 40)
  -s, --seed <num>         PRNG seed (default: 42)
  -t, --target <url>       Target proxy base URL (default: http://localhost:3000/proxy/products)
`);
  process.exit(0);
}

const n = Number(values.requests);
const pattern = values.pattern.trim().toLowerCase();
const alpha = Number(values.alpha);
const concurrency = Number(values.concurrency);
const uniqueKeys = Math.min(5000, Math.max(1, Number(values.unique)));
const windowSize = Number(values.window);
const seed = Number(values.seed);
const targetBase = values.target.replace(/\/$/, '');

if (!Number.isInteger(n) || n < 1) {
  throw new RangeError(`--requests must be a positive integer, got ${values.requests}`);
}
if (!Number.isInteger(concurrency) || concurrency < 1) {
  throw new RangeError(`--concurrency must be a positive integer, got ${values.concurrency}`);
}
if (!['zipf', 'recency', 'scan', 'mixed'].includes(pattern)) {
  throw new Error(`--pattern must be zipf, recency, scan, or mixed; got "${pattern}"`);
}

function keyToProductId(key) {
  const idx = Number(key.replace('key-', ''));
  return (idx % uniqueKeys) + 1;
}

function buildProductIdTrace() {
  if (pattern === 'zipf') {
    return zipfTrace(n, uniqueKeys, alpha, seed).map(keyToProductId);
  }
  if (pattern === 'recency') {
    return recencyTrace(n, uniqueKeys, windowSize, seed).map(keyToProductId);
  }
  if (pattern === 'scan') {
    return scanTrace(n, uniqueKeys).map(keyToProductId);
  }

  // mixed: interleaves Zipfian popularity, shifting recency phases, and sequential scan bursts
  const z = zipfTrace(n, uniqueKeys, alpha, seed);
  const r = recencyTrace(n, uniqueKeys, windowSize, seed + 1);
  const s = scanTrace(n, uniqueKeys);
  const mixed = new Array(n);
  for (let i = 0; i < n; i++) {
    const mod = i % 10;
    if (mod < 5) mixed[i] = keyToProductId(z[i]);
    else if (mod < 8) mixed[i] = keyToProductId(r[i]);
    else mixed[i] = keyToProductId(s[i]);
  }
  return mixed;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

const ids = buildProductIdTrace();
const latencies = [];
let hits = 0;
let misses = 0;
let errors = 0;
let cursor = 0;

console.log(
  `Starting loadgen: requests=${n}, pattern=${pattern}` +
    (pattern === 'zipf' || pattern === 'mixed' ? `, alpha=${alpha}` : '') +
    (pattern === 'recency' || pattern === 'mixed' ? `, window=${windowSize}` : '') +
    `, uniqueKeys=${uniqueKeys}, concurrency=${concurrency}, target=${targetBase}/:id`
);

const runStart = performance.now();

async function worker() {
  while (true) {
    const idx = cursor++;
    if (idx >= ids.length) return;

    const id = ids[idx];
    const reqStart = performance.now();
    try {
      const res = await fetch(`${targetBase}/${id}`);
      await res.arrayBuffer();
      const elapsed = performance.now() - reqStart;
      latencies.push(elapsed);

      const xCache = (res.headers.get('x-cache') || '').toUpperCase();
      if (xCache === 'HIT') {
        hits++;
      } else {
        misses++;
      }
    } catch {
      errors++;
    }
  }
}

await Promise.all(Array.from({ length: Math.min(concurrency, n) }, () => worker()));

const totalDurationMs = performance.now() - runStart;
latencies.sort((a, b) => a - b);

const completed = hits + misses;
const hitRatePct = completed === 0 ? 0 : (hits / completed) * 100;
const p50 = percentile(latencies, 50);
const p95 = percentile(latencies, 95);
const rps = totalDurationMs > 0 ? (completed / (totalDurationMs / 1000)) : 0;

console.log('\n=== Load Generator Summary ===');
console.log(`Pattern:              ${pattern}`);
console.log(`Requests Sent:        ${n} (completed=${completed}, errors=${errors})`);
console.log(`Duration:             ${(totalDurationMs / 1000).toFixed(2)} s (${rps.toFixed(1)} req/s)`);
console.log(`Cache Hits (X-Cache): ${hits}`);
console.log(`Cache Misses:         ${misses}`);
console.log(`Hit Rate:             ${hitRatePct.toFixed(2)}%`);
console.log(`p50 Latency:          ${p50.toFixed(2)} ms`);
console.log(`p95 Latency:          ${p95.toFixed(2)} ms`);
console.log(`Upstream Calls Saved: ${hits}`);

if (errors > 0) {
  process.exitCode = 1;
}
