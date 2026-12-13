package com.cachepolicyanalyzer.workload;

import com.cachepolicyanalyzer.model.AccessPatternType;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;

/**
 * Generates reproducible synthetic e-commerce product SKU access sequences
 * across realistic traffic patterns for cache policy benchmarking.
 */
public class WorkloadGenerator {

    public static final long DEFAULT_SEED = 42L;
    private static final String SKU_PREFIX = "SKU-";

    private final long seed;

    public WorkloadGenerator() {
        this(DEFAULT_SEED);
    }

    public WorkloadGenerator(long seed) {
        this.seed = seed;
    }

    public long getSeed() {
        return seed;
    }

    /**
     * Generates a reproducible sequence of product SKUs for the given access pattern.
     *
     * @param pattern      e-commerce access pattern to simulate
     * @param catalogSize  total number of distinct products in the catalog
     * @param requestCount number of product requests to generate
     * @return ordered list of requested product SKUs
     */
    public List<String> generate(AccessPatternType pattern, int catalogSize, int requestCount) {
        if (pattern == null) {
            throw new IllegalArgumentException("AccessPatternType must not be null");
        }
        if (catalogSize <= 0) {
            throw new IllegalArgumentException("Catalog size must be greater than 0, got: " + catalogSize);
        }
        if (requestCount <= 0) {
            throw new IllegalArgumentException("Request count must be greater than 0, got: " + requestCount);
        }

        Random random = new Random(seed + pattern.ordinal());
        switch (pattern) {
            case FLASH_SALE:
                return generateFlashSale(random, catalogSize, requestCount);
            case NORMAL_SHOPPING:
            case GENERAL_BROWSING:
                return generateNormalShopping(random, catalogSize, requestCount);
            case SEASONAL_DEMAND:
            case TRENDING_SHIFT:
                return generateSeasonalDemand(random, catalogSize, requestCount);
            case NEW_PRODUCT_LAUNCH:
                return generateNewProductLaunch(random, catalogSize, requestCount);
            case SEQUENTIAL_BROWSING:
            case SEQUENTIAL_CATALOG:
                return generateSequentialBrowsing(random, catalogSize, requestCount);
            case ZIPFIAN_DISTRIBUTION:
                return generateZipfianDistribution(random, catalogSize, requestCount);
            case RANDOM_ACCESS:
                return generateRandomAccess(random, catalogSize, requestCount);
            case CSV_TRACE:
                throw new IllegalArgumentException("CSV_TRACE must be loaded from an uploaded CSV file, not generated");
            default:
                throw new IllegalStateException("Unhandled access pattern: " + pattern);
        }
    }

    private List<String> generateFlashSale(Random random, int catalogSize, int requestCount) {
        List<String> requests = new ArrayList<String>(requestCount);
        int hotPoolSize = Math.max(1, Math.min(catalogSize, Math.max(5, catalogSize / 12)));

        for (int i = 0; i < requestCount; i++) {
            // 80% of requests target a small flash-sale SKU pool; 20% hit the broader catalog.
            int skuIndex = (random.nextDouble() < 0.80)
                    ? random.nextInt(hotPoolSize)
                    : random.nextInt(catalogSize);
            requests.add(formatSku(skuIndex));
        }
        return requests;
    }

    private List<String> generateNormalShopping(Random random, int catalogSize, int requestCount) {
        List<String> requests = new ArrayList<String>(requestCount);
        int popularCutoff = Math.max(1, catalogSize / 5);
        int midCutoff = Math.max(popularCutoff, catalogSize / 2);

        for (int i = 0; i < requestCount; i++) {
            double roll = random.nextDouble();
            int skuIndex;
            if (roll < 0.55) {
                skuIndex = random.nextInt(popularCutoff);
            } else if (roll < 0.85 && midCutoff > popularCutoff) {
                skuIndex = popularCutoff + random.nextInt(midCutoff - popularCutoff);
            } else {
                skuIndex = random.nextInt(catalogSize);
            }
            requests.add(formatSku(skuIndex));
        }
        return requests;
    }

