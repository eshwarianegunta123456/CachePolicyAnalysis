package com.cachepolicyanalyzer.analysis;

/**
 * Histogram bucket summarizing how many products and requests fall into a frequency range.
 */
public class FrequencyBucketStat {

    private final String label;
    private final int productCount;
    private final int requestCount;
    private final double requestSharePercent;

    public FrequencyBucketStat(
            String label,
            int productCount,
            int requestCount,
            double requestSharePercent) {
        this.label = label;
        this.productCount = productCount;
        this.requestCount = requestCount;
        this.requestSharePercent = requestSharePercent;
    }

    public String getLabel() {
        return label;
    }

    public int getProductCount() {
        return productCount;
    }

    public int getRequestCount() {
        return requestCount;
    }

    public double getRequestSharePercent() {
        return requestSharePercent;
    }
}
