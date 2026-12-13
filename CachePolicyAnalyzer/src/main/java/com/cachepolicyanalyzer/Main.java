package com.cachepolicyanalyzer;

import com.cachepolicyanalyzer.benchmark.BenchmarkEngine;
import com.cachepolicyanalyzer.model.AccessPatternType;
import com.cachepolicyanalyzer.model.BenchmarkResult;
import com.cachepolicyanalyzer.workload.WorkloadGenerator;

import java.util.List;

/**
 * CLI entry point for running cache policy benchmarks across e-commerce workloads.
 * Optional CLI arguments: <cacheCapacity> <catalogSize> <requestCount> <seed>
 */
public class Main {

    private static final int DEFAULT_CACHE_CAPACITY = 20;
    private static final int DEFAULT_CATALOG_SIZE = 200;
    private static final int DEFAULT_REQUEST_COUNT = 5000;
    private static final long DEFAULT_SEED = 42L;

    public static void main(String[] args) {
        int cacheCapacity = parseArg(args, 0, DEFAULT_CACHE_CAPACITY);
        int catalogSize = parseArg(args, 1, DEFAULT_CATALOG_SIZE);
        int requestCount = parseArg(args, 2, DEFAULT_REQUEST_COUNT);
        long seed = parseLongArg(args, 3, DEFAULT_SEED);

        WorkloadGenerator generator = new WorkloadGenerator(seed);
        BenchmarkEngine engine = new BenchmarkEngine();

        System.out.println("==========================================================================");
        System.out.println(" CachePolicyAnalyzer - E-Commerce Cache Replacement Benchmark");
        System.out.println("==========================================================================");
        System.out.printf(" Config: Cache Capacity=%d | Catalog Size=%d SKUs | Requests=%d | Seed=%d%n%n",
                cacheCapacity, catalogSize, requestCount, seed);

        for (AccessPatternType pattern : AccessPatternType.selectableValues()) {
            List<String> workload = generator.generate(pattern, catalogSize, requestCount);
            List<BenchmarkResult> results = engine.compareDefaultPolicies(cacheCapacity, pattern, workload);
            BenchmarkResult best = engine.identifyBestPolicy(results);

            printPatternReport(pattern, results, best);
        }
    }

    private static void printPatternReport(
            AccessPatternType pattern,
            List<BenchmarkResult> results,
            BenchmarkResult best) {
        System.out.println("Pattern: " + pattern.getDisplayName() + " - " + pattern.getDescription());
        System.out.println("--------------------------------------------------------------------------");
        System.out.printf("%-8s | %-10s | %-10s | %-10s | %-10s | %-10s%n",
                "Policy", "Hits", "Misses", "Hit Rate", "Evictions", "Time (ms)");
        System.out.println("--------------------------------------------------------------------------");

        for (BenchmarkResult result : results) {
            System.out.printf("%-8s | %-10d | %-10d | %9.2f%% | %-10d | %9.3f%n",
                    result.getPolicyName(),
                    result.getHits(),
                    result.getMisses(),
                    result.getHitRatePercent(),
                    result.getEvictions(),
                    result.getExecutionTimeMillis());
        }

        System.out.println("--------------------------------------------------------------------------");
        System.out.printf("Recommended Policy: %s (Hit Rate: %.2f%%, Evictions: %d)%n%n",
                best.getPolicyName(), best.getHitRatePercent(), best.getEvictions());
    }

    private static int parseArg(String[] args, int index, int defaultValue) {
        if (args.length <= index) {
            return defaultValue;
        }
        try {
            int parsed = Integer.parseInt(args[index]);
            return parsed > 0 ? parsed : defaultValue;
        } catch (NumberFormatException ex) {
            return defaultValue;
        }
    }

    private static long parseLongArg(String[] args, int index, long defaultValue) {
        if (args.length <= index) {
            return defaultValue;
        }
        try {
            return Long.parseLong(args[index]);
        } catch (NumberFormatException ex) {
            return defaultValue;
        }
    }
}
