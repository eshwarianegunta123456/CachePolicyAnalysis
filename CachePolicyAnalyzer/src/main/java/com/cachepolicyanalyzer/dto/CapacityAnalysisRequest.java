package com.cachepolicyanalyzer.dto;

import com.cachepolicyanalyzer.model.AccessPatternType;

import java.util.List;

/**
 * Request payload for running a multi-capacity cache sweep over one shared request sequence.
 */
public class CapacityAnalysisRequest {

    private String sourceType;
    private AccessPatternType pattern;
    private int catalogSize;
    private int requestCount;
    private Long seed;
    private String traceId;
    private List<Integer> capacities;

    public String getSourceType() {
        return sourceType;
    }

    public void setSourceType(String sourceType) {
        this.sourceType = sourceType;
    }

    public AccessPatternType getPattern() {
        return pattern;
    }

    public void setPattern(AccessPatternType pattern) {
        this.pattern = pattern;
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

    public String getTraceId() {
        return traceId;
    }

    public void setTraceId(String traceId) {
        this.traceId = traceId;
    }

    public List<Integer> getCapacities() {
        return capacities;
    }

    public void setCapacities(List<Integer> capacities) {
        this.capacities = capacities;
    }
}
