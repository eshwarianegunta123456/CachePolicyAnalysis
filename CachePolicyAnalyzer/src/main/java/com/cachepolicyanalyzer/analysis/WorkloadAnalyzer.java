package com.cachepolicyanalyzer.analysis;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Analyzes an ordered product request sequence to compute statistical workload
 * characteristics and classify the traffic pattern without relying on workload labels
 * or cache policy implementations.
 */
public class WorkloadAnalyzer {

    private static final int TOP_PRODUCTS_LIMIT = 10;
    private static final int WINDOW_COUNT = 4;

    public WorkloadAnalysis analyze(List<String> requestSequence) {
        if (requestSequence == null || requestSequence.isEmpty()) {
            throw new IllegalArgumentException("Request sequence must not be empty for workload analysis");
        }

        int totalRequests = requestSequence.size();
        Map<String, Integer> frequencies = new HashMap<String, Integer>();
        Map<String, Integer> lastSeenIndex = new HashMap<String, Integer>();

        long reuseDistanceSum = 0L;
        int repeatEvents = 0;
        int shortTermRepeats = 0;
        int sequentialTransitions = 0;

        // First pass: count frequencies and measure sequential transitions
        Integer prevNumericId = extractTrailingNumber(requestSequence.get(0));
        for (int i = 0; i < totalRequests; i++) {
            String productId = requestSequence.get(i);
            Integer currentCount = frequencies.get(productId);
            frequencies.put(productId, (currentCount == null) ? 1 : currentCount + 1);

            if (i > 0) {
                Integer currNumericId = extractTrailingNumber(productId);
                if (prevNumericId != null && currNumericId != null) {
                    int diff = currNumericId - prevNumericId;
                    if (diff == 1) {
                        sequentialTransitions++;
                    }
                }
                prevNumericId = currNumericId;
            }
        }

        int uniqueProducts = frequencies.size();
        int shortWindow = Math.max(8, Math.min(50, uniqueProducts / 4));

        // Second pass: measure reuse distance (recency) using known uniqueProducts count
        for (int i = 0; i < totalRequests; i++) {
            String productId = requestSequence.get(i);
            Integer prevIndex = lastSeenIndex.put(productId, i);
            if (prevIndex != null) {
                int distance = i - prevIndex;
                reuseDistanceSum += distance;
                repeatEvents++;
                if (distance <= shortWindow) {
                    shortTermRepeats++;
                }
            }
        }

        int repeatedRequestCount = totalRequests - uniqueProducts;
        double repeatedRequestPercent = (repeatedRequestCount * 100.0) / totalRequests;
        double averageReuseDistance = repeatEvents > 0 ? (reuseDistanceSum * 1.0) / repeatEvents : 0.0;
        double shortTermRepeatPercent = repeatEvents > 0 ? (shortTermRepeats * 100.0) / repeatEvents : 0.0;
        double sequentialTransitionPercent = totalRequests > 1
                ? (sequentialTransitions * 100.0) / (totalRequests - 1)
                : 0.0;

        List<Map.Entry<String, Integer>> sortedEntries = sortByFrequencyDescending(frequencies);

        int oneTimeProductCount = 0;
        for (Map.Entry<String, Integer> entry : sortedEntries) {
            if (entry.getValue() == 1) {
                oneTimeProductCount++;
            }
        }
        double oneTimeAccessPercent = (oneTimeProductCount * 100.0) / totalRequests;
        double oneTimeProductSharePercent = (oneTimeProductCount * 100.0) / uniqueProducts;

        int top10BucketSize = Math.max(1, (int) Math.ceil(uniqueProducts * 0.10));
        long top10RequestSum = 0L;
        for (int i = 0; i < top10BucketSize && i < sortedEntries.size(); i++) {
            top10RequestSum += sortedEntries.get(i).getValue();
        }
        double top10PercentConcentration = (top10RequestSum * 100.0) / totalRequests;

        double giniCoefficient = computeGiniCoefficient(sortedEntries, totalRequests);

        List<TopProductStat> topProducts = buildTopProducts(sortedEntries, totalRequests);
        List<FrequencyBucketStat> frequencyDistribution = buildFrequencyDistribution(sortedEntries, totalRequests);
        Map<String, Integer> orderedFrequencies = buildOrderedFrequencyMap(sortedEntries);

        List<PopularityWindowStat> popularityWindows = new ArrayList<PopularityWindowStat>();
        double popularityShiftScore = analyzePopularityOverTime(requestSequence, popularityWindows);

        ClassificationOutcome outcome = classifyWorkload(
                totalRequests,
                uniqueProducts,
                repeatedRequestPercent,
                oneTimeAccessPercent,
                averageReuseDistance,
                shortTermRepeatPercent,
                sequentialTransitionPercent,
                top10PercentConcentration,
                giniCoefficient,
                popularityShiftScore
        );

        return new WorkloadAnalysis(
                totalRequests,
                uniqueProducts,
                repeatedRequestCount,
                repeatedRequestPercent,
                oneTimeProductCount,
                oneTimeAccessPercent,
                oneTimeProductSharePercent,
                averageReuseDistance,
                shortTermRepeatPercent,
                sequentialTransitionPercent,
                top10PercentConcentration,
                giniCoefficient,
                popularityShiftScore,
                outcome.category,
                outcome.reason,
                orderedFrequencies,
                topProducts,
                frequencyDistribution,
                popularityWindows
        );
    }

