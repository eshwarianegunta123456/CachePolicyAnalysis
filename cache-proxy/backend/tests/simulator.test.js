import { describe, it, expect } from 'vitest';
import {
  simulate,
  compareAll,
  zipfTrace,
  recencyTrace,
  scanTrace,
} from '../src/core/index.js';

describe('Simulator and Trace Generators', () => {
  it('generates deterministic traces for a given seed', () => {
    expect(zipfTrace(50, 20, 1.0, 123)).toEqual(zipfTrace(50, 20, 1.0, 123));
    expect(recencyTrace(50, 20, 5, 123)).toEqual(recencyTrace(50, 20, 5, 123));
    expect(scanTrace(10, 4)).toEqual([
      'key-0', 'key-1', 'key-2', 'key-3',
      'key-0', 'key-1', 'key-2', 'key-3',
      'key-0', 'key-1',
    ]);
  });

  it('produces 0% hit rate for sequential scan exceeding capacity', () => {
    const trace = scanTrace(500, 150);
    const results = compareAll(trace, 100);
    expect(results.fifo.hitRate).toBe(0);
    expect(results.lru.hitRate).toBe(0);
    expect(results.lfu.hitRate).toBe(0);
  });

  it('shows LFU wins Zipfian trace while LRU wins recency-biased trace (no single winner)', () => {
    const zipf = zipfTrace(20_000, 1000, 1.0, 42);
    const zipfRes = compareAll(zipf, 100);

    expect(zipfRes.lfu.hitRate).toBeGreaterThan(zipfRes.lru.hitRate);
    expect(zipfRes.lru.hitRate).toBeGreaterThan(zipfRes.fifo.hitRate);

    const recency = recencyTrace(20_000, 1000, 80, 42);
    const recencyRes = compareAll(recency, 100);

    expect(recencyRes.lru.hitRate).toBeGreaterThan(recencyRes.lfu.hitRate);
    expect(recencyRes.lru.hitRate).toBeGreaterThan(recencyRes.fifo.hitRate);
  });

  it('simulate() returns complete statistics for a single policy', () => {
    const res = simulate(['A', 'B', 'A', 'C'], 'lru', 2);
    expect(res).toEqual({
      policy: 'lru',
      capacity: 2,
      requests: 4,
      hits: 1,
      misses: 3,
      evictions: 1,
      hitRate: 0.25,
    });
  });
});
