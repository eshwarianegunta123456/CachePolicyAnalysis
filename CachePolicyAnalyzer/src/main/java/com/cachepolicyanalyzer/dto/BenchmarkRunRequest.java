package com.cachepolicyanalyzer.dto;

import com.cachepolicyanalyzer.model.AccessPatternType;

/**
 * Request payload for triggering a cache policy comparison benchmark via REST API.
 */
public class BenchmarkRunRequest {

    private AccessPatternType pattern;
    private int capacity;
    private int catalogSize;
    private int requestCount;
    private Long seed;

    public AccessPatternType getPattern() {
        return pattern;
    }

    public void setPattern(AccessPatternType pattern) {
        this.pattern = pattern;
    }

    public int getCapacity() {
        return capacity;
    }

    public void setCapacity(int capacity) {
        this.capacity = capacity;
    }

    public int getCatalogSize() {
        return catalogSize;
    }

    public void setCatalogSize(int catalogSize) {
        this.catalogSize = catalogSize;
    }

    public int getRequestCount() {
        return requestCount;
    }

    public void setRequestCount(int requestCount) {
        this.requestCount = requestCount;
    }

    public Long getSeed() {
        return seed;
    }

    public void setSeed(Long seed) {
        this.seed = seed;
    }
}
