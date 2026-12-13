package com.cachepolicyanalyzer.service;

import com.cachepolicyanalyzer.benchmark.BenchmarkEngine;
import com.cachepolicyanalyzer.model.AccessPatternType;
import com.cachepolicyanalyzer.model.BenchmarkResult;
import com.cachepolicyanalyzer.workload.WorkloadGenerator;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Verifies capacity input validation, deduplication/sorting, isolated execution per capacity,
 * and shared-sequence invariance across dynamic capacity sweeps.
 */
public class CapacityAnalysisTest {

    public static void main(String[] args) {
        CapacityAnalysisService validator = new CapacityAnalysisService(null, null);

        testCapacityValidationAndNormalization(validator);
        testIsolatedMultiCapacitySweepOnSharedSequence();

        System.out.println("ALL CapacityAnalysisTest CHECKS PASSED!");
    }

    private static void testCapacityValidationAndNormalization(CapacityAnalysisService service) {
        List<Integer> normalized = service.validateAndNormalizeCapacities(
                Arrays.asList(50, 10, 20, 10, 100, 200)
        );
        assertEquals(Arrays.asList(10, 20, 50, 100, 200), normalized,
                "Capacities should be deduplicated and sorted ascending");

        assertThrowsIllegalArgument(service, null, "null list");
        assertThrowsIllegalArgument(service, Collections.<Integer>emptyList(), "empty list");
        assertThrowsIllegalArgument(service, Arrays.asList(10, 0, 20), "zero capacity");
        assertThrowsIllegalArgument(service, Arrays.asList(10, -5), "negative capacity");
        assertThrowsIllegalArgument(service, Arrays.asList(10, null), "null entry");
    }

    private static void testIsolatedMultiCapacitySweepOnSharedSequence() {
        WorkloadGenerator generator = new WorkloadGenerator(42L);
        List<String> sharedSequence = Collections.unmodifiableList(
                generator.generate(AccessPatternType.FLASH_SALE, 200, 5000)
        );
        BenchmarkEngine engine = new BenchmarkEngine();

        int[] capacities = {10, 20, 50, 100, 200};
        for (int capacity : capacities) {
            List<BenchmarkResult> results = engine.compareDefaultPolicies(
                    capacity, AccessPatternType.FLASH_SALE, sharedSequence);
            assertEquals(3, results.size(), "Expected FIFO, LRU, and LFU results at capacity " + capacity);

            for (BenchmarkResult result : results) {
                assertEquals(capacity, result.getCacheCapacity(), "Capacity mismatch");
                assertEquals(5000L, result.getHits() + result.getMisses(),
                        "Hits + misses must equal 5000 at capacity " + capacity);
            }

            // At capacity 200 (>= catalogSize 200), zero capacity evictions can occur
            if (capacity == 200) {
                for (BenchmarkResult result : results) {
                    assertEquals(0L, result.getEvictions(),
                            "Expected 0 evictions when capacity == catalogSize for " + result.getPolicyName());
                }
            }
        }
    }

    private static void assertThrowsIllegalArgument(
            CapacityAnalysisService service,
            List<Integer> input,
            String label) {
        boolean thrown = false;
        try {
            service.validateAndNormalizeCapacities(input);
        } catch (IllegalArgumentException ex) {
            thrown = true;
        }
        if (!thrown) {
            throw new AssertionError("Expected IllegalArgumentException for " + label);
        }
    }

    private static void assertEquals(Object expected, Object actual, String message) {
        if (expected == null ? actual != null : !expected.equals(actual)) {
            throw new AssertionError(message + " | Expected: " + expected + ", Actual: " + actual);
        }
    }
}
