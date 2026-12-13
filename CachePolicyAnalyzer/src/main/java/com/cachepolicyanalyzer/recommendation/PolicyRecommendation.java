package com.cachepolicyanalyzer.recommendation;

import java.util.List;

/**
 * Explainable cache policy recommendation backed by measured benchmark results
 * and observed statistical workload characteristics.
 */
public class PolicyRecommendation {

    private final String recommendedPolicy;
    private final boolean tie;
    private final List<String> tiedPolicies;
    private final double measuredHitRatePercent;
    private final double measuredMissRatePercent;
    private final long measuredEvictions;
    private final double measuredSimulationTimeMillis;
    private final String headline;
    private final List<String> comparisonSummaries;
    private final List<String> workloadInfluences;
    private final List<String> advantages;
    private final List<String> disadvantages;
    private final List<String> tradeOffs;
    private final String latencyAndMemoryNote;
    private final String measuredVsPredictedNote;
    private final List<PolicyComparisonDelta> policyComparisons;

    public PolicyRecommendation(
            String recommendedPolicy,
            boolean tie,
            List<String> tiedPolicies,
            double measuredHitRatePercent,
            double measuredMissRatePercent,
            long measuredEvictions,
            double measuredSimulationTimeMillis,
            String headline,
            List<String> comparisonSummaries,
            List<String> workloadInfluences,
            List<String> advantages,
            List<String> disadvantages,
            List<String> tradeOffs,
            String latencyAndMemoryNote,
            String measuredVsPredictedNote,
            List<PolicyComparisonDelta> policyComparisons) {
        this.recommendedPolicy = recommendedPolicy;
        this.tie = tie;
        this.tiedPolicies = tiedPolicies;
        this.measuredHitRatePercent = measuredHitRatePercent;
        this.measuredMissRatePercent = measuredMissRatePercent;
        this.measuredEvictions = measuredEvictions;
        this.measuredSimulationTimeMillis = measuredSimulationTimeMillis;
        this.headline = headline;
        this.comparisonSummaries = comparisonSummaries;
        this.workloadInfluences = workloadInfluences;
        this.advantages = advantages;
        this.disadvantages = disadvantages;
        this.tradeOffs = tradeOffs;
        this.latencyAndMemoryNote = latencyAndMemoryNote;
        this.measuredVsPredictedNote = measuredVsPredictedNote;
        this.policyComparisons = policyComparisons;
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

    public double getMeasuredHitRatePercent() {
        return measuredHitRatePercent;
    }

    public double getMeasuredMissRatePercent() {
        return measuredMissRatePercent;
    }

    public long getMeasuredEvictions() {
        return measuredEvictions;
    }

    public double getMeasuredSimulationTimeMillis() {
        return measuredSimulationTimeMillis;
    }

    public String getHeadline() {
        return headline;
    }

    public List<String> getComparisonSummaries() {
        return comparisonSummaries;
    }

    public List<String> getWorkloadInfluences() {
        return workloadInfluences;
    }

    public List<String> getAdvantages() {
        return advantages;
    }

    public List<String> getDisadvantages() {
        return disadvantages;
    }

    public List<String> getTradeOffs() {
        return tradeOffs;
    }

    public String getLatencyAndMemoryNote() {
        return latencyAndMemoryNote;
    }

    public String getMeasuredVsPredictedNote() {
        return measuredVsPredictedNote;
    }

    public List<PolicyComparisonDelta> getPolicyComparisons() {
        return policyComparisons;
    }
}
