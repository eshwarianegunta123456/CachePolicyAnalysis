package com.cachepolicyanalyzer.recommendation;

import com.cachepolicyanalyzer.analysis.WorkloadAnalysis;
import com.cachepolicyanalyzer.analysis.WorkloadAnalyzer;
import com.cachepolicyanalyzer.benchmark.BenchmarkEngine;
import com.cachepolicyanalyzer.model.AccessPatternType;
import com.cachepolicyanalyzer.model.BenchmarkResult;
import com.cachepolicyanalyzer.workload.WorkloadGenerator;

import java.util.Arrays;
import java.util.List;

/**
 * Verifies explainable cache policy recommendation, metric deltas, tie detection,
 * and beginner-friendly explanation fields across real simulated workloads.
 */
public class RecommendationEngineTest {

    public static void main(String[] args) {
        WorkloadGenerator generator = new WorkloadGenerator(42L);
        WorkloadAnalyzer analyzer = new WorkloadAnalyzer();
        BenchmarkEngine engine = new BenchmarkEngine();
        RecommendationEngine recommender = new RecommendationEngine();

        testSkewedFlashSaleRecommendation(generator, analyzer, engine, recommender);
        testSeasonalShiftRecommendation(generator, analyzer, engine, recommender);
        testTwoWayTieOnSequentialScan(generator, analyzer, engine, recommender);
        testThreeWayTieOnShortCsvTrace(analyzer, engine, recommender);

        System.out.println("ALL RecommendationEngineTest CHECKS PASSED!");
    }

    private static void testSkewedFlashSaleRecommendation(
            WorkloadGenerator generator,
            WorkloadAnalyzer analyzer,
            BenchmarkEngine engine,
            RecommendationEngine recommender) {
        List<String> seq = generator.generate(AccessPatternType.FLASH_SALE, 200, 5000);
        WorkloadAnalysis analysis = analyzer.analyze(seq);
        List<BenchmarkResult> results = engine.compareDefaultPolicies(20, AccessPatternType.FLASH_SALE, seq);

        PolicyRecommendation rec = recommender.recommend(analysis, results);
        assertFalse(rec.isTie(), "Flash sale should not be a tie");
        assertEquals("LFU", rec.getRecommendedPolicy(), "LFU should have highest measured hit rate");
        assertEquals(3, rec.getPolicyComparisons().size(), "Expected 3 policy comparison deltas");
        assertTrue(!rec.getWorkloadInfluences().isEmpty(), "Workload influences should not be empty");
        assertTrue(!rec.getAdvantages().isEmpty(), "Advantages should not be empty");
        assertTrue(!rec.getDisadvantages().isEmpty(), "Disadvantages should not be empty");
        assertTrue(!rec.getTradeOffs().isEmpty(), "Trade-offs should not be empty");
        assertTrue(rec.getLatencyAndMemoryNote().contains("NOT real website"),
                "Latency note must distinguish simulation CPU time from real website latency");
        assertTrue(rec.getMeasuredVsPredictedNote().contains("Measured benchmark outcome"),
                "Must distinguish measured results from predictions");
    }

    private static void testSeasonalShiftRecommendation(
            WorkloadGenerator generator,
            WorkloadAnalyzer analyzer,
            BenchmarkEngine engine,
            RecommendationEngine recommender) {
        List<String> seq = generator.generate(AccessPatternType.SEASONAL_DEMAND, 200, 5000);
        WorkloadAnalysis analysis = analyzer.analyze(seq);
        List<BenchmarkResult> results = engine.compareDefaultPolicies(20, AccessPatternType.SEASONAL_DEMAND, seq);

        PolicyRecommendation rec = recommender.recommend(analysis, results);
        assertFalse(rec.isTie(), "Seasonal demand should not be a tie");
        assertEquals("LRU", rec.getRecommendedPolicy(), "LRU should win on seasonal demand");
    }

    private static void testTwoWayTieOnSequentialScan(
            WorkloadGenerator generator,
            WorkloadAnalyzer analyzer,
            BenchmarkEngine engine,
            RecommendationEngine recommender) {
        List<String> seq = generator.generate(AccessPatternType.SEQUENTIAL_BROWSING, 200, 5000);
        WorkloadAnalysis analysis = analyzer.analyze(seq);
        List<BenchmarkResult> results = engine.compareDefaultPolicies(20, AccessPatternType.SEQUENTIAL_BROWSING, seq);

        PolicyRecommendation rec = recommender.recommend(analysis, results);
        assertTrue(rec.isTie(), "FIFO and LRU should tie on sequential browsing");
        assertEquals(Arrays.asList("FIFO", "LRU"), rec.getTiedPolicies(), "FIFO and LRU should be listed as tied");
        assertTrue(rec.getHeadline().contains("Tie detected"), "Headline should clearly report a tie");
    }

    private static void testThreeWayTieOnShortCsvTrace(
            WorkloadAnalyzer analyzer,
            BenchmarkEngine engine,
            RecommendationEngine recommender) {
        List<String> seq = Arrays.asList("P101", "P102", "P101", "P103");
        WorkloadAnalysis analysis = analyzer.analyze(seq);
        List<BenchmarkResult> results = engine.compareDefaultPolicies(2, AccessPatternType.CSV_TRACE, seq);

        PolicyRecommendation rec = recommender.recommend(analysis, results);
        assertTrue(rec.isTie(), "All three policies should tie on P101,P102,P101,P103 with capacity 2");
        assertEquals(Arrays.asList("FIFO", "LRU", "LFU"), rec.getTiedPolicies(),
                "All 3 policies should be in tiedPolicies");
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

    private static void assertFalse(boolean condition, String message) {
        if (condition) {
            throw new AssertionError(message);
        }
    }
}
