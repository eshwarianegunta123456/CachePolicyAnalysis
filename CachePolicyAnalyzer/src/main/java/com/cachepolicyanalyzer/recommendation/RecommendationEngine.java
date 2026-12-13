package com.cachepolicyanalyzer.recommendation;

import com.cachepolicyanalyzer.analysis.WorkloadAnalysis;
import com.cachepolicyanalyzer.analysis.WorkloadCategory;
import com.cachepolicyanalyzer.model.BenchmarkResult;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * Generates an explainable cache policy recommendation from measured benchmark metrics
 * and independent statistical workload analysis. Never relies on workload dropdown names
 * or hardcoded winners.
 */
public class RecommendationEngine {

    // Approximate per-entry structural memory overhead in a 64-bit JVM (HashMap/LinkedHashMap/LFU buckets)
    private static final long BYTES_PER_ENTRY_FIFO = 80L;
    private static final long BYTES_PER_ENTRY_LRU = 88L;
    private static final long BYTES_PER_ENTRY_LFU = 144L;
    private static final long BYTES_PER_ENTRY_DEFAULT = 96L;

    public PolicyRecommendation recommend(WorkloadAnalysis analysis, List<BenchmarkResult> results) {
        if (analysis == null) {
            throw new IllegalArgumentException("WorkloadAnalysis must not be null");
        }
        if (results == null || results.isEmpty()) {
            throw new IllegalArgumentException("Benchmark results must not be empty");
        }

        // 1. Find the highest measured hit count across all benchmarked policies.
        long maxHits = Long.MIN_VALUE;
        for (BenchmarkResult result : results) {
            if (result.getHits() > maxHits) {
                maxHits = result.getHits();
            }
        }

        List<BenchmarkResult> topHitPolicies = new ArrayList<BenchmarkResult>();
        for (BenchmarkResult result : results) {
            if (result.getHits() == maxHits) {
                topHitPolicies.add(result);
            }
        }

        // 2. Among policies tied for highest hit rate, find minimum evictions.
        long minEvictionsAmongTop = Long.MAX_VALUE;
        for (BenchmarkResult candidate : topHitPolicies) {
            if (candidate.getEvictions() < minEvictionsAmongTop) {
                minEvictionsAmongTop = candidate.getEvictions();
            }
        }

        List<BenchmarkResult> finalWinners = new ArrayList<BenchmarkResult>();
        for (BenchmarkResult candidate : topHitPolicies) {
            if (candidate.getEvictions() == minEvictionsAmongTop) {
                finalWinners.add(candidate);
            }
        }

        boolean isTie = finalWinners.size() > 1;
        List<String> tiedNames = new ArrayList<String>(finalWinners.size());
        for (BenchmarkResult winner : finalWinners) {
            tiedNames.add(winner.getPolicyName());
        }

        BenchmarkResult referenceWinner = pickFastestForReference(finalWinners);
        String recommendedLabel = isTie
                ? String.join(" & ", tiedNames)
                : referenceWinner.getPolicyName();

        List<PolicyComparisonDelta> comparisons = buildComparisonDeltas(results, referenceWinner);
        String headline = buildHeadline(isTie, tiedNames, referenceWinner, topHitPolicies.size() > 1 && !isTie);
        List<String> comparisonSummaries = buildComparisonSummaries(comparisons, isTie, tiedNames);
        List<String> workloadInfluences = buildWorkloadInfluences(analysis, referenceWinner.getCacheCapacity());
        List<String> advantages = buildAdvantages(tiedNames, analysis);
        List<String> disadvantages = buildDisadvantages(tiedNames, analysis);
        List<String> tradeOffs = buildTradeOffs(comparisons, referenceWinner, analysis);
        String latencyAndMemoryNote = buildLatencyAndMemoryNote(comparisons, referenceWinner);
        String measuredVsPredictedNote = buildMeasuredVsPredictedNote(analysis, tiedNames, isTie, referenceWinner);

        return new PolicyRecommendation(
                recommendedLabel,
                isTie,
                Collections.unmodifiableList(tiedNames),
                referenceWinner.getHitRatePercent(),
                referenceWinner.getMissRatePercent(),
                referenceWinner.getEvictions(),
                referenceWinner.getExecutionTimeMillis(),
                headline,
                Collections.unmodifiableList(comparisonSummaries),
                Collections.unmodifiableList(workloadInfluences),
                Collections.unmodifiableList(advantages),
                Collections.unmodifiableList(disadvantages),
                Collections.unmodifiableList(tradeOffs),
                latencyAndMemoryNote,
                measuredVsPredictedNote,
                Collections.unmodifiableList(comparisons)
        );
    }

