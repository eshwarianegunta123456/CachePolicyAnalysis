package com.cachepolicyanalyzer.analysis;

/**
 * Workload classifications derived strictly from observed request sequence statistics.
 */
public enum WorkloadCategory {
    RECENCY_HEAVY("Recency-Heavy Workload", "Recent items are frequently re-accessed within short time windows"),
    FREQUENCY_HEAVY("Frequency-Heavy Workload", "Moderate-to-high repeat traffic concentrates on popular items"),
    SEQUENTIAL_BROWSING("Sequential Browsing Workload", "Requests progress sequentially across consecutive product IDs"),
    UNIFORM_RANDOM("Uniform Random Workload", "Requests are spread evenly across the catalog with low skew"),
    SKEWED_ZIPFIAN("Skewed / Zipfian Workload", "A small subset of products captures a disproportionate share of traffic"),
    CHANGING_POPULARITY("Changing Popularity Workload", "Popular products shift noticeably across time windows");

    private final String displayName;
    private final String summary;

    WorkloadCategory(String displayName, String summary) {
        this.displayName = displayName;
        this.summary = summary;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getSummary() {
        return summary;
    }
}
