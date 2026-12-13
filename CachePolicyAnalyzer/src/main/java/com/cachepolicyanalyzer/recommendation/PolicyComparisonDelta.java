package com.cachepolicyanalyzer.recommendation;

/**
 * Per-policy measured metrics, differences relative to the top policy, and structural memory/speed notes.
 */
public class PolicyComparisonDelta {

    private final String policyName;
    private final int cacheCapacity;
    private final long hits;
    private final long misses;
    private final double hitRatePercent;
    private final double missRatePercent;
    private final long evictions;
    private final double simulationTimeMillis;
    private final double simNanosPerRequest;
    private final double hitRateDiffVsBestPercent;
    private final long hitCountDiffVsBest;
    private final long evictionDiffVsBest;
    private final String memoryOverheadLabel;
    private final long estimatedMemoryBytes;

    public PolicyComparisonDelta(
            String policyName,
            int cacheCapacity,
            long hits,
            long misses,
            double hitRatePercent,
            double missRatePercent,
            long evictions,
            double simulationTimeMillis,
            double simNanosPerRequest,
            double hitRateDiffVsBestPercent,
            long hitCountDiffVsBest,
            long evictionDiffVsBest,
            String memoryOverheadLabel,
            long estimatedMemoryBytes) {
        this.policyName = policyName;
        this.cacheCapacity = cacheCapacity;
        this.hits = hits;
        this.misses = misses;
        this.hitRatePercent = hitRatePercent;
        this.missRatePercent = missRatePercent;
        this.evictions = evictions;
        this.simulationTimeMillis = simulationTimeMillis;
        this.simNanosPerRequest = simNanosPerRequest;
        this.hitRateDiffVsBestPercent = hitRateDiffVsBestPercent;
        this.hitCountDiffVsBest = hitCountDiffVsBest;
        this.evictionDiffVsBest = evictionDiffVsBest;
        this.memoryOverheadLabel = memoryOverheadLabel;
        this.estimatedMemoryBytes = estimatedMemoryBytes;
    }

    public String getPolicyName() {
        return policyName;
    }

    public int getCacheCapacity() {
        return cacheCapacity;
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

    public double getMissRatePercent() {
        return missRatePercent;
    }

    public long getEvictions() {
        return evictions;
    }

    public double getSimulationTimeMillis() {
        return simulationTimeMillis;
    }

    public double getSimNanosPerRequest() {
        return simNanosPerRequest;
    }

    public double getHitRateDiffVsBestPercent() {
        return hitRateDiffVsBestPercent;
    }

    public long getHitCountDiffVsBest() {
        return hitCountDiffVsBest;
    }

    public long getEvictionDiffVsBest() {
        return evictionDiffVsBest;
    }

    public String getMemoryOverheadLabel() {
        return memoryOverheadLabel;
    }

    public long getEstimatedMemoryBytes() {
        return estimatedMemoryBytes;
    }
}
