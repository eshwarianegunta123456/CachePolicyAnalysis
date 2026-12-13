package com.cachepolicyanalyzer.workload;

import com.cachepolicyanalyzer.benchmark.BenchmarkEngine;
import com.cachepolicyanalyzer.model.AccessPatternType;
import com.cachepolicyanalyzer.model.BenchmarkResult;

import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Verifies all e-commerce workload generators, request counts, SKU bounds,
 * seed reproducibility, repeated SKUs, and shared-sequence execution in BenchmarkEngine.
 */
public class WorkloadGeneratorTest {

    public static void main(String[] args) {
        testAllSelectableWorkloadsRespectCountCatalogAndRepeats();
        testSeedReproducibilityAndVariation();
        testSingleSequenceSharedAcrossPolicies();
        testInvalidInputs();

        System.out.println("ALL WorkloadGeneratorTest CHECKS PASSED!");
    }

    private static void testAllSelectableWorkloadsRespectCountCatalogAndRepeats() {
        List<AccessPatternType> patterns = AccessPatternType.selectableValues();
        assertEquals(7, patterns.size(), "Expected 7 selectable e-commerce workload patterns");

        int[] requestCounts = {1, 25, 500, 2500};
        int catalogSize = 100;
        WorkloadGenerator generator = new WorkloadGenerator(42L);

        for (AccessPatternType pattern : patterns) {
            for (int requestCount : requestCounts) {
                List<String> sequence = generator.generate(pattern, catalogSize, requestCount);
                assertEquals(requestCount, sequence.size(),
                        "Generated sequence size must match requestCount for " + pattern);

                Set<String> uniqueSkus = new HashSet<String>();
                for (String sku : sequence) {
                    assertTrue(sku.startsWith("SKU-"), "SKU format invalid: " + sku);
                    int index = Integer.parseInt(sku.substring(4));
                    assertTrue(index >= 1 && index <= catalogSize,
                            "SKU index out of catalog bounds [1.." + catalogSize + "]: " + index);
                    uniqueSkus.add(sku);
                }

                if (requestCount > catalogSize) {
                    assertTrue(uniqueSkus.size() < requestCount,
                            "Expected repeated products in " + pattern + " for " + requestCount + " requests");
                }
            }
            System.out.println("Verified workload generation for pattern: " + pattern.name());
        }
    }

    private static void testSeedReproducibilityAndVariation() {
        int catalogSize = 150;
        int requestCount = 300;

        for (AccessPatternType pattern : AccessPatternType.selectableValues()) {
            WorkloadGenerator genA = new WorkloadGenerator(12345L);
            WorkloadGenerator genB = new WorkloadGenerator(12345L);
            WorkloadGenerator genC = new WorkloadGenerator(99999L);

            List<String> seqA = genA.generate(pattern, catalogSize, requestCount);
            List<String> seqB = genB.generate(pattern, catalogSize, requestCount);
            List<String> seqC = genC.generate(pattern, catalogSize, requestCount);

            assertEquals(seqA, seqB, "Same seed must produce identical sequence for " + pattern);
            assertTrue(!seqA.equals(seqC), "Different seeds should produce distinct sequences for " + pattern);
        }
    }

    private static void testSingleSequenceSharedAcrossPolicies() {
        WorkloadGenerator generator = new WorkloadGenerator(77L);
        BenchmarkEngine engine = new BenchmarkEngine();

        for (AccessPatternType pattern : AccessPatternType.selectableValues()) {
            List<String> sequence = Collections.unmodifiableList(
                    generator.generate(pattern, 120, 600)
            );
            List<BenchmarkResult> results = engine.compareDefaultPolicies(20, pattern, sequence);
            assertEquals(3, results.size(), "Expected results for FIFO, LRU, and LFU");

            for (BenchmarkResult result : results) {
                assertEquals(600, result.getTotalRequests(), "Total requests mismatch");
                assertEquals(600L, result.getHits() + result.getMisses(),
                        "Hits + misses must equal requestCount for " + result.getPolicyName());
            }
        }
    }

    private static void testInvalidInputs() {
        WorkloadGenerator generator = new WorkloadGenerator(42L);
        assertThrowsIllegalArgument(new Runnable() {
            @Override
            public void run() {
                generator.generate(null, 10, 10);
            }
        }, "null pattern");
        assertThrowsIllegalArgument(new Runnable() {
            @Override
            public void run() {
                generator.generate(AccessPatternType.FLASH_SALE, 0, 10);
            }
        }, "zero catalogSize");
        assertThrowsIllegalArgument(new Runnable() {
            @Override
            public void run() {
                generator.generate(AccessPatternType.FLASH_SALE, 10, 0);
            }
        }, "zero requestCount");
    }

    private static void assertThrowsIllegalArgument(Runnable action, String label) {
        boolean thrown = false;
        try {
            action.run();
        } catch (IllegalArgumentException ex) {
            thrown = true;
        }
        assertTrue(thrown, "Expected IllegalArgumentException for " + label);
    }

    private static void assertEquals(Object expected, Object actual, String message) {
        if (expected == null ? actual != null : !expected.equals(actual)) {
            throw new AssertionError(message + " | Expected: " + expected + ", Actual: " + actual);
        }
    }

    private static void assertTrue(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }
}
