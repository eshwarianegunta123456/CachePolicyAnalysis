import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRecommendationSentence } from '../src/replayUtils.js';

test('buildRecommendationSentence highlights percentage-point gains over other policies', () => {
  const sentence = buildRecommendationSentence({
    traceLength: 500,
    capacity: 50,
    recommended: 'lfu',
    results: [
      { policy: 'fifo', hits: 250, misses: 250, hitRate: 0.5, evictions: 200 },
      { policy: 'lru', hits: 300, misses: 200, hitRate: 0.6, evictions: 150 },
      { policy: 'lfu', hits: 350, misses: 150, hitRate: 0.7, evictions: 100 },
    ],
  });

  assert.match(sentence, /LFU \(70\.0% hit rate\) beats LRU by 10\.0 percentage points and FIFO by 20\.0 percentage points/);
});

test('buildRecommendationSentence explains hit-rate ties broken by fewer evictions', () => {
  const sentence = buildRecommendationSentence({
    traceLength: 100,
    capacity: 10,
    recommended: 'lru',
    results: [
      { policy: 'fifo', hits: 40, misses: 60, hitRate: 0.4, evictions: 50 },
      { policy: 'lru', hits: 60, misses: 40, hitRate: 0.6, evictions: 30 },
      { policy: 'lfu', hits: 60, misses: 40, hitRate: 0.6, evictions: 32 },
    ],
  });

  assert.match(sentence, /LRU ties LFU at 60\.0% hit rate with fewer evictions \(30 vs 32\)/);
});
