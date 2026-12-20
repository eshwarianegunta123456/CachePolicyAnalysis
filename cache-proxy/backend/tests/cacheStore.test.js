import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CacheStore } from '../src/core/index.js';

describe('CacheStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('tracks hits, misses, evictions, and hitRate in stats()', () => {
    const store = new CacheStore({ policy: 'lru', capacity: 2 });

    expect(store.get('missing')).toBeUndefined();
    store.set('A', 1);
    store.set('B', 2);
    expect(store.get('A')).toBe(1);
    store.set('C', 3); // evicts B

    const s = store.stats();
    expect(s).toEqual({
      policy: 'lru',
      capacity: 2,
      size: 2,
      hits: 1,
      misses: 1,
      evictions: 1,
      expirations: 0,
      hitRate: 0.5,
    });
  });

  it('lazily expires entries on get() and has() using per-entry TTL', () => {
    const events = [];
    const store = new CacheStore({
      policy: 'lru',
      capacity: 5,
      defaultTtlMs: 1000,
      onEvict: (key, val, reason) => events.push({ key, val, reason }),
    });

    store.set('short', 'v1', 500);
    store.set('default', 'v2');
    store.set('forever', 'v3', null);

    vi.advanceTimersByTime(499);
    expect(store.has('short')).toBe(true);
    expect(store.get('short')).toBe('v1');

    vi.advanceTimersByTime(2); // total 501ms
    expect(store.get('short')).toBeUndefined();
    expect(store.get('default')).toBe('v2');
    expect(store.has('forever')).toBe(true);

    vi.advanceTimersByTime(600); // total 1101ms
    expect(store.has('default')).toBe(false);
    expect(store.get('forever')).toBe('v3');

    expect(events).toEqual([
      { key: 'short', val: 'v1', reason: 'expired' },
      { key: 'default', val: 'v2', reason: 'expired' },
    ]);
    expect(store.stats().expirations).toBe(2);
  });

  it('runs a stoppable background cleanup timer', () => {
    const store = new CacheStore({
      policy: 'fifo',
      capacity: 4,
      cleanupIntervalMs: 500,
    });

    store.set('a', 1, 300);
    store.set('b', 2, 1200);
    expect(store.size).toBe(2);

    vi.advanceTimersByTime(500); // 'a' expired and purged by timer
    expect(store.size).toBe(1);
    expect(store.stats().expirations).toBe(1);

    store.stopCleanup();
    vi.advanceTimersByTime(2000); // timer stopped, so 'b' isn't purged until accessed
    expect(store.size).toBe(1);
    expect(store.get('b')).toBeUndefined(); // lazy expiry cleans it up on access
    expect(store.size).toBe(0);
  });

  it('migrates surviving entries when switching policies via setPolicy()', () => {
    const store = new CacheStore({ policy: 'fifo', capacity: 3 });
    store.set('A', 1);
    store.set('B', 2);
    store.set('C', 3);

    // Switch to LRU: A is oldest, C is newest; accessing A should now promote A
    store.setPolicy('lru');
    expect(store.policyName).toBe('lru');
    expect(store.size).toBe(3);
    expect(store.stats().evictions).toBe(0);

    expect(store.get('A')).toBe(1); // A becomes MRU, B becomes LRU
    store.set('D', 4); // should evict B under LRU
    expect(store.has('B')).toBe(false);
    expect(store.has('A')).toBe(true);
    expect(store.has('C')).toBe(true);
    expect(store.has('D')).toBe(true);
  });

  it('evicts excess entries when shrinking capacity via setCapacity()', () => {
    const evicted = [];
    const store = new CacheStore({
      policy: 'lru',
      capacity: 4,
      onEvict: (key) => evicted.push(key),
    });

    store.set('A', 1);
    store.set('B', 2);
    store.set('C', 3);
    store.set('D', 4);
    store.get('A'); // order MRU->LRU: A, D, C, B

    store.setCapacity(2);
    expect(store.capacity).toBe(2);
    expect(store.size).toBe(2);
    expect(evicted).toEqual(['B', 'C']);
    expect(store.stats().evictions).toBe(2);
    expect(store.has('A')).toBe(true);
    expect(store.has('D')).toBe(true);

    // Expanding capacity works and retains existing entries
    store.setCapacity(3);
    store.set('E', 5);
    expect(store.size).toBe(3);
  });

  it('supports clear() with optional stats reset', () => {
    const store = new CacheStore({ policy: 'lru', capacity: 2 });
    store.set('A', 1);
    store.get('A');
    store.clear();

    expect(store.size).toBe(0);
    expect(store.get('A')).toBeUndefined();
    expect(store.stats().hits).toBe(1);

    store.clear({ resetStats: true });
    expect(store.stats().hits).toBe(0);
    expect(store.stats().misses).toBe(0);
  });

  it('skips caching oversized responses when maxEntryBytes is configured', () => {
    const store = new CacheStore({ policy: 'lru', capacity: 5, maxEntryBytes: 16 });

    store.set('small', { body: Buffer.alloc(10) });
    store.set('exact', { body: Buffer.alloc(16) });
    store.set('large', { body: Buffer.alloc(64) });

    expect(store.has('small')).toBe(true);
    expect(store.has('exact')).toBe(true);
    expect(store.has('large')).toBe(false);
    expect(store.size).toBe(2);
    expect(store.skippedOversize).toBe(1);
  });
});
