import { describe, it, expect, vi } from 'vitest';
import { createPolicy } from '../src/core/index.js';

function replaySequence(policyName, capacity, sequence) {
  const evicted = [];
  const policy = createPolicy(policyName, capacity, {
    onEvict: (key) => evicted.push(key),
  });

  let hits = 0;
  let misses = 0;

  for (const key of sequence) {
    if (policy.get(key) !== undefined) {
      hits++;
    } else {
      misses++;
      policy.set(key, key);
    }
  }

  return { policy, evicted, hits, misses };
}

describe('Eviction Policies via createPolicy', () => {
  it('exposes the expected policy interface and validates inputs', () => {
    const p = createPolicy('LRU', 2);
    expect(Object.keys(p).sort()).toEqual(
      ['clear', 'delete', 'get', 'has', 'keys', 'set', 'size'].sort()
    );
    expect(() => createPolicy('unknown', 2)).toThrow();
    expect(() => createPolicy('fifo', -1)).toThrow(RangeError);
    expect(() => createPolicy('lfu', 1.5)).toThrow(RangeError);
  });

  it('cap 2, A,B,A,C: LRU evicts B, FIFO evicts A', () => {
    const trace = ['A', 'B', 'A', 'C'];

    const lru = replaySequence('lru', 2, trace);
    expect(lru.evicted).toEqual(['B']);
    expect(lru.policy.has('A')).toBe(true);
    expect(lru.policy.has('C')).toBe(true);
    expect(lru.hits).toBe(1);
    expect(lru.misses).toBe(3);

    const fifo = replaySequence('fifo', 2, trace);
    expect(fifo.evicted).toEqual(['A']);
    expect(fifo.policy.has('B')).toBe(true);
    expect(fifo.policy.has('C')).toBe(true);
    expect(fifo.hits).toBe(1);
    expect(fifo.misses).toBe(3);
  });

  it('cap 2, A,A,A,B,C,D: LRU evicts A then B, LFU evicts B then C', () => {
    const trace = ['A', 'A', 'A', 'B', 'C', 'D'];

    const lru = replaySequence('lru', 2, trace);
    expect(lru.evicted).toEqual(['A', 'B']);
    expect(new Set(lru.policy.keys())).toEqual(new Set(['C', 'D']));

    const lfu = replaySequence('lfu', 2, trace);
    expect(lfu.evicted).toEqual(['B', 'C']);
    expect(new Set(lfu.policy.keys())).toEqual(new Set(['A', 'D']));
  });

  it('cap 2, X,Y,X,Z,X,W: exact trace for LRU and LFU', () => {
    const trace = ['X', 'Y', 'X', 'Z', 'X', 'W'];

    const lru = replaySequence('lru', 2, trace);
    expect(lru.evicted).toEqual(['Y', 'Z']);
    expect(lru.hits).toBe(2);
    expect(lru.misses).toBe(4);
    expect(lru.policy.keys()).toEqual(['W', 'X']);

    const lfu = replaySequence('lfu', 2, trace);
    expect(lfu.evicted).toEqual(['Y', 'Z']);
    expect(lfu.hits).toBe(2);
    expect(lfu.misses).toBe(4);
    expect(new Set(lfu.policy.keys())).toEqual(new Set(['X', 'W']));
  });

  it('FIFO updates value in place without changing insertion order', () => {
    const evicted = [];
    const fifo = createPolicy('fifo', 2, { onEvict: (k, v) => evicted.push([k, v]) });

    fifo.set('A', 1);
    fifo.set('B', 2);
    fifo.set('A', 10); // update existing key
    expect(fifo.get('A')).toBe(10);
    fifo.set('C', 3); // A is still oldest and must be evicted

    expect(evicted).toEqual([['A', 10]]);
    expect(fifo.keys()).toEqual(['B', 'C']);
  });

  it('LRU supports delete, has (without promoting), and clear', () => {
    const onEvict = vi.fn();
    const lru = createPolicy('lru', 2, { onEvict });

    lru.set('A', 1);
    lru.set('B', 2);
    expect(lru.has('A')).toBe(true); // must NOT promote A above B
    lru.set('C', 3); // A should still be LRU and evicted
    expect(onEvict).toHaveBeenCalledWith('A', 1);

    expect(lru.delete('B')).toBe(true);
    expect(lru.delete('B')).toBe(false);
    expect(lru.size).toBe(1);
    expect(lru.keys()).toEqual(['C']);

    lru.clear();
    expect(lru.size).toBe(0);
    expect(lru.keys()).toEqual([]);
    expect(onEvict).toHaveBeenCalledTimes(1); // delete and clear do not trigger onEvict
  });

  it('LFU breaks ties by LRU and maintains minFreq across deletes', () => {
    const evicted = [];
    const lfu = createPolicy('lfu', 3, { onEvict: (k) => evicted.push(k) });

    lfu.set('A', 1); // freq 1
    lfu.set('B', 2); // freq 1
    lfu.set('C', 3); // freq 1
    lfu.get('A'); // freq 2
    lfu.get('A'); // freq 3

    // Delete B (freq 1) and C (freq 1) so minFreq bucket becomes empty while A (freq 3) remains
    expect(lfu.delete('B')).toBe(true);
    expect(lfu.delete('C')).toBe(true);

    lfu.set('D', 4); // freq 1, minFreq = 1
    lfu.set('E', 5); // freq 1, cache full: A(3), E(1), D(1)
    lfu.set('F', 6); // tie at freq 1 between D and E -> D is LRU and must be evicted

    expect(evicted).toEqual(['D']);
    expect(new Set(lfu.keys())).toEqual(new Set(['A', 'E', 'F']));
  });

  it('handles capacity 0 safely', () => {
    for (const name of ['fifo', 'lru', 'lfu']) {
      const evicted = [];
      const p = createPolicy(name, 0, { onEvict: (k) => evicted.push(k) });
      p.set('A', 1);
      expect(p.size).toBe(0);
      expect(p.get('A')).toBeUndefined();
      expect(evicted).toEqual(['A']);
    }
  });
});
