import { registerPolicyControls, validateCapacity } from './policyControls.js';

/**
 * Doubly-linked list bucket for a single LFU frequency level.
 * head.next is MRU within this frequency; tail.prev is LRU (eviction candidate).
 */
class FrequencyBucket {
  constructor() {
    this.head = { key: null, value: null, freq: 0, prev: null, next: null };
    this.tail = { key: null, value: null, freq: 0, prev: null, next: null };
    this.head.next = this.tail;
    this.tail.prev = this.head;
    this.size = 0;
  }

  insertHead(node) {
    const first = this.head.next;
    node.prev = this.head;
    node.next = first;
    first.prev = node;
    this.head.next = node;
    this.size++;
  }

  remove(node) {
    node.prev.next = node.next;
    node.next.prev = node.prev;
    node.prev = null;
    node.next = null;
    this.size--;
  }

  removeTail() {
    if (this.size === 0) return null;
    const victim = this.tail.prev;
    this.remove(victim);
    return victim;
  }
}

/**
 * Creates an O(1) amortized LFU (Least Frequently Used) eviction policy using
 * a key HashMap, frequency-indexed LRU buckets, and a minFreq pointer.
 * Ties at the same frequency are broken by Least Recently Used.
 *
 * @param {number} initialCapacity
 * @param {{ onEvict?: (key: any, value: any) => void }} [options]
 */
export function createLfuPolicy(initialCapacity, { onEvict } = {}) {
  let capacity = validateCapacity(initialCapacity);

  // key -> node { key, value, freq, prev, next }
  const keyMap = new Map();
  // freq -> FrequencyBucket
  const freqMap = new Map();
  let minFreq = 0;

  function getOrCreateBucket(freq) {
    let bucket = freqMap.get(freq);
    if (!bucket) {
      bucket = new FrequencyBucket();
      freqMap.set(freq, bucket);
    }
    return bucket;
  }

  function recomputeMinFreq() {
    if (keyMap.size === 0) {
      minFreq = 0;
      return;
    }
    let lowest = Infinity;
    for (const freq of freqMap.keys()) {
      if (freq < lowest) lowest = freq;
    }
    minFreq = lowest;
  }

  function incrementFreq(node) {
    const oldFreq = node.freq;
    const oldBucket = freqMap.get(oldFreq);
    oldBucket.remove(node);

    if (oldBucket.size === 0) {
      freqMap.delete(oldFreq);
      if (minFreq === oldFreq) {
        minFreq = oldFreq + 1;
      }
    }

    node.freq = oldFreq + 1;
    const newBucket = getOrCreateBucket(node.freq);
    newBucket.insertHead(node);
  }

  function evictLowestFreqLru() {
    const minBucket = freqMap.get(minFreq);
    if (!minBucket) return false;
    const victim = minBucket.removeTail();
    if (!victim) return false;

    if (minBucket.size === 0) {
      freqMap.delete(minFreq);
      recomputeMinFreq();
    }

    keyMap.delete(victim.key);
    onEvict?.(victim.key, victim.value);
    return true;
  }

  const policy = {
    get(key) {
      const node = keyMap.get(key);
      if (!node) return undefined;
      incrementFreq(node);
      return node.value;
    },

    set(key, value) {
      if (capacity === 0) {
        onEvict?.(key, value);
        return;
      }

      const existing = keyMap.get(key);
      if (existing) {
        existing.value = value;
        incrementFreq(existing);
        return;
      }

      if (keyMap.size >= capacity) {
        evictLowestFreqLru();
      }

      const node = { key, value, freq: 1, prev: null, next: null };
      minFreq = 1;
      getOrCreateBucket(1).insertHead(node);
      keyMap.set(key, node);
    },

    delete(key) {
      const node = keyMap.get(key);
      if (!node) return false;

      const bucket = freqMap.get(node.freq);
      bucket.remove(node);
      keyMap.delete(key);

      if (bucket.size === 0) {
        freqMap.delete(node.freq);
        if (node.freq === minFreq) {
          recomputeMinFreq();
        }
      }
      return true;
    },

    has(key) {
      return keyMap.has(key);
    },

    get size() {
      return keyMap.size;
    },

    keys() {
      // Return keys ordered from highest frequency (MRU) to lowest frequency (LRU)
      const freqs = Array.from(freqMap.keys()).sort((a, b) => b - a);
      const result = [];
      for (const freq of freqs) {
        const bucket = freqMap.get(freq);
        let curr = bucket.head.next;
        while (curr !== bucket.tail) {
          result.push(curr.key);
          curr = curr.next;
        }
      }
      return result;
    },

    clear() {
      keyMap.clear();
      freqMap.clear();
      minFreq = 0;
    },
  };

  registerPolicyControls(policy, {
    peek(key) {
      const node = keyMap.get(key);
      return node ? node.value : undefined;
    },
    entriesOldestFirst() {
      // Lowest frequency LRU -> highest frequency MRU for policy migration
      const freqs = Array.from(freqMap.keys()).sort((a, b) => a - b);
      const result = [];
      for (const freq of freqs) {
        const bucket = freqMap.get(freq);
        let curr = bucket.tail.prev;
        while (curr !== bucket.head) {
          result.push([curr.key, curr.value]);
          curr = curr.prev;
        }
      }
      return result;
    },
    resize(newCapacity) {
      capacity = validateCapacity(newCapacity);
      while (keyMap.size > capacity) {
        if (!evictLowestFreqLru()) break;
      }
    },
  });

  return policy;
}
