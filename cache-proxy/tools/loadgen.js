import { parseArgs } from 'node:util';
import { LOADGEN_PATTERNS, runLoadTest } from '../backend/src/core/index.js';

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

const requests = Number(values.requests);
const pattern = values.pattern.trim().toLowerCase();
const alpha = Number(values.alpha);
const concurrency = Number(values.concurrency);
const uniqueKeys = Math.min(5000, Math.max(1, Number(values.unique)));
const windowSize = Number(values.window);
const seed = Number(values.seed);
const targetBaseUrl = values.target.replace(/\/$/, '');

if (!Number.isInteger(requests) || requests < 1) {
  throw new RangeError(`--requests must be a positive integer, got ${values.requests}`);
}
if (!Number.isInteger(concurrency) || concurrency < 1) {
  throw new RangeError(`--concurrency must be a positive integer, got ${values.concurrency}`);
}
if (!LOADGEN_PATTERNS.includes(pattern)) {
  throw new Error(`--pattern must be ${LOADGEN_PATTERNS.join(', ')}; got "${pattern}"`);
}

console.log(
  `Starting loadgen: requests=${requests}, pattern=${pattern}` +
    (pattern === 'zipf' || pattern === 'mixed' ? `, alpha=${alpha}` : '') +
    (pattern === 'recency' || pattern === 'mixed' ? `, window=${windowSize}` : '') +
    `, uniqueKeys=${uniqueKeys}, concurrency=${concurrency}, target=${targetBaseUrl}/:id`
);

const result = await runLoadTest({
  targetBaseUrl,
  requests,
  pattern,
  alpha,
  concurrency,
  uniqueKeys,
  windowSize,
  seed,
});

console.log('\n=== Load Generator Summary ===');
console.log(`Pattern:              ${result.pattern}`);
console.log(`Requests Sent:        ${result.requestsSent} (completed=${result.completed}, errors=${result.errors})`);
console.log(`Duration:             ${(result.durationMs / 1000).toFixed(2)} s (${result.rps.toFixed(1)} req/s)`);
console.log(`Cache Hits (X-Cache): ${result.hits}`);
console.log(`Cache Misses:         ${result.misses}`);
console.log(`Hit Rate:             ${(result.hitRate * 100).toFixed(2)}%`);
console.log(`p50 Latency:          ${result.p50LatencyMs.toFixed(2)} ms`);
console.log(`p95 Latency:          ${result.p95LatencyMs.toFixed(2)} ms`);
console.log(`Upstream Calls Saved: ${result.upstreamCallsSaved}`);

if (result.errors > 0) {
  process.exitCode = 1;
}
