import { describe, it, expect } from 'vitest';
import {
  LOADGEN_PATTERNS,
  buildProductIdTrace,
  computePercentile,
} from '../src/core/index.js';

describe('Shared Load Generator Helpers', () => {
  it('generates valid product IDs (1..5000) across all four patterns', () => {
    for (const pattern of LOADGEN_PATTERNS) {
      const ids = buildProductIdTrace({
        requests: 100,
        pattern,
        alpha: 1.0,
        windowSize: 20,
        uniqueKeys: 50,
        seed: 42,
      });

      expect(ids).toHaveLength(100);
      for (const id of ids) {
        expect(Number.isInteger(id)).toBe(true);
        expect(id).toBeGreaterThanOrEqual(1);
        expect(id).toBeLessThanOrEqual(50);
      }
    }
  });

  it('computes p50 and p95 percentiles accurately', () => {
    const sorted = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(computePercentile(sorted, 50)).toBe(50);
    expect(computePercentile(sorted, 95)).toBe(95);
    expect(computePercentile([], 50)).toBe(0);
  });
});