    private List<Map.Entry<String, Integer>> sortByFrequencyDescending(Map<String, Integer> frequencies) {
        List<Map.Entry<String, Integer>> entries = new ArrayList<Map.Entry<String, Integer>>(frequencies.entrySet());
        Collections.sort(entries, new Comparator<Map.Entry<String, Integer>>() {
            @Override
            public int compare(Map.Entry<String, Integer> a, Map.Entry<String, Integer> b) {
                int freqCmp = Integer.compare(b.getValue(), a.getValue());
                if (freqCmp != 0) {
                    return freqCmp;
                }
                return a.getKey().compareTo(b.getKey());
            }
        });
        return entries;
    }

    private Map<String, Integer> buildOrderedFrequencyMap(List<Map.Entry<String, Integer>> sortedEntries) {
        Map<String, Integer> ordered = new LinkedHashMap<String, Integer>(sortedEntries.size());
        for (Map.Entry<String, Integer> entry : sortedEntries) {
            ordered.put(entry.getKey(), entry.getValue());
        }
        return Collections.unmodifiableMap(ordered);
    }

    private List<TopProductStat> buildTopProducts(
            List<Map.Entry<String, Integer>> sortedEntries,
            int totalRequests) {
        int limit = Math.min(TOP_PRODUCTS_LIMIT, sortedEntries.size());
        List<TopProductStat> result = new ArrayList<TopProductStat>(limit);
        for (int i = 0; i < limit; i++) {
            Map.Entry<String, Integer> entry = sortedEntries.get(i);
            double share = (entry.getValue() * 100.0) / totalRequests;
            result.add(new TopProductStat(entry.getKey(), entry.getValue(), share));
        }
        return Collections.unmodifiableList(result);
    }

