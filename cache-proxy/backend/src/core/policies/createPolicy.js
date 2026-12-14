import { createFifoPolicy } from './fifo.js';
import { createLruPolicy } from './lru.js';
import { createLfuPolicy } from './lfu.js';

export const POLICY_NAMES = Object.freeze(['fifo', 'lru', 'lfu']);

const POLICY_FACTORIES = {
  fifo: createFifoPolicy,
  lru: createLruPolicy,
  lfu: createLfuPolicy,
};

/**
 * Normalizes and validates a policy name.
 * @param {string} name
 * @returns {'fifo'|'lru'|'lfu'}
 */
export function normalizePolicyName(name) {
  if (typeof name !== 'string') {
    throw new TypeError(`Policy name must be a string, received: ${typeof name}`);
  }
  const normalized = name.trim().toLowerCase();
  if (!Object.hasOwn(POLICY_FACTORIES, normalized)) {
    throw new Error(`Unknown eviction policy "${name}". Expected one of: ${POLICY_NAMES.join(', ')}`);
  }
  return normalized;
}

/**
 * Factory returning a cache eviction policy implementing:
 * { get, set, delete, has, size, keys, clear }
 *
 * @param {'fifo'|'lru'|'lfu'} name
 * @param {number} capacity
 * @param {{ onEvict?: (key: any, value: any) => void }} [options]
 */
export function createPolicy(name, capacity, options = {}) {
  const normalized = normalizePolicyName(name);
  return POLICY_FACTORIES[normalized](capacity, options);
}
