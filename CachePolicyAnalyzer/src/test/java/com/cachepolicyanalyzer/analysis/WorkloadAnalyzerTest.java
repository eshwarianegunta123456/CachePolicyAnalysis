package com.cachepolicyanalyzer.analysis;

import com.cachepolicyanalyzer.model.AccessPatternType;
import com.cachepolicyanalyzer.workload.WorkloadGenerator;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Verifies statistical workload metrics and data-driven classification across all 6 categories.
 */
public class WorkloadAnalyzerTest {

    public static void main(String[] args) {
        WorkloadAnalyzer analyzer = new WorkloadAnalyzer();

        testExactCountsAndPercentages(analyzer);
        testAllSixClassificationsFromRawSequences(analyzer);
        testInvalidEmptySequence(analyzer);

        System.out.println("ALL WorkloadAnalyzerTest CHECKS PASSED!");
    }

    private static void testExactCountsAndPercentages(WorkloadAnalyzer analyzer) {
        List<String> trace = Arrays.asList("P101", "P102", "P101", "P103");
        WorkloadAnalysis analysis = analyzer.analyze(trace);

        assertEquals(4, analysis.getTotalRequests(), "Total requests mismatch");
        assertEquals(3, analysis.getUniqueProducts(), "Unique products mismatch");
        assertEquals(1, analysis.getRepeatedRequestCount(), "Repeated count mismatch");
        assertClose(25.0, analysis.getRepeatedRequestPercent(), 0.01, "Repeated % mismatch");
        assertEquals(2, analysis.getOneTimeProductCount(), "One-time product count mismatch");
        assertClose(50.0, analysis.getOneTimeAccessPercent(), 0.01, "One-time access % mismatch");
        assertEquals(Integer.valueOf(2), analysis.getProductFrequencies().get("P101"), "P101 frequency mismatch");
        assertEquals(Integer.valueOf(1), analysis.getProductFrequencies().get("P102"), "P102 frequency mismatch");
        assertEquals("P101", analysis.getTopProducts().get(0).getProductId(), "Top product should be P101");
        assertClose(2.0, analysis.getAverageReuseDistance(), 0.01, "Reuse distance for P101 should be 2.0");
    }

