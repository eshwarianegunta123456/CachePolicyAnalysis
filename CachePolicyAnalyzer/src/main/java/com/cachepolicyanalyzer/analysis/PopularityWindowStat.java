package com.cachepolicyanalyzer.analysis;

/**
 * Summarizes product popularity inside one contiguous time slice of the request sequence.
 */
public class PopularityWindowStat {

    private final String windowLabel;
    private final int startRequestIndex;
    private final int endRequestIndex;
    private final int uniqueProducts;
    private final String topProductId;
    private final double topProductSharePercent;

    public PopularityWindowStat(
            String windowLabel,
            int startRequestIndex,
            int endRequestIndex,
            int uniqueProducts,
            String topProductId,
            double topProductSharePercent) {
        this.windowLabel = windowLabel;
        this.startRequestIndex = startRequestIndex;
        this.endRequestIndex = endRequestIndex;
        this.uniqueProducts = uniqueProducts;
        this.topProductId = topProductId;
        this.topProductSharePercent = topProductSharePercent;
    }

    public String getWindowLabel() {
        return windowLabel;
    }

    public int getStartRequestIndex() {
        return startRequestIndex;
    }

    public int getEndRequestIndex() {
        return endRequestIndex;
    }

    public int getUniqueProducts() {
        return uniqueProducts;
    }

    public String getTopProductId() {
        return topProductId;
    }

    public double getTopProductSharePercent() {
        return topProductSharePercent;
    }
}
