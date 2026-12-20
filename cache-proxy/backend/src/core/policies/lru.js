import { registerPolicyControls, validateCapacity } from './policyControls.js';

/**
 * Creates an O(1) LRU (Least Recently Used) eviction policy backed by
 * a HashMap and a hand-written doubly linked list with sentinel head/tail nodes.
 *
 * List invariant:
 *   head <-> [MRU] <-> ... <-> [LRU] <-> tail
 *
 * @param {number} initialCapacity
 * @param {{ onEvict?: (key: any, value: any) => void }} [options]
 */
export function createLruPolicy(initialCapacity, { onEvict } = {}) {
  let capacity = validateCapacity(initialCapacity);

  // HashMap for O(1) key -> doubly-linked-list node lookup
  const map = new Map();

  // Sentinel head (MRU side) and tail (LRU side) eliminate boundary null checks
  const head = { key: null, value: null, prev: null, next: null };
  const tail = { key: null, value: null, prev: null, next: null };
  head.next = tail;
  tail.prev = head;

  function removeNode(node) {
    // Re-wire predecessor and successor directly to each other, detaching node
    const prevNode = node.prev;
    const nextNode = node.next;
    prevNode.next = nextNode;
    nextNode.prev = prevNode;
    // Clear detached pointers to avoid accidental traversal or memory retention
    node.prev = null;
    node.next = null;
  }

  function insertAfterHead(node) {
    // Link node between sentinel head and the current MRU node (head.next)
    const firstReal = head.next;
    node.prev = head;
    node.next = firstReal;
    // Update adjacent nodes to point back/forward to the newly inserted MRU node
    firstReal.prev = node;
    head.next = node;
  }

  function moveToHead(node) {
    // Detach from current recency position, then re-insert at MRU head
    removeNode(node);
    insertAfterHead(node);
  }

  function evictLeastRecent() {
    // Victim is always the node immediately preceding sentinel tail
    const victim = tail.prev;
    if (victim === head) return false;
    removeNode(victim);
    map.delete(victim.key);
    onEvict?.(victim.key, victim.value);
    return true;
  }

  const policy = {
    get(key) {
      const node = map.get(key);
      if (!node) return undefined;
      moveToHead(node);
      return node.value;
    },

    set(key, value) {
      if (capacity === 0) {
        onEvict?.(key, value);
        return;
      }

      const existing = map.get(key);
      if (existing) {
        existing.value = value;
        moveToHead(existing);
        return;
      }

      if (map.size >= capacity) {
        evictLeastRecent();
      }

      const node = { key, value, prev: null, next: null };
      insertAfterHead(node);
      map.set(key, node);
    },

    delete(key) {
      const node = map.get(key);
      if (!node) return false;
      removeNode(node);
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
      // Return keys from MRU (head.next) to LRU (tail.prev)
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
      // Reset sentinels to empty list state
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
      // Walk from tail.prev (LRU) to head.next (MRU) so re-insertion preserves recency
      const result = [];
      let curr = tail.prev;
      while (curr !== head) {
        result.push([curr.key, curr.value]);
        curr = curr.prev;
      }
      return result;
    },
    resize(newCapacity) {
      capacity = validateCapacity(newCapacity);
      while (map.size > capacity) {
        if (!evictLeastRecent()) break;
      }
    },
  });

  return policy;
}