    private BenchmarkResult pickFastestForReference(List<BenchmarkResult> candidates) {
        BenchmarkResult best = candidates.get(0);
        for (int i = 1; i < candidates.size(); i++) {
            if (candidates.get(i).getExecutionTimeNanos() < best.getExecutionTimeNanos()) {
                best = candidates.get(i);
            }
        }
        return best;
    }

    private List<PolicyComparisonDelta> buildComparisonDeltas(
            List<BenchmarkResult> results,
            BenchmarkResult best) {
        List<PolicyComparisonDelta> deltas = new ArrayList<PolicyComparisonDelta>(results.size());
        for (BenchmarkResult result : results) {
            double simNanosPerReq = result.getTotalRequests() > 0
                    ? (result.getExecutionTimeNanos() * 1.0) / result.getTotalRequests()
                    : 0.0;
            deltas.add(new PolicyComparisonDelta(
                    result.getPolicyName(),
                    result.getCacheCapacity(),
                    result.getHits(),
                    result.getMisses(),
                    result.getHitRatePercent(),
                    result.getMissRatePercent(),
                    result.getEvictions(),
                    result.getExecutionTimeMillis(),
                    simNanosPerReq,
                    result.getHitRatePercent() - best.getHitRatePercent(),
                    result.getHits() - best.getHits(),
                    result.getEvictions() - best.getEvictions(),
                    describeMemoryOverhead(result.getPolicyName()),
                    estimateMemoryBytes(result.getPolicyName(), result.getCacheCapacity())
            ));
        }
        return deltas;
    }

    private String buildHeadline(
            boolean isTie,
            List<String> tiedNames,
            BenchmarkResult best,
            boolean brokeHitTieByEvictions) {
        if (isTie) {
            return String.format(Locale.US,
                    "Tie detected: %s achieved the exact same measured hit rate (%.2f%%, %d hits, %d evictions).",
                    String.join(" and ", tiedNames),
                    best.getHitRatePercent(),
                    best.getHits(),
                    best.getEvictions());
        }
        if (brokeHitTieByEvictions) {
            return String.format(Locale.US,
                    "%s is recommended: it tied for the highest hit rate (%.2f%%) and had the fewest evictions (%d).",
                    best.getPolicyName(), best.getHitRatePercent(), best.getEvictions());
        }
        return String.format(Locale.US,
                "%s is recommended based on measured benchmark results, achieving the highest hit rate at %.2f%% (%d hits, %d misses).",
                best.getPolicyName(),
                best.getHitRatePercent(),
                best.getHits(),
                best.getMisses());
    }

    private List<String> buildComparisonSummaries(
            List<PolicyComparisonDelta> deltas,
            boolean isTie,
            List<String> tiedNames) {
        List<String> summaries = new ArrayList<String>(deltas.size());
        for (PolicyComparisonDelta delta : deltas) {
            boolean isWinner = tiedNames.contains(delta.getPolicyName());
            if (isWinner) {
                summaries.add(String.format(Locale.US,
                        "%s (%s): %.2f%% hit rate (%d hits, %d misses, %d evictions, %.3f ms simulation CPU time).",
                        delta.getPolicyName(),
                        isTie ? "Tied Best" : "Best Measured",
                        delta.getHitRatePercent(),
                        delta.getHits(),
                        delta.getMisses(),
                        delta.getEvictions(),
                        delta.getSimulationTimeMillis()));
            } else {
                summaries.add(String.format(Locale.US,
                        "%s: %.2f%% hit rate (%.2f percentage points behind, %d fewer hits, %+d evictions, %.3f ms simulation CPU time).",
                        delta.getPolicyName(),
                        delta.getHitRatePercent(),
                        Math.abs(delta.getHitRateDiffVsBestPercent()),
                        Math.abs(delta.getHitCountDiffVsBest()),
                        delta.getEvictionDiffVsBest(),
                        delta.getSimulationTimeMillis()));
            }
        }
        return summaries;
    }

