package com.cachepolicyanalyzer.benchmark;

import com.cachepolicyanalyzer.cache.CachePolicy;
import com.cachepolicyanalyzer.cache.FIFOCache;
import com.cachepolicyanalyzer.cache.LFUCache;
import com.cachepolicyanalyzer.cache.LRUCache;
import com.cachepolicyanalyzer.model.AccessPatternType;
import com.cachepolicyanalyzer.model.BenchmarkResult;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Executes cache replacement policies against product workloads and compares performance.
 */
public class BenchmarkEngine {

    /**
     * Runs a single cache policy through the supplied request sequence.
     * On a cache miss, the simulated product payload is loaded into the cache.
     */
    public BenchmarkResult run(
            CachePolicy<String, String> policy,
            AccessPatternType patternType,
            List<String> workload) {
        if (policy == null) {
            throw new IllegalArgumentException("CachePolicy must not be null");
        }
        if (workload == null) {
            throw new IllegalArgumentException("Workload must not be null");
        }

        policy.clear();
        long startNanos = System.nanoTime();

        for (String sku : workload) {
            String cachedProduct = policy.get(sku);
            if (cachedProduct == null) {
                policy.put(sku, "ProductData[" + sku + "]");
            }
        }

        long elapsedNanos = System.nanoTime() - startNanos;

        return new BenchmarkResult(
                policy.getName(),
                patternType,
                policy.getCapacity(),
                workload.size(),
                policy.getHits(),
                policy.getMisses(),
                policy.getEvictions(),
                elapsedNanos
        );
    }

    /**
     * Benchmarks FIFO, LRU, and LFU with identical cache capacity on the same workload.
     */
    public List<BenchmarkResult> compareDefaultPolicies(
            int cacheCapacity,
            AccessPatternType patternType,
            List<String> workload) {
        List<CachePolicy<String, String>> policies = Arrays.<CachePolicy<String, String>>asList(
                new FIFOCache<String, String>(cacheCapacity),
                new LRUCache<String, String>(cacheCapacity),
                new LFUCache<String, String>(cacheCapacity)
        );
        return comparePolicies(policies, patternType, workload);
    }

    /**
     * Benchmarks a caller-provided list of cache policies on the same workload.
     */
    public List<BenchmarkResult> comparePolicies(
            List<CachePolicy<String, String>> policies,
            AccessPatternType patternType,
            List<String> workload) {
        List<BenchmarkResult> results = new ArrayList<BenchmarkResult>(policies.size());
        for (CachePolicy<String, String> policy : policies) {
            results.add(run(policy, patternType, workload));
        }
        return results;
    }

    /**
     * Identifies the winning policy by highest hit rate (breaking ties by fewer evictions, then faster execution).
     */
    public BenchmarkResult identifyBestPolicy(List<BenchmarkResult> results) {
        if (results == null || results.isEmpty()) {
            throw new IllegalArgumentException("Results list must not be empty");
        }

        BenchmarkResult best = results.get(0);
        for (int i = 1; i < results.size(); i++) {
            BenchmarkResult candidate = results.get(i);
            if (isBetter(candidate, best)) {
                best = candidate;
            }
        }
        return best;
    }

    private boolean isBetter(BenchmarkResult candidate, BenchmarkResult currentBest) {
        if (candidate.getHits() != currentBest.getHits()) {
            return candidate.getHits() > currentBest.getHits();
        }
        if (candidate.getEvictions() != currentBest.getEvictions()) {
            return candidate.getEvictions() < currentBest.getEvictions();
        }
        return candidate.getExecutionTimeNanos() < currentBest.getExecutionTimeNanos();
    }
}