    private List<FrequencyBucketStat> buildFrequencyDistribution(
            List<Map.Entry<String, Integer>> sortedEntries,
            int totalRequests) {
        String[] labels = {"1 access", "2-5 accesses", "6-20 accesses", "21-50 accesses", "51+ accesses"};
        int[] productCounts = new int[labels.length];
        int[] requestCounts = new int[labels.length];

        for (Map.Entry<String, Integer> entry : sortedEntries) {
            int freq = entry.getValue();
            int bucketIndex;
            if (freq == 1) {
                bucketIndex = 0;
            } else if (freq <= 5) {
                bucketIndex = 1;
            } else if (freq <= 20) {
                bucketIndex = 2;
            } else if (freq <= 50) {
                bucketIndex = 3;
            } else {
                bucketIndex = 4;
            }
            productCounts[bucketIndex]++;
            requestCounts[bucketIndex] += freq;
        }

        List<FrequencyBucketStat> buckets = new ArrayList<FrequencyBucketStat>(labels.length);
        for (int i = 0; i < labels.length; i++) {
            double share = (requestCounts[i] * 100.0) / totalRequests;
            buckets.add(new FrequencyBucketStat(labels[i], productCounts[i], requestCounts[i], share));
        }
        return Collections.unmodifiableList(buckets);
    }

    /**
     * Computes Gini coefficient across per-product request counts (0 = uniform, ~1 = extreme skew).
     */
    private double computeGiniCoefficient(List<Map.Entry<String, Integer>> sortedEntries, int totalRequests) {
        int n = sortedEntries.size();
        if (n <= 1 || totalRequests == 0) {
            return 0.0;
        }
        // Sort ascending by count for standard Gini formula
        double weightedSum = 0.0;
        for (int idx = 0; idx < n; idx++) {
            int rankAsc = idx + 1;
            int count = sortedEntries.get(n - 1 - idx).getValue();
            weightedSum += (2.0 * rankAsc - n - 1) * count;
        }
        return Math.max(0.0, Math.min(1.0, weightedSum / (n * (double) totalRequests)));
    }

    /**
     * Divides the request sequence into up to 4 windows and computes average total-variation shift
     * (0 = stationary popularity, 1 = completely disjoint popularity across adjacent periods).
     */
    private double analyzePopularityOverTime(
            List<String> sequence,
            List<PopularityWindowStat> outWindows) {
        int total = sequence.size();
        int windows = (total >= WINDOW_COUNT * 2) ? WINDOW_COUNT : 1;
        int windowSize = total / windows;

        List<Map<String, Double>> distributions = new ArrayList<Map<String, Double>>(windows);

        for (int w = 0; w < windows; w++) {
            int start = w * windowSize;
            int end = (w == windows - 1) ? total : (start + windowSize);
            int count = end - start;

            Map<String, Integer> windowCounts = new HashMap<String, Integer>();
            String topId = sequence.get(start);
            int topCount = 0;

            for (int i = start; i < end; i++) {
                String sku = sequence.get(i);
                int updated = (windowCounts.containsKey(sku) ? windowCounts.get(sku) : 0) + 1;
                windowCounts.put(sku, updated);
                if (updated > topCount) {
                    topCount = updated;
                    topId = sku;
                }
            }

            Map<String, Double> prob = new HashMap<String, Double>(windowCounts.size());
            for (Map.Entry<String, Integer> entry : windowCounts.entrySet()) {
                prob.put(entry.getKey(), entry.getValue() / (double) count);
            }
            distributions.add(prob);

            double topShare = (topCount * 100.0) / count;
            outWindows.add(new PopularityWindowStat(
                    "Window " + (w + 1),
                    start + 1,
                    end,
                    windowCounts.size(),
                    topId,
                    topShare
            ));
        }

        if (distributions.size() <= 1) {
            return 0.0;
        }

        double maxShift = 0.0;
        for (int w = 1; w < distributions.size(); w++) {
            double shift = totalVariationDistance(distributions.get(w - 1), distributions.get(w));
            if (shift > maxShift) {
                maxShift = shift;
            }
        }
        return maxShift;
    }

    private double totalVariationDistance(Map<String, Double> p, Map<String, Double> q) {
        Set<String> allKeys = new HashSet<String>(p.keySet());
        allKeys.addAll(q.keySet());

        double l1 = 0.0;
        for (String key : allKeys) {
            double pv = p.containsKey(key) ? p.get(key) : 0.0;
            double qv = q.containsKey(key) ? q.get(key) : 0.0;
            l1 += Math.abs(pv - qv);
        }
        return 0.5 * l1;
    }

