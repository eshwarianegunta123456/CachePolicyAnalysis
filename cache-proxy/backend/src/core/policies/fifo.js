import { registerPolicyControls, validateCapacity } from './policyControls.js';

/**
 * Creates an O(1) FIFO (First-In, First-Out) eviction policy backed by
 * a Map and an insertion-order doubly-linked queue.
 *
 * @param {number} initialCapacity
 * @param {{ onEvict?: (key: any, value: any) => void }} [options]
 */
export function createFifoPolicy(initialCapacity, { onEvict } = {}) {
  let capacity = validateCapacity(initialCapacity);

  // Map key -> node { key, value, prev, next } for O(1) lookup and deletion
  const map = new Map();

  // Sentinel doubly-linked queue: head.next is oldest (first out), tail.prev is newest
  const head = { key: null, value: null, prev: null, next: null };
  const tail = { key: null, value: null, prev: null, next: null };
  head.next = tail;
  tail.prev = head;

  function unlink(node) {
    // Bridge neighbors around node to remove it in O(1)
    node.prev.next = node.next;
    node.next.prev = node.prev;
    node.prev = null;
    node.next = null;
  }

  function enqueueTail(node) {
    // Append newest entry immediately before sentinel tail
    node.prev = tail.prev;
    node.next = tail;
    tail.prev.next = node;
    tail.prev = node;
  }

  function evictOldest() {
    const oldest = head.next;
    if (oldest === tail) return false;
    unlink(oldest);
    map.delete(oldest.key);
    onEvict?.(oldest.key, oldest.value);
    return true;
  }

  const policy = {
    get(key) {
      const node = map.get(key);
      // FIFO does not reorder on read
      return node ? node.value : undefined;
    },

    set(key, value) {
      if (capacity === 0) {
        onEvict?.(key, value);
        return;
      }

      const existing = map.get(key);
      if (existing) {
        // Updating an existing key preserves its original insertion position
        existing.value = value;
        return;
      }

      if (map.size >= capacity) {
        evictOldest();
      }

      const node = { key, value, prev: null, next: null };
      enqueueTail(node);
      map.set(key, node);
    },

    delete(key) {
      const node = map.get(key);
      if (!node) return false;
      unlink(node);
      map.delete(key);
      return true;
    },

    has(key) {
      return map.has(key);
    },

    get size() {
      return map.size;
    },

    keys() {
      const result = [];
      let curr = head.next;
      while (curr !== tail) {
        result.push(curr.key);
        curr = curr.next;
      }
      return result;
    },

    clear() {
      map.clear();
      head.next = tail;
      tail.prev = head;
    },
  };

  registerPolicyControls(policy, {
    peek(key) {
      const node = map.get(key);
      return node ? node.value : undefined;
    },
    entriesOldestFirst() {
      const result = [];
      let curr = head.next;
      while (curr !== tail) {
        result.push([curr.key, curr.value]);
        curr = curr.next;
      }
      return result;
    },
    resize(newCapacity) {
      capacity = validateCapacity(newCapacity);
      while (map.size > capacity) {
        if (!evictOldest()) break;
      }
    },
  });

  return policy;
}
