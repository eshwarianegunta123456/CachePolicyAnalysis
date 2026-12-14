import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import {
  createPolicy,
  CacheStore,
  simulate,
  zipfTrace,
  recencyTrace,
  scanTrace,
} from '../backend/src/core/index.js';

let passed = 0;
let failed = 0;

async function runCheck(name, fn) {
  const stores = new Set();
  const track = (store) => {
    stores.add(store);
    return store;
  };

  try {
    await fn(track);
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}`);
    console.error(`  ${err?.stack || err}`);
  } finally {
    for (const store of stores) {
      store.stopCleanup();
    }
  }
}

function replayOnPolicy(policyName, capacity, keys) {
  const evicted = [];
  const policy = createPolicy(policyName, capacity, {
    onEvict: (key) => evicted.push(key),
  });

  let hits = 0;
  let misses = 0;

  for (const key of keys) {
    if (policy.get(key) !== undefined) {
      hits++;
    } else {
      misses++;
      policy.set(key, key);
    }
  }

  return { policy, evicted, hits, misses };
}

await runCheck('1. FIFO capacity 2, A,B,A,C: evicts A; final keys B,C', () => {
  const { policy, evicted } = replayOnPolicy('fifo', 2, ['A', 'B', 'A', 'C']);
  assert.deepEqual(evicted, ['A']);
  assert.deepEqual(policy.keys(), ['B', 'C']);
});

await runCheck('2. LRU capacity 2, A,B,A,C: evicts B; final keys A,C', () => {
  const { policy, evicted } = replayOnPolicy('lru', 2, ['A', 'B', 'A', 'C']);
  assert.deepEqual(evicted, ['B']);
  assert.equal(policy.size, 2);
  assert.equal(policy.has('A'), true);
  assert.equal(policy.has('C'), true);
  assert.deepEqual([...policy.keys()].sort(), ['A', 'C']);
});

await runCheck('3. LFU capacity 2, A,A,A,B,C,D: evicts B then C; A survives', () => {
  const { policy, evicted } = replayOnPolicy('lfu', 2, ['A', 'A', 'A', 'B', 'C', 'D']);
  assert.deepEqual(evicted, ['B', 'C']);
  assert.equal(policy.has('A'), true);
  assert.equal(policy.has('D'), true);
  assert.equal(policy.size, 2);
});

await runCheck('4. LFU ties evict the least recently used key', () => {
  const evicted = [];
  const lfu = createPolicy('lfu', 2, { onEvict: (k) => evicted.push(k) });

  // Tie at freq 1: A inserted before B, so A is LRU and must be evicted first
  lfu.set('A', 1);
  lfu.set('B', 2);
  lfu.set('C', 3); // evicts A; remaining: B(freq=1), C(freq=1)
  assert.deepEqual(evicted, ['A']);

  // Raise both to freq 2 in order B then C -> B is LRU at freq 2
  assert.equal(lfu.get('B'), 2);
  assert.equal(lfu.get('C'), 3);
  lfu.set('D', 4); // tie at freq 2 -> evicts B
  assert.deepEqual(evicted, ['A', 'B']);
  assert.equal(lfu.has('C'), true);
  assert.equal(lfu.has('D'), true);
});

await runCheck('5. Trace X,Y,X,Z,X,W: verify LRU and LFU hits, misses, and evictions', () => {
  const trace = ['X', 'Y', 'X', 'Z', 'X', 'W'];

  const lruSim = simulate(trace, 'lru', 2);
  assert.equal(lruSim.hits, 2);
  assert.equal(lruSim.misses, 4);
  assert.equal(lruSim.evictions, 2);

  const lfuSim = simulate(trace, 'lfu', 2);
  assert.equal(lfuSim.hits, 2);
  assert.equal(lfuSim.misses, 4);
  assert.equal(lfuSim.evictions, 2);

  const lruReplay = replayOnPolicy('lru', 2, trace);
  const lfuReplay = replayOnPolicy('lfu', 2, trace);
  assert.deepEqual(lruReplay.evicted, ['Y', 'Z']);
  assert.deepEqual(lfuReplay.evicted, ['Y', 'Z']);
});

await runCheck(
  '6. CacheStore: hits/misses, TTL expiry, cleanup timer start/stop, policy switching, capacity shrink, clear',
  async (track) => {
    const store = track(new CacheStore({ policy: 'fifo', capacity: 4 }));

    // Hits & misses
    assert.equal(store.get('missing'), undefined);
    store.set('k1', 'v1');
    assert.equal(store.get('k1'), 'v1');
    assert.equal(store.stats().hits, 1);
    assert.equal(store.stats().misses, 1);

    // Per-entry TTL lazy expiry
    store.set('ephemeral', 'temp', 30);
    assert.equal(store.has('ephemeral'), true);
    await delay(60);
    assert.equal(store.get('ephemeral'), undefined);
    assert.equal(store.stats().expirations, 1);
    assert.equal(store.stats().misses, 2);

    // Cleanup timer start & stop
    store.startCleanup(25);
    store.set('autoExpire', 'bye', 20);
    assert.equal(store.size, 2); // k1 + autoExpire
    await delay(75);
    assert.equal(store.size, 1); // autoExpire purged by background timer
    assert.equal(store.stats().expirations, 2);

    store.stopCleanup();
    store.set('manualExpire', 'wait', 20);
    await delay(60);
    // Timer is stopped, so expired entry stays until lazily accessed
    assert.equal(store.size, 2);
    assert.equal(store.get('manualExpire'), undefined);
    assert.equal(store.size, 1);
    assert.equal(store.stats().expirations, 3);

    // Policy switching preserving entries
    store.set('k2', 'v2');
    store.set('k3', 'v3');
    store.set('k4', 'v4');
    assert.equal(store.size, 4);
    store.setPolicy('lru');
    assert.equal(store.policyName, 'lru');
    assert.equal(store.size, 4);
    assert.equal(store.get('k1'), 'v1');
    assert.equal(store.get('k2'), 'v2');
    assert.equal(store.get('k3'), 'v3');
    assert.equal(store.get('k4'), 'v4');

    // Capacity shrinking & eviction counters
    const evictionsBefore = store.stats().evictions;
    store.setCapacity(2);
    assert.equal(store.capacity, 2);
    assert.equal(store.size, 2);
    assert.equal(store.stats().evictions, evictionsBefore + 2);
    // k3 and k4 were accessed most recently under LRU
    assert.equal(store.has('k3'), true);
    assert.equal(store.has('k4'), true);

    // Clear (entries only, then with resetStats)
    store.clear();
    assert.equal(store.size, 0);
    assert.equal(store.has('k3'), false);
    assert.ok(store.stats().hits > 0);

    store.clear({ resetStats: true });
    assert.deepEqual(store.stats(), {
      policy: 'lru',
      capacity: 2,
      size: 0,
      hits: 0,
      misses: 0,
      evictions: 0,
      expirations: 0,
      hitRate: 0,
    });
  }
);

await runCheck(
  '7. Trace generators: deterministic seeds, different seeds differ, requested lengths respected',
  () => {
    const z1a = zipfTrace(100, 50, 1.0, 1234);
    const z1b = zipfTrace(100, 50, 1.0, 1234);
    const z2 = zipfTrace(100, 50, 1.0, 5678);
    assert.equal(z1a.length, 100);
    assert.deepEqual(z1a, z1b);
    assert.notDeepEqual(z1a, z2);
    assert.equal(zipfTrace(0, 10, 1.0, 1).length, 0);

    const r1a = recencyTrace(120, 50, 10, 1234);
    const r1b = recencyTrace(120, 50, 10, 1234);
    const r2 = recencyTrace(120, 50, 10, 5678);
    assert.equal(r1a.length, 120);
    assert.deepEqual(r1a, r1b);
    assert.notDeepEqual(r1a, r2);
    assert.equal(recencyTrace(0, 10, 5, 1).length, 0);

    const s1 = scanTrace(37, 10);
    assert.equal(s1.length, 37);
    assert.equal(s1[0], 'key-0');
    assert.equal(s1[10], 'key-0');
    assert.equal(scanTrace(0, 10).length, 0);
  }
);

console.log(`\nSummary: Passed: ${passed}, Failed: ${failed}`);
if (failed > 0) {
  process.exitCode = 1;
}
