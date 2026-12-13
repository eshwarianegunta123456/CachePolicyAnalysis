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
 * JPA entity storing each policy's benchmark outcome and workload statistics in MySQL.
 */
@Entity
@Table(name = "benchmark_history")
public class BenchmarkHistoryRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 36)
    private String runId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private AccessPatternType patternType;

    @Column(nullable = false)
    private int cacheCapacity;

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

    @Column(name = "workload_classification", length = 32)
    private String workloadClassification;

    @Column(name = "repeat_rate_percent")
    private Double repeatRatePercent;

    @Column(name = "one_time_access_percent")
    private Double oneTimeAccessPercent;

    @Column(name = "top10_concentration_percent")
    private Double top10ConcentrationPercent;

    @Column(name = "gini_coefficient")
    private Double giniCoefficient;

    @Column(name = "average_reuse_distance")
    private Double averageReuseDistance;

    @Column(name = "popularity_shift_score")
    private Double popularityShiftScore;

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

    protected BenchmarkHistoryRecord() {
        // Required by JPA
    }

    public BenchmarkHistoryRecord(
            String runId,
            AccessPatternType patternType,
            int cacheCapacity,
            int catalogSize,
            int requestCount,
            Long workloadSeed,
            String traceId,
            String traceFilename,
            String workloadClassification,
            Double repeatRatePercent,
            Double oneTimeAccessPercent,
            Double top10ConcentrationPercent,
            Double giniCoefficient,
            Double averageReuseDistance,
            Double popularityShiftScore,
            String policyName,
            long hits,
            long misses,
            double hitRatePercent,
            long evictions,
            double executionTimeMillis,
            String recommendedPolicy,
            Instant createdAt) {
        this.runId = runId;
        this.patternType = patternType;
        this.cacheCapacity = cacheCapacity;
        this.catalogSize = catalogSize;
        this.requestCount = requestCount;
        this.workloadSeed = workloadSeed;
        this.traceId = traceId;
        this.traceFilename = traceFilename;
        this.workloadClassification = workloadClassification;
        this.repeatRatePercent = repeatRatePercent;
        this.oneTimeAccessPercent = oneTimeAccessPercent;
        this.top10ConcentrationPercent = top10ConcentrationPercent;
        this.giniCoefficient = giniCoefficient;
        this.averageReuseDistance = averageReuseDistance;
        this.popularityShiftScore = popularityShiftScore;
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

    public String getRunId() {
        return runId;
    }

    public AccessPatternType getPatternType() {
        return patternType;
    }

    public int getCacheCapacity() {
        return cacheCapacity;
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

    public String getWorkloadClassification() {
        return workloadClassification;
    }

    public Double getRepeatRatePercent() {
        return repeatRatePercent;
    }

    public Double getOneTimeAccessPercent() {
        return oneTimeAccessPercent;
    }

    public Double getTop10ConcentrationPercent() {
        return top10ConcentrationPercent;
    }

    public Double getGiniCoefficient() {
        return giniCoefficient;
    }

    public Double getAverageReuseDistance() {
        return averageReuseDistance;
    }

    public Double getPopularityShiftScore() {
        return popularityShiftScore;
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
