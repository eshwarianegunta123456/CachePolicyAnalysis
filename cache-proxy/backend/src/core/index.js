export { createPolicy, normalizePolicyName, POLICY_NAMES } from './policies/createPolicy.js';
export { createFifoPolicy } from './policies/fifo.js';
export { createLruPolicy } from './policies/lru.js';
export { createLfuPolicy } from './policies/lfu.js';
export { CacheStore } from './CacheStore.js';
export {
  simulate,
  compareAll,
  zipfTrace,
  recencyTrace,
  scanTrace,
} from './simulator.js';
export { runBenchmark } from './benchmark.js';