    private static void testAllSixClassificationsFromRawSequences(WorkloadAnalyzer analyzer) {
        WorkloadGenerator generator = new WorkloadGenerator(42L);

        // 1. Sequential Browsing
        WorkloadAnalysis seqAnalysis = analyzer.analyze(
                generator.generate(AccessPatternType.SEQUENTIAL_BROWSING, 200, 5000));
        printSummary("Sequential trace", seqAnalysis);
        assertEquals(WorkloadCategory.SEQUENTIAL_BROWSING, seqAnalysis.getClassification(),
                "Expected SEQUENTIAL_BROWSING classification");

        // 2. Changing Popularity (Seasonal Demand / New Product Launch)
        WorkloadAnalysis seasonalAnalysis = analyzer.analyze(
                generator.generate(AccessPatternType.SEASONAL_DEMAND, 200, 5000));
        printSummary("Seasonal trace", seasonalAnalysis);
        assertEquals(WorkloadCategory.CHANGING_POPULARITY, seasonalAnalysis.getClassification(),
                "Expected CHANGING_POPULARITY classification for seasonal shift");

        WorkloadAnalysis launchAnalysis = analyzer.analyze(
                generator.generate(AccessPatternType.NEW_PRODUCT_LAUNCH, 200, 5000));
        printSummary("New launch trace", launchAnalysis);
        assertEquals(WorkloadCategory.CHANGING_POPULARITY, launchAnalysis.getClassification(),
                "Expected CHANGING_POPULARITY classification for product launch spike");

        // 3. Skewed / Zipfian (Flash Sale / Zipfian Distribution)
        WorkloadAnalysis flashAnalysis = analyzer.analyze(
                generator.generate(AccessPatternType.FLASH_SALE, 200, 5000));
        printSummary("Flash sale trace", flashAnalysis);
        assertEquals(WorkloadCategory.SKEWED_ZIPFIAN, flashAnalysis.getClassification(),
                "Expected SKEWED_ZIPFIAN classification for flash sale");

        WorkloadAnalysis zipfAnalysis = analyzer.analyze(
                generator.generate(AccessPatternType.ZIPFIAN_DISTRIBUTION, 200, 5000));
        printSummary("Zipfian trace", zipfAnalysis);
        assertEquals(WorkloadCategory.SKEWED_ZIPFIAN, zipfAnalysis.getClassification(),
                "Expected SKEWED_ZIPFIAN classification for Zipfian trace");

        // 4. Frequency-Heavy (Normal Shopping)
        WorkloadAnalysis normalAnalysis = analyzer.analyze(
                generator.generate(AccessPatternType.NORMAL_SHOPPING, 200, 5000));
        printSummary("Normal shopping trace", normalAnalysis);
        assertEquals(WorkloadCategory.FREQUENCY_HEAVY, normalAnalysis.getClassification(),
                "Expected FREQUENCY_HEAVY classification for normal shopping");

        // 5. Uniform Random
        WorkloadAnalysis randomAnalysis = analyzer.analyze(
                generator.generate(AccessPatternType.RANDOM_ACCESS, 200, 5000));
        printSummary("Random access trace", randomAnalysis);
        assertEquals(WorkloadCategory.UNIFORM_RANDOM, randomAnalysis.getClassification(),
                "Expected UNIFORM_RANDOM classification for uniform random access");

        // 6. Recency-Heavy (non-sequential items re-accessed in tight short-term bursts)
        List<String> recencyTrace = buildRecencyBurstTrace(12, 4, 25, 4);
        WorkloadAnalysis recencyAnalysis = analyzer.analyze(recencyTrace);
        printSummary("Recency burst trace", recencyAnalysis);
        assertEquals(WorkloadCategory.RECENCY_HEAVY, recencyAnalysis.getClassification(),
                "Expected RECENCY_HEAVY classification for tight local repeat bursts");
    }

    private static List<String> buildRecencyBurstTrace(int distinctGroups, int groupSize, int burstRepeats, int cycles) {
        List<String> trace = new ArrayList<String>();
        for (int c = 0; c < cycles; c++) {
            for (int g = 0; g < distinctGroups; g++) {
                for (int r = 0; r < burstRepeats; r++) {
                    for (int k = groupSize - 1; k >= 0; k--) {
                        int skuNum = ((g * 17 + k * 7) % 500) + 1;
                        trace.add("ITEM-" + skuNum);
                    }
                }
            }
        }
        return trace;
    }

    private static void testInvalidEmptySequence(WorkloadAnalyzer analyzer) {
        boolean threw = false;
        try {
            analyzer.analyze(Arrays.<String>asList());
        } catch (IllegalArgumentException ex) {
            threw = true;
        }
        assertTrue(threw, "Empty sequence should throw IllegalArgumentException");
    }

    private static void printSummary(String label, WorkloadAnalysis a) {
        System.out.printf("%s -> %s | repeat=%.1f%%, oneTime=%.1f%%, top10=%.1f%%, gini=%.2f, reuse=%.1f, shift=%.2f, seq=%.1f%%%n",
                label, a.getClassification().name(), a.getRepeatedRequestPercent(),
                a.getOneTimeAccessPercent(), a.getTop10PercentConcentration(),
                a.getGiniCoefficient(), a.getAverageReuseDistance(),
                a.getPopularityShiftScore(), a.getSequentialTransitionPercent());
    }

    private static void assertEquals(Object expected, Object actual, String message) {
        if (expected == null ? actual != null : !expected.equals(actual)) {
            throw new AssertionError(message + " | Expected: " + expected + ", Actual: " + actual);
        }
    }

    private static void assertClose(double expected, double actual, double tolerance, String message) {
        if (Math.abs(expected - actual) > tolerance) {
            throw new AssertionError(message + " | Expected: " + expected + ", Actual: " + actual);
        }
    }

    private static void assertTrue(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }
}