    private List<String> buildWorkloadInfluences(WorkloadAnalysis analysis, int capacity) {
        List<String> points = new ArrayList<String>();
        points.add(String.format(Locale.US,
                "Measured traffic profile: classified as %s (%s).",
                analysis.getClassificationDisplayName(),
                analysis.getClassificationReason()));

        points.add(String.format(Locale.US,
                "Working set vs. cache size: %d unique products competed for %d cache slots (%.1f%% of requests were repeats, %.1f%% were one-time accesses).",
                analysis.getUniqueProducts(),
                capacity,
                analysis.getRepeatedRequestPercent(),
                analysis.getOneTimeAccessPercent()));

        points.add(String.format(Locale.US,
                "Popularity concentration & recency: top 10%% of products drove %.1f%% of requests (Gini %.2f), average reuse distance was %.1f requests, and time-window popularity shift was %.2f.",
                analysis.getTop10PercentConcentration(),
                analysis.getGiniCoefficient(),
                analysis.getAverageReuseDistance(),
                analysis.getPopularityShiftScore()));

        return points;
    }

    private List<String> buildAdvantages(List<String> winners, WorkloadAnalysis analysis) {
        List<String> advantages = new ArrayList<String>();
        for (String policy : winners) {
            if ("LFU".equals(policy)) {
                advantages.add(String.format(Locale.US,
                        "LFU keeps high-frequency products pinned in cache even when occasional cold items appear (top 10%% of products drove %.1f%% of requests).",
                        analysis.getTop10PercentConcentration()));
                advantages.add("LFU avoids evicting evergreen best-sellers due to one-off long-tail product views.");
            } else if ("LRU".equals(policy)) {
                advantages.add(String.format(Locale.US,
                        "LRU adapts quickly when popular items shift over time (popularity shift score: %.2f) or when items repeat closely in time (avg reuse distance: %.1f).",
                        analysis.getPopularityShiftScore(),
                        analysis.getAverageReuseDistance()));
                advantages.add("LRU refreshes active products on every cache hit without letting stale historical counts block new trends.");
            } else if ("FIFO".equals(policy)) {
                advantages.add("FIFO is simple with minimal bookkeeping overhead (a queue + hash map) and does not update ordering on cache hits.");
                advantages.add("For scan-like or uniform traffic where recency and frequency provide little signal, FIFO matches more complex policies with lower overhead.");
            }
        }
        return advantages;
    }

    private List<String> buildDisadvantages(List<String> winners, WorkloadAnalysis analysis) {
        List<String> disadvantages = new ArrayList<String>();
        for (String policy : winners) {
            if ("LFU".equals(policy)) {
                disadvantages.add("LFU suffers from frequency inertia: items that were popular earlier can stay stuck in cache after customer demand shifts.");
                disadvantages.add("LFU uses extra memory and CPU per operation to maintain frequency buckets.");
            } else if ("LRU".equals(policy)) {
                disadvantages.add("LRU can suffer cache pollution during sequential catalog scans or heavy one-time browsing bursts, pushing out steady popular items.");
                disadvantages.add("LRU updates pointer order on every read (hit), adding slight write/synchronization cost in concurrent systems.");
            } else if ("FIFO".equals(policy)) {
                disadvantages.add("FIFO ignores how often or how recently an item was read, so even a heavily requested hot product gets evicted once its insertion turn expires.");
                disadvantages.add("FIFO usually underperforms LRU and LFU on skewed flash sales or recency-heavy shopping sessions.");
            }
        }
        if (analysis.getUniqueProducts() <= 0) {
            disadvantages.add("No single cache policy is universally best across all e-commerce traffic patterns.");
        } else {
            disadvantages.add("No single policy is universally best—changing catalog size, cache capacity, or traffic patterns can shift which algorithm wins.");
        }
        return disadvantages;
    }

