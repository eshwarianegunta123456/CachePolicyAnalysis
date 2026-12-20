/**
 * Internal policy control registry so CacheStore can peek, inspect entries,
 * and resize capacity without polluting the public policy interface.
 */
const policyControls = new WeakMap();

/**
 * Registers internal control hooks for a policy instance.
 * @param {object} policy
 * @param {object} controls
 */
export function registerPolicyControls(policy, controls) {
  policyControls.set(policy, controls);
}

/**
 * Retrieves internal control hooks for a policy instance.
 * @param {object} policy
 * @returns {object|undefined}
 */
export function getPolicyControls(policy) {
  return policyControls.get(policy);
}

/**
 * Validates that capacity is a non-negative safe integer.
 * @param {number} capacity
 * @returns {number}
 */
export function validateCapacity(capacity) {
  if (!Number.isInteger(capacity) || capacity < 0) {
    throw new RangeError(`Capacity must be a non-negative integer, received: ${capacity}`);
  }
  return capacity;
}
