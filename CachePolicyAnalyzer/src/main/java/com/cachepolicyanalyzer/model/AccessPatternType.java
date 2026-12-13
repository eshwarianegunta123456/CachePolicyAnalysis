package com.cachepolicyanalyzer.model;

import java.util.ArrayList;
import java.util.List;

/**
 * Represents realistic e-commerce product access patterns simulated by the workload generator.
 */
public enum AccessPatternType {
    FLASH_SALE("Flash Sale", "A small number of popular products receive repeated requests", true),
    NORMAL_SHOPPING("Normal Shopping", "Product requests are distributed across the catalog with moderate popularity differences", true),
    SEASONAL_DEMAND("Seasonal Demand", "Certain categories or products become popular during a simulated period", true),
    NEW_PRODUCT_LAUNCH("New Product Launch", "Newly introduced products receive a sudden increase in requests", true),
    SEQUENTIAL_BROWSING("Sequential Browsing", "Users browse products in a sequential or category-based manner", true),
    ZIPFIAN_DISTRIBUTION("Zipfian Distribution", "A small group of products receives a disproportionately large number of requests", true),
    RANDOM_ACCESS("Random Access", "Products are selected randomly from the catalog", true),

    // Uploaded CSV trace marker (handled separately from generated workloads)
    CSV_TRACE("Uploaded CSV Trace", "Real product request sequence loaded from an uploaded CSV file", false),

    // Legacy enum constants preserved for backwards compatibility with existing database rows
    TRENDING_SHIFT("Trending Shift", "Popular product set shifts over time across browsing windows", false),
    GENERAL_BROWSING("General Browsing", "Broad catalog exploration with moderate repeat visits", false),
    SEQUENTIAL_CATALOG("Sequential Catalog Scan", "Paginated category browsing across consecutive SKUs", false);

    private final String displayName;
    private final String description;
    private final boolean selectable;

    AccessPatternType(String displayName, String description, boolean selectable) {
        this.displayName = displayName;
        this.description = description;
        this.selectable = selectable;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getDescription() {
        return description;
    }

    public boolean isSelectable() {
        return selectable;
    }

    /**
     * Returns the primary workload patterns exposed to the UI and benchmark suite.
     */
    public static List<AccessPatternType> selectableValues() {
        List<AccessPatternType> primary = new ArrayList<AccessPatternType>();
        for (AccessPatternType type : values()) {
            if (type.selectable) {
                primary.add(type);
            }
        }
        return primary;
    }
}
