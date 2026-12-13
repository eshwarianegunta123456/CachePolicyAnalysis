package com.cachepolicyanalyzer.analysis;

/**
 * Frequency metrics for a single product in a request trace.
 */
public class TopProductStat {

    private final String productId;
    private final int requestCount;
    private final double sharePercent;

    public TopProductStat(String productId, int requestCount, double sharePercent) {
        this.productId = productId;
        this.requestCount = requestCount;
        this.sharePercent = sharePercent;
    }

    public String getProductId() {
        return productId;
    }

    public int getRequestCount() {
        return requestCount;
    }

    public double getSharePercent() {
        return sharePercent;
    }
}