    private List<String> generateSeasonalDemand(Random random, int catalogSize, int requestCount) {
        List<String> requests = new ArrayList<String>(requestCount);
        int seasonCount = 4;
        int seasonLength = Math.max(1, requestCount / seasonCount);
        int categorySize = Math.max(1, Math.min(catalogSize, Math.max(5, catalogSize / 10)));

        for (int i = 0; i < requestCount; i++) {
            int season = Math.min(seasonCount - 1, i / seasonLength);
            int categoryStart = (season * Math.max(1, catalogSize / seasonCount)) % catalogSize;

            // 85% of traffic concentrates on the active seasonal category; 15% browses elsewhere.
            int skuIndex = (random.nextDouble() < 0.85)
                    ? (categoryStart + random.nextInt(categorySize)) % catalogSize
                    : random.nextInt(catalogSize);
            requests.add(formatSku(skuIndex));
        }
        return requests;
    }

    private List<String> generateNewProductLaunch(Random random, int catalogSize, int requestCount) {
        List<String> requests = new ArrayList<String>(requestCount);
        int launchPoolSize = Math.max(1, Math.min(catalogSize, Math.max(3, catalogSize / 12)));
        int existingCatalogSize = Math.max(1, catalogSize - launchPoolSize);
        int launchStartIndex = catalogSize - launchPoolSize;
        int launchRequestThreshold = requestCount / 4;

        for (int i = 0; i < requestCount; i++) {
            int skuIndex;
            if (i < launchRequestThreshold) {
                // Pre-launch phase: traffic flows across existing catalog products.
                skuIndex = random.nextInt(existingCatalogSize);
            } else if (random.nextDouble() < 0.80) {
                // Post-launch spike: newly introduced products receive 80% of incoming traffic.
                skuIndex = launchStartIndex + random.nextInt(launchPoolSize);
            } else {
                skuIndex = random.nextInt(catalogSize);
            }
            requests.add(formatSku(skuIndex));
        }
        return requests;
    }

    private List<String> generateSequentialBrowsing(Random random, int catalogSize, int requestCount) {
        List<String> requests = new ArrayList<String>(requestCount);
        int cursor = 0;
        for (int i = 0; i < requestCount; i++) {
            if (i > 0 && random.nextDouble() < 0.15) {
                int recentBackstep = 1 + random.nextInt(Math.min(4, cursor + 1));
                int revisitIndex = (cursor - recentBackstep + catalogSize) % catalogSize;
                requests.add(formatSku(revisitIndex));
            } else {
                requests.add(formatSku(cursor));
                cursor = (cursor + 1) % catalogSize;
            }
        }
        return requests;
    }

    private List<String> generateZipfianDistribution(Random random, int catalogSize, int requestCount) {
        List<String> requests = new ArrayList<String>(requestCount);
        double[] cdf = buildZipfCdf(catalogSize, 1.05);

        for (int i = 0; i < requestCount; i++) {
            double sample = random.nextDouble();
            int pos = Arrays.binarySearch(cdf, sample);
            int skuIndex = (pos >= 0) ? pos : Math.min(catalogSize - 1, -pos - 1);
            requests.add(formatSku(skuIndex));
        }
        return requests;
    }

    private double[] buildZipfCdf(int catalogSize, double skewExponent) {
        double[] cdf = new double[catalogSize];
        double harmonicSum = 0.0;
        for (int rank = 1; rank <= catalogSize; rank++) {
            harmonicSum += 1.0 / Math.pow(rank, skewExponent);
            cdf[rank - 1] = harmonicSum;
        }
        for (int i = 0; i < catalogSize; i++) {
            cdf[i] /= harmonicSum;
        }
        cdf[catalogSize - 1] = 1.0;
        return cdf;
    }

    private List<String> generateRandomAccess(Random random, int catalogSize, int requestCount) {
        List<String> requests = new ArrayList<String>(requestCount);
        for (int i = 0; i < requestCount; i++) {
            requests.add(formatSku(random.nextInt(catalogSize)));
        }
        return requests;
    }

    private String formatSku(int index) {
        return SKU_PREFIX + String.format("%04d", index + 1);
    }
}
