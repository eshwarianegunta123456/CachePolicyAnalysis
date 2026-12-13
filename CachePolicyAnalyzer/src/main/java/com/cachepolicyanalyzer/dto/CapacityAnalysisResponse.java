package com.cachepolicyanalyzer.dto;

import com.cachepolicyanalyzer.analysis.WorkloadAnalysis;
import com.cachepolicyanalyzer.model.AccessPatternType;

import java.time.Instant;
import java.util.List;

/**
 * Response payload summarizing dynamic cache capacity experiments across FIFO, LRU, and LFU.
 */
public class CapacityAnalysisResponse {

    private final String experimentId;
    private final String sourceType;
    private final AccessPatternType pattern;
    private final int catalogSize;
    private final int requestCount;
    private final Long seed;
    private final String traceId;
    private final String traceFilename;
    private final List<Integer> capacities;
    private final WorkloadAnalysis workloadAnalysis;
    private final List<CapacityPointResult> capacityPoints;
    private final List<String> insights;
    private final Instant createdAt;

    public CapacityAnalysisResponse(
            String experimentId,
            String sourceType,
            AccessPatternType pattern,
            int catalogSize,
            int requestCount,
            Long seed,
            String traceId,
            String traceFilename,
            List<Integer> capacities,
            WorkloadAnalysis workloadAnalysis,
            List<CapacityPointResult> capacityPoints,
            List<String> insights,
            Instant createdAt) {
        this.experimentId = experimentId;
        this.sourceType = sourceType;
        this.pattern = pattern;
        this.catalogSize = catalogSize;
        this.requestCount = requestCount;
        this.seed = seed;
        this.traceId = traceId;
        this.traceFilename = traceFilename;
        this.capacities = capacities;
        this.workloadAnalysis = workloadAnalysis;
        this.capacityPoints = capacityPoints;
        this.insights = insights;
        this.createdAt = createdAt;
    }

    public String getExperimentId() {
        return experimentId;
    }

    public String getSourceType() {
        return sourceType;
    }

    public AccessPatternType getPattern() {
        return pattern;
    }

    public int getCatalogSize() {
        return catalogSize;
    }

    public int getRequestCount() {
        return requestCount;
    }

    public Long getSeed() {
        return seed;
    }

    public String getTraceId() {
        return traceId;
    }

    public String getTraceFilename() {
        return traceFilename;
    }

    public List<Integer> getCapacities() {
        return capacities;
    }

    public WorkloadAnalysis getWorkloadAnalysis() {
        return workloadAnalysis;
    }

    public List<CapacityPointResult> getCapacityPoints() {
        return capacityPoints;
    }

    public List<String> getInsights() {
        return insights;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
