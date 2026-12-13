package com.cachepolicyanalyzer.model;

/**
 * Holds measured metrics from running a single cache policy against one workload.
 */
public class BenchmarkResult {

    private final String policyName;
    private final AccessPatternType patternType;
    private final int cacheCapacity;
    private final int totalRequests;
    private final long hits;
    private final long misses;
    private final long evictions;
    private final long executionTimeNanos;

    public BenchmarkResult(
            String policyName,
            AccessPatternType patternType,
            int cacheCapacity,
            int totalRequests,
            long hits,
            long misses,
            long evictions,
            long executionTimeNanos) {
        this.policyName = policyName;
        this.patternType = patternType;
        this.cacheCapacity = cacheCapacity;
        this.totalRequests = totalRequests;
        this.hits = hits;
        this.misses = misses;
        this.evictions = evictions;
        this.executionTimeNanos = executionTimeNanos;
    }

    public String getPolicyName() {
        return policyName;
    }

    public AccessPatternType getPatternType() {
        return patternType;
    }

    public int getCacheCapacity() {
        return cacheCapacity;
    }

    public int getTotalRequests() {
        return totalRequests;
    }

    public long getHits() {
        return hits;
    }

    public long getMisses() {
        return misses;
    }

    public long getEvictions() {
        return evictions;
    }

    public long getExecutionTimeNanos() {
        return executionTimeNanos;
    }

    public double getHitRatePercent() {
        if (totalRequests == 0) {
            return 0.0;
        }
        return (hits * 100.0) / totalRequests;
    }

    public double getMissRatePercent() {
        if (totalRequests == 0) {
            return 0.0;
        }
        return (misses * 100.0) / totalRequests;
    }

    public double getExecutionTimeMillis() {
        return executionTimeNanos / 1_000_000.0;
    }
}
