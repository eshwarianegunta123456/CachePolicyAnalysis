package com.cachepolicyanalyzer.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * JPA entity persisting each (capacity, policy) measurement from a dynamic capacity sweep.
 */
@Entity
@Table(name = "capacity_experiments")
public class CapacityExperimentRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 36)
    private String experimentId;

    @Column(nullable = false, length = 16)
    private String sourceType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private AccessPatternType patternType;

    @Column(nullable = false)
    private int catalogSize;

    @Column(nullable = false)
    private int requestCount;

    @Column(name = "workload_seed")
    private Long workloadSeed;

    @Column(name = "trace_id", length = 36)
    private String traceId;

    @Column(name = "trace_filename", length = 255)
    private String traceFilename;

    @Column(nullable = false)
    private int cacheCapacity;

    @Column(nullable = false, length = 16)
    private String policyName;

    @Column(nullable = false)
    private long hits;

    @Column(nullable = false)
    private long misses;

    @Column(nullable = false)
    private double hitRatePercent;

    @Column(nullable = false)
    private long evictions;

    @Column(nullable = false)
    private double executionTimeMillis;

    @Column(nullable = false, length = 64)
    private String recommendedPolicy;

    @Column(nullable = false)
    private Instant createdAt;

    protected CapacityExperimentRecord() {
        // Required by JPA
    }

    public CapacityExperimentRecord(
            String experimentId,
            String sourceType,
            AccessPatternType patternType,
            int catalogSize,
            int requestCount,
            Long workloadSeed,
            String traceId,
            String traceFilename,
            int cacheCapacity,
            String policyName,
            long hits,
            long misses,
            double hitRatePercent,
            long evictions,
            double executionTimeMillis,
            String recommendedPolicy,
            Instant createdAt) {
        this.experimentId = experimentId;
        this.sourceType = sourceType;
        this.patternType = patternType;
        this.catalogSize = catalogSize;
        this.requestCount = requestCount;
        this.workloadSeed = workloadSeed;
        this.traceId = traceId;
        this.traceFilename = traceFilename;
        this.cacheCapacity = cacheCapacity;
        this.policyName = policyName;
        this.hits = hits;
        this.misses = misses;
        this.hitRatePercent = hitRatePercent;
        this.evictions = evictions;
        this.executionTimeMillis = executionTimeMillis;
        this.recommendedPolicy = recommendedPolicy;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getExperimentId() {
        return experimentId;
    }

    public String getSourceType() {
        return sourceType;
    }

    public AccessPatternType getPatternType() {
        return patternType;
    }

    public int getCatalogSize() {
        return catalogSize;
    }

    public int getRequestCount() {
        return requestCount;
    }

    public Long getWorkloadSeed() {
        return workloadSeed;
    }

    public String getTraceId() {
        return traceId;
    }

    public String getTraceFilename() {
        return traceFilename;
    }

    public int getCacheCapacity() {
        return cacheCapacity;
    }

    public String getPolicyName() {
        return policyName;
    }

    public long getHits() {
        return hits;
    }

    public long getMisses() {
        return misses;
    }

    public double getHitRatePercent() {
        return hitRatePercent;
    }

    public long getEvictions() {
        return evictions;
    }

    public double getExecutionTimeMillis() {
        return executionTimeMillis;
    }

    public String getRecommendedPolicy() {
        return recommendedPolicy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
