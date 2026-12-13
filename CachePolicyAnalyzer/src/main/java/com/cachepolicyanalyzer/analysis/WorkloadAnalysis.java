package com.cachepolicyanalyzer.analysis;

import java.util.List;
import java.util.Map;

/**
 * Immutable statistical analysis and classification of an e-commerce product request trace.
 * Independent of any specific cache replacement algorithm.
 */
public class WorkloadAnalysis {

    private final int totalRequests;
    private final int uniqueProducts;
    private final int repeatedRequestCount;
    private final double repeatedRequestPercent;
    private final int oneTimeProductCount;
    private final double oneTimeAccessPercent;
    private final double oneTimeProductSharePercent;
    private final double averageReuseDistance;
    private final double shortTermRepeatPercent;
    private final double sequentialTransitionPercent;
    private final double top10PercentConcentration;
    private final double giniCoefficient;
    private final double popularityShiftScore;
    private final WorkloadCategory classification;
    private final String classificationDisplayName;
    private final String classificationReason;
    private final Map<String, Integer> productFrequencies;
    private final List<TopProductStat> topProducts;
    private final List<FrequencyBucketStat> frequencyDistribution;
    private final List<PopularityWindowStat> popularityWindows;

    public WorkloadAnalysis(
            int totalRequests,
            int uniqueProducts,
            int repeatedRequestCount,
            double repeatedRequestPercent,
            int oneTimeProductCount,
            double oneTimeAccessPercent,
            double oneTimeProductSharePercent,
            double averageReuseDistance,
            double shortTermRepeatPercent,
            double sequentialTransitionPercent,
            double top10PercentConcentration,
            double giniCoefficient,
            double popularityShiftScore,
            WorkloadCategory classification,
            String classificationReason,
            Map<String, Integer> productFrequencies,
            List<TopProductStat> topProducts,
            List<FrequencyBucketStat> frequencyDistribution,
            List<PopularityWindowStat> popularityWindows) {
        this.totalRequests = totalRequests;
        this.uniqueProducts = uniqueProducts;
        this.repeatedRequestCount = repeatedRequestCount;
        this.repeatedRequestPercent = repeatedRequestPercent;
        this.oneTimeProductCount = oneTimeProductCount;
        this.oneTimeAccessPercent = oneTimeAccessPercent;
        this.oneTimeProductSharePercent = oneTimeProductSharePercent;
        this.averageReuseDistance = averageReuseDistance;
        this.shortTermRepeatPercent = shortTermRepeatPercent;
        this.sequentialTransitionPercent = sequentialTransitionPercent;
        this.top10PercentConcentration = top10PercentConcentration;
        this.giniCoefficient = giniCoefficient;
        this.popularityShiftScore = popularityShiftScore;
        this.classification = classification;
        this.classificationDisplayName = classification.getDisplayName();
        this.classificationReason = classificationReason;
        this.productFrequencies = productFrequencies;
        this.topProducts = topProducts;
        this.frequencyDistribution = frequencyDistribution;
        this.popularityWindows = popularityWindows;
    }

    public int getTotalRequests() {
        return totalRequests;
    }

    public int getUniqueProducts() {
        return uniqueProducts;
    }

    public int getRepeatedRequestCount() {
        return repeatedRequestCount;
    }

    public double getRepeatedRequestPercent() {
        return repeatedRequestPercent;
    }

    public int getOneTimeProductCount() {
        return oneTimeProductCount;
    }

    public double getOneTimeAccessPercent() {
        return oneTimeAccessPercent;
    }

    public double getOneTimeProductSharePercent() {
        return oneTimeProductSharePercent;
    }

    public double getAverageReuseDistance() {
        return averageReuseDistance;
    }

    public double getShortTermRepeatPercent() {
        return shortTermRepeatPercent;
    }

    public double getSequentialTransitionPercent() {
        return sequentialTransitionPercent;
    }

    public double getTop10PercentConcentration() {
        return top10PercentConcentration;
    }

    public double getGiniCoefficient() {
        return giniCoefficient;
    }

    public double getPopularityShiftScore() {
        return popularityShiftScore;
    }

    public WorkloadCategory getClassification() {
        return classification;
    }

    public String getClassificationDisplayName() {
        return classificationDisplayName;
    }

    public String getClassificationReason() {
        return classificationReason;
    }

    public Map<String, Integer> getProductFrequencies() {
        return productFrequencies;
    }

    public List<TopProductStat> getTopProducts() {
        return topProducts;
    }

    public List<FrequencyBucketStat> getFrequencyDistribution() {
        return frequencyDistribution;
    }

    public List<PopularityWindowStat> getPopularityWindows() {
        return popularityWindows;
    }
}