    private Integer extractTrailingNumber(String productId) {
        if (productId == null || productId.isEmpty()) {
            return null;
        }
        int end = productId.length();
        int start = end;
        while (start > 0 && Character.isDigit(productId.charAt(start - 1))) {
            start--;
        }
        if (start == end) {
            return null;
        }
        try {
            return Integer.parseInt(productId.substring(start, end));
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private static final class ClassificationOutcome {
        final WorkloadCategory category;
        final String reason;

        ClassificationOutcome(WorkloadCategory category, String reason) {
            this.category = category;
            this.reason = reason;
        }
    }

    private ClassificationOutcome classifyWorkload(
            int totalRequests,
            int uniqueProducts,
            double repeatedRequestPercent,
            double oneTimeAccessPercent,
            double averageReuseDistance,
            double shortTermRepeatPercent,
            double sequentialTransitionPercent,
            double top10PercentConcentration,
            double giniCoefficient,
            double popularityShiftScore) {

        if (sequentialTransitionPercent >= 45.0) {
            return new ClassificationOutcome(
                    WorkloadCategory.SEQUENTIAL_BROWSING,
                    String.format(Locale.US,
                            "%.1f%% of consecutive requests advance sequentially across adjacent product IDs (top 10%% share: %.1f%%).",
                            sequentialTransitionPercent, top10PercentConcentration)
            );
        }

        if (popularityShiftScore >= 0.45 && repeatedRequestPercent >= 25.0 && giniCoefficient >= 0.25) {
            return new ClassificationOutcome(
                    WorkloadCategory.CHANGING_POPULARITY,
                    String.format(Locale.US,
                            "Popularity shift score is %.2f across time windows, showing hot products change significantly over time (repeat rate: %.1f%%).",
                            popularityShiftScore, repeatedRequestPercent)
            );
        }

        if (((top10PercentConcentration >= 48.0 && giniCoefficient >= 0.58) || giniCoefficient >= 0.65)
                && repeatedRequestPercent >= 35.0) {
            return new ClassificationOutcome(
                    WorkloadCategory.SKEWED_ZIPFIAN,
                    String.format(Locale.US,
                            "High popularity skew: top 10%% of products account for %.1f%% of all requests (Gini: %.2f, repeat rate: %.1f%%).",
                            top10PercentConcentration, giniCoefficient, repeatedRequestPercent)
            );
        }

        if (shortTermRepeatPercent >= 45.0
                || (repeatedRequestPercent >= 30.0 && averageReuseDistance > 0 && averageReuseDistance <= Math.max(8.0, uniqueProducts * 0.20))) {
            return new ClassificationOutcome(
                    WorkloadCategory.RECENCY_HEAVY,
                    String.format(Locale.US,
                            "Strong short-term temporal locality: %.1f%% of repeat requests occur within a short recency window (avg reuse distance: %.1f requests).",
                            shortTermRepeatPercent, averageReuseDistance)
            );
        }

        if (repeatedRequestPercent >= 50.0 && (giniCoefficient >= 0.24 || top10PercentConcentration >= 24.0)) {
            return new ClassificationOutcome(
                    WorkloadCategory.FREQUENCY_HEAVY,
                    String.format(Locale.US,
                            "High repeat traffic (%.1f%% repeated requests) with moderate popularity differences (top 10%% share: %.1f%%, Gini: %.2f).",
                            repeatedRequestPercent, top10PercentConcentration, giniCoefficient)
            );
        }

        return new ClassificationOutcome(
                WorkloadCategory.UNIFORM_RANDOM,
                String.format(Locale.US,
                        "Requests are broadly spread across %d unique products with low skew (Gini: %.2f, top 10%% share: %.1f%%, one-time requests: %.1f%%).",
                        uniqueProducts, giniCoefficient, top10PercentConcentration, oneTimeAccessPercent)
        );
    }
}