    private List<String> buildTradeOffs(
            List<PolicyComparisonDelta> deltas,
            BenchmarkResult best,
            WorkloadAnalysis analysis) {
        List<String> tradeOffs = new ArrayList<String>();

        PolicyComparisonDelta fastestSim = deltas.get(0);
        PolicyComparisonDelta lowestMem = deltas.get(0);
        for (PolicyComparisonDelta delta : deltas) {
            if (delta.getSimulationTimeMillis() < fastestSim.getSimulationTimeMillis()) {
                fastestSim = delta;
            }
            if (delta.getEstimatedMemoryBytes() < lowestMem.getEstimatedMemoryBytes()) {
                lowestMem = delta;
            }
        }

        if (!fastestSim.getPolicyName().equals(best.getPolicyName())) {
            tradeOffs.add(String.format(Locale.US,
                    "Hit Rate vs. Simulation CPU Speed: %s ran slightly faster in memory (%.3f ms vs. %.3f ms for %s), but %s prevented %d more cache misses—which matters far more in real e-commerce apps where misses hit a database.",
                    fastestSim.getPolicyName(),
                    fastestSim.getSimulationTimeMillis(),
                    best.getExecutionTimeMillis(),
                    best.getPolicyName(),
                    best.getPolicyName(),
                    fastestSim.getMisses() - best.getMisses()));
        }

        if (!lowestMem.getPolicyName().equals(best.getPolicyName())) {
            tradeOffs.add(String.format(Locale.US,
                    "Hit Rate vs. Memory Overhead: %s uses less structural metadata (~%d B vs. ~%d B estimated for %s at capacity %d), trading lower memory overhead for lower hit rate.",
                    lowestMem.getPolicyName(),
                    lowestMem.getEstimatedMemoryBytes(),
                    estimateMemoryBytes(best.getPolicyName(), best.getCacheCapacity()),
                    best.getPolicyName(),
                    best.getCacheCapacity()));
        }

        if (best.getCacheCapacity() >= analysis.getUniqueProducts()) {
            tradeOffs.add(String.format(Locale.US,
                    "Capacity Saturation: Cache capacity (%d) is >= unique products (%d), so zero capacity evictions occur once warmed up and all policies converge toward identical hit rates.",
                    best.getCacheCapacity(),
                    analysis.getUniqueProducts()));
        }

        if (tradeOffs.isEmpty()) {
            tradeOffs.add(String.format(Locale.US,
                    "%s achieved the highest hit rate (%.2f%%) without sacrificing simulation speed or memory footprint relative to the alternatives.",
                    best.getPolicyName(),
                    best.getHitRatePercent()));
        }

        return tradeOffs;
    }

    private String buildLatencyAndMemoryNote(List<PolicyComparisonDelta> deltas, BenchmarkResult best) {
        return String.format(Locale.US,
                "Important distinction: the millisecond timings shown above (for example, %.3f ms for %s) measure in-memory Java data-structure CPU time during simulation—NOT real website HTTP/database latency. "
                        + "In production e-commerce, higher hit rate (%d hits vs. %d misses for %s) reduces slow database/API calls and improves real response latency. "
                        + "Estimated cache metadata memory scales linearly as O(capacity) across all three algorithms, with LFU carrying higher per-entry bucket overhead than FIFO and LRU.",
                best.getExecutionTimeMillis(),
                best.getPolicyName(),
                best.getHits(),
                best.getMisses(),
                best.getPolicyName());
    }

    private String buildMeasuredVsPredictedNote(
            WorkloadAnalysis analysis,
            List<String> winners,
            boolean isTie,
            BenchmarkResult best) {
        WorkloadCategory category = analysis.getClassification();
        String predictedHint;
        if (category == WorkloadCategory.SKEWED_ZIPFIAN || category == WorkloadCategory.FREQUENCY_HEAVY) {
            predictedHint = "Workload analysis alone typically favors LFU for stationary high-frequency skew.";
        } else if (category == WorkloadCategory.CHANGING_POPULARITY || category == WorkloadCategory.RECENCY_HEAVY) {
            predictedHint = "Workload analysis alone typically favors LRU when popularity shifts or recent items repeat closely.";
        } else {
            predictedHint = "Workload analysis alone predicts small differences between policies on sequential or uniform traffic.";
        }

        String measuredOutcome = isTie
                ? String.format(Locale.US, "Measured benchmark outcome: %s tied at %.2f%% hit rate.",
                        String.join(" and ", winners), best.getHitRatePercent())
                : String.format(Locale.US, "Measured benchmark outcome: %s won with %.2f%% hit rate.",
                        best.getPolicyName(), best.getHitRatePercent());

        return predictedHint + " " + measuredOutcome
                + " Always treat statistical workload expectations as hypotheses and rely on the measured replay results for your exact cache capacity.";
    }

    private String describeMemoryOverhead(String policyName) {
        if ("FIFO".equals(policyName)) {
            return "Low (HashMap + Queue)";
        }
        if ("LRU".equals(policyName)) {
            return "Low-Medium (LinkedHashMap)";
        }
        if ("LFU".equals(policyName)) {
            return "Higher (Map + Frequency Buckets)";
        }
        return "Standard O(capacity)";
    }

    private long estimateMemoryBytes(String policyName, int capacity) {
        long perEntry;
        if ("FIFO".equals(policyName)) {
            perEntry = BYTES_PER_ENTRY_FIFO;
        } else if ("LRU".equals(policyName)) {
            perEntry = BYTES_PER_ENTRY_LRU;
        } else if ("LFU".equals(policyName)) {
            perEntry = BYTES_PER_ENTRY_LFU;
        } else {
            perEntry = BYTES_PER_ENTRY_DEFAULT;
        }
        return capacity * perEntry;
    }
}
