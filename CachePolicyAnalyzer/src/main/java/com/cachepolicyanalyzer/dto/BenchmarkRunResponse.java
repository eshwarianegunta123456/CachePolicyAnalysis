package com.cachepolicyanalyzer.dto;

import com.cachepolicyanalyzer.analysis.WorkloadAnalysis;
import com.cachepolicyanalyzer.model.AccessPatternType;
import com.cachepolicyanalyzer.model.BenchmarkResult;
import com.cachepolicyanalyzer.recommendation.PolicyRecommendation;

import java.time.Instant;
import java.util.List;

/**
 * Response payload containing workload analysis, explainable policy recommendation,
 * measured benchmark results across FIFO, LRU, and LFU, and request sequence preview.
 */
public class BenchmarkRunResponse {

    private final String runId;
    private final String sourceType;
    private final AccessPatternType pattern;
    private final int capacity;
    private final int catalogSize;
    private final int requestCount;
    private final Long seed;
    private final String traceId;
    private final String traceFilename;
    private final String recommendedPolicy;
    private final WorkloadAnalysis workloadAnalysis;
    private final PolicyRecommendation recommendation;
    private final List<BenchmarkResult> results;
    private final List<String> sequencePreview;
    private final Instant createdAt;

    public BenchmarkRunResponse(
            String runId,
            String sourceType,
            AccessPatternType pattern,
            int capacity,
            int catalogSize,
            int requestCount,
            Long seed,
            String traceId,
            String traceFilename,
            String recommendedPolicy,
            WorkloadAnalysis workloadAnalysis,
            PolicyRecommendation recommendation,
            List<BenchmarkResult> results,
            List<String> sequencePreview,
            Instant createdAt) {
        this.runId = runId;
        this.sourceType = sourceType;
        this.pattern = pattern;
        this.capacity = capacity;
        this.catalogSize = catalogSize;
        this.requestCount = requestCount;
        this.seed = seed;
        this.traceId = traceId;
        this.traceFilename = traceFilename;
        this.recommendedPolicy = recommendedPolicy;
        this.workloadAnalysis = workloadAnalysis;
        this.recommendation = recommendation;
        this.results = results;
        this.sequencePreview = sequencePreview;
        this.createdAt = createdAt;
    }

    public String getRunId() {
        return runId;
    }

    public String getSourceType() {
        return sourceType;
    }

    public AccessPatternType getPattern() {
        return pattern;
    }

    public int getCapacity() {
        return capacity;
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

    public String getRecommendedPolicy() {
        return recommendedPolicy;
    }

    public WorkloadAnalysis getWorkloadAnalysis() {
        return workloadAnalysis;
    }

    public PolicyRecommendation getRecommendation() {
        return recommendation;
    }

    public List<BenchmarkResult> getResults() {
        return results;
    }

    public List<String> getSequencePreview() {
        return sequencePreview;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
