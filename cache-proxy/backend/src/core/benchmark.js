import { pathToFileURL } from 'node:url';
import { compareAll, recencyTrace, zipfTrace } from './simulator.js';

function formatRow(result) {
  return {
    Policy: result.policy.toUpperCase(),
    Requests: result.requests.toLocaleString('en-US'),
    Hits: result.hits.toLocaleString('en-US'),
    Misses: result.misses.toLocaleString('en-US'),
    Evictions: result.evictions.toLocaleString('en-US'),
    'Hit Rate': `${(result.hitRate * 100).toFixed(2)}%`,
  };
}

function findWinner(comparison) {
  return Object.values(comparison).reduce((best, curr) =>
    curr.hitRate > best.hitRate ? curr : best
  );
}

/**
 * Runs the standard 100,000-request benchmark on Zipfian and recency-biased traces
 * at capacity 100 and prints a formatted hit-rate comparison table.
 */
export function runBenchmark({
  requests = 100_000,
  capacity = 100,
  uniqueKeys = 1000,
  alpha = 1.0,
  windowSize = 80,
  seed = 42,
} = {}) {
  const zipf = zipfTrace(requests, uniqueKeys, alpha, seed);
  const recency = recencyTrace(requests, uniqueKeys, windowSize, seed);

  const zipfResults = compareAll(zipf, capacity);
  const recencyResults = compareAll(recency, capacity);

  const zipfWinner = findWinner(zipfResults);
  const recencyWinner = findWinner(recencyResults);

  console.log(`\n=== Smart Caching Proxy Policy Benchmark ===`);
  console.log(`Requests: ${requests.toLocaleString('en-US')} | Capacity: ${capacity} | Unique Keys: ${uniqueKeys}\n`);

  console.log(`1) Zipfian Trace (alpha=${alpha}, skewed popularity):`);
  console.table(Object.values(zipfResults).map(formatRow));
  console.log(`Winner: ${zipfWinner.policy.toUpperCase()} (${(zipfWinner.hitRate * 100).toFixed(2)}%)\n`);

  console.log(`2) Recency-Biased Trace (windowSize=${windowSize}, shifting working set):`);
  console.table(Object.values(recencyResults).map(formatRow));
  console.log(`Winner: ${recencyWinner.policy.toUpperCase()} (${(recencyWinner.hitRate * 100).toFixed(2)}%)\n`);

  const differentWinners = zipfWinner.policy !== recencyWinner.policy;
  console.log(
    `Summary: Zipfian winner = ${zipfWinner.policy.toUpperCase()}, ` +
    `Recency winner = ${recencyWinner.policy.toUpperCase()} ` +
    `(${differentWinners ? 'no single policy wins both patterns' : 'same policy won both'})`
  );

  return {
    zipf: zipfResults,
    recency: recencyResults,
    zipfWinner: zipfWinner.policy,
    recencyWinner: recencyWinner.policy,
  };
}

const isCliEntry = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isCliEntry) {
  runBenchmark();
}
