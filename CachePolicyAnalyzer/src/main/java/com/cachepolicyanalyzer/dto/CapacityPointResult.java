package com.cachepolicyanalyzer.dto;

import com.cachepolicyanalyzer.model.BenchmarkResult;

import java.util.List;

/**
 * Holds FIFO, LRU, and LFU benchmark measurements for one tested cache capacity.
 */
public class CapacityPointResult {

    private final int capacity;
    private final String recommendedPolicy;
    private final boolean tie;
    private final List<String> tiedPolicies;
    private final List<BenchmarkResult> results;

    public CapacityPointResult(
            int capacity,
            String recommendedPolicy,
            boolean tie,
            List<String> tiedPolicies,
            List<BenchmarkResult> results) {
        this.capacity = capacity;
        this.recommendedPolicy = recommendedPolicy;
        this.tie = tie;
        this.tiedPolicies = tiedPolicies;
        this.results = results;
    }

    public int getCapacity() {
        return capacity;
    }

    public String getRecommendedPolicy() {
        return recommendedPolicy;
    }

    public boolean isTie() {
        return tie;
    }

    public List<String> getTiedPolicies() {
        return tiedPolicies;
    }

    public List<BenchmarkResult> getResults() {
        return results;
    }
}
