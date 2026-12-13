package com.cachepolicyanalyzer.service;

import com.cachepolicyanalyzer.analysis.WorkloadAnalysis;
import com.cachepolicyanalyzer.analysis.WorkloadAnalyzer;
import com.cachepolicyanalyzer.benchmark.BenchmarkEngine;
import com.cachepolicyanalyzer.dto.CapacityAnalysisRequest;
import com.cachepolicyanalyzer.dto.CapacityAnalysisResponse;
import com.cachepolicyanalyzer.dto.CapacityPointResult;
import com.cachepolicyanalyzer.model.AccessPatternType;
import com.cachepolicyanalyzer.model.BenchmarkResult;
import com.cachepolicyanalyzer.model.CapacityExperimentRecord;
import com.cachepolicyanalyzer.model.UploadedTraceMetadata;
import com.cachepolicyanalyzer.recommendation.PolicyRecommendation;
import com.cachepolicyanalyzer.recommendation.RecommendationEngine;
import com.cachepolicyanalyzer.repository.CapacityExperimentRepository;
import com.cachepolicyanalyzer.workload.WorkloadGenerator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;

/**
 * Executes multi-capacity cache experiments over one shared immutable request sequence,
 * ensuring isolated cache instances per capacity and persisting all results to MySQL.
 */
@Service
public class CapacityAnalysisService {

    public static final int MAX_CAPACITIES_PER_RUN = 20;

    private final CapacityExperimentRepository experimentRepository;
    private final CsvTraceService csvTraceService;
    private final BenchmarkEngine benchmarkEngine;
    private final WorkloadAnalyzer workloadAnalyzer;
    private final RecommendationEngine recommendationEngine;

    public CapacityAnalysisService(
            CapacityExperimentRepository experimentRepository,
            CsvTraceService csvTraceService) {
        this.experimentRepository = experimentRepository;
        this.csvTraceService = csvTraceService;
        this.benchmarkEngine = new BenchmarkEngine();
        this.workloadAnalyzer = new WorkloadAnalyzer();
        this.recommendationEngine = new RecommendationEngine();
    }

    @Transactional
    public CapacityAnalysisResponse runCapacitySweep(CapacityAnalysisRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Capacity analysis request must not be null");
        }

        List<Integer> sortedCapacities = validateAndNormalizeCapacities(request.getCapacities());
        boolean isCsvTrace = "CSV_TRACE".equalsIgnoreCase(request.getSourceType());

        final String sourceType;
        final AccessPatternType pattern;
        final int catalogSize;
        final Long seed;
        final String traceId;
        final String traceFilename;
        final List<String> sharedSequence;

        if (isCsvTrace) {
            List<String> traceSequence = csvTraceService.getTraceSequence(request.getTraceId());
            UploadedTraceMetadata metadata = csvTraceService.getTraceMetadata(request.getTraceId());
            sourceType = "CSV_TRACE";
            pattern = AccessPatternType.CSV_TRACE;
            catalogSize = metadata.getDistinctProductCount();
            seed = null;
            traceId = metadata.getTraceId();
            traceFilename = metadata.getFilename();
            sharedSequence = Collections.unmodifiableList(traceSequence);
        } else {
            validateGeneratedParams(request);
            long resolvedSeed = (request.getSeed() != null) ? request.getSeed() : WorkloadGenerator.DEFAULT_SEED;
            WorkloadGenerator generator = new WorkloadGenerator(resolvedSeed);

            sourceType = "GENERATED";
            pattern = request.getPattern();
            catalogSize = request.getCatalogSize();
            seed = resolvedSeed;
            traceId = null;
            traceFilename = null;
            // Generate once and reuse identically across every capacity and policy.
            sharedSequence = Collections.unmodifiableList(generator.generate(
                    request.getPattern(),
                    request.getCatalogSize(),
                    request.getRequestCount()
            ));
        }

        WorkloadAnalysis analysis = workloadAnalyzer.analyze(sharedSequence);

        String experimentId = UUID.randomUUID().toString();
        Instant createdAt = Instant.now();

        List<CapacityPointResult> capacityPoints = new ArrayList<CapacityPointResult>(sortedCapacities.size());
        List<CapacityExperimentRecord> recordsToSave = new ArrayList<CapacityExperimentRecord>(
                sortedCapacities.size() * 3
        );

        for (int capacity : sortedCapacities) {
            // Fresh independent FIFOCache, LRUCache, and LFUCache instances created per capacity.
            List<BenchmarkResult> results = benchmarkEngine.compareDefaultPolicies(
                    capacity,
                    pattern,
                    sharedSequence
            );
            PolicyRecommendation rec = recommendationEngine.recommend(analysis, results);

            capacityPoints.add(new CapacityPointResult(
                    capacity,
                    rec.getRecommendedPolicy(),
                    rec.isTie(),
                    rec.getTiedPolicies(),
                    results
            ));

            for (BenchmarkResult result : results) {
                recordsToSave.add(new CapacityExperimentRecord(
                        experimentId,
                        sourceType,
                        pattern,
                        catalogSize,
                        sharedSequence.size(),
                        seed,
                        traceId,
                        traceFilename,
                        capacity,
                        result.getPolicyName(),
                        result.getHits(),
                        result.getMisses(),
                        result.getHitRatePercent(),
                        result.getEvictions(),
                        result.getExecutionTimeMillis(),
                        rec.getRecommendedPolicy(),
                        createdAt
                ));
            }
        }

        experimentRepository.saveAll(recordsToSave);

        List<String> insights = buildCapacityInsights(capacityPoints, analysis);

        return new CapacityAnalysisResponse(
                experimentId,
                sourceType,
                pattern,
                catalogSize,
                sharedSequence.size(),
                seed,
                traceId,
                traceFilename,
                Collections.unmodifiableList(sortedCapacities),
                analysis,
                Collections.unmodifiableList(capacityPoints),
                Collections.unmodifiableList(insights),
                createdAt
        );
    }

    @Transactional(readOnly = true)
    public List<CapacityExperimentRecord> getRecentExperiments() {
        return experimentRepository.findTop60ByOrderByCreatedAtDescIdDesc();
    }

    public List<Integer> validateAndNormalizeCapacities(List<Integer> rawCapacities) {
        if (rawCapacities == null || rawCapacities.isEmpty()) {
            throw new IllegalArgumentException("Please provide at least one cache capacity (for example: 10, 20, 50, 100).");
        }

        TreeSet<Integer> uniqueSorted = new TreeSet<Integer>();
        for (Integer value : rawCapacities) {
            if (value == null || value <= 0) {
                throw new IllegalArgumentException("All cache capacities must be positive integers greater than 0, got: " + value);
            }
            uniqueSorted.add(value);
        }

        if (uniqueSorted.size() > MAX_CAPACITIES_PER_RUN) {
            throw new IllegalArgumentException("Please test at most " + MAX_CAPACITIES_PER_RUN + " capacities per analysis.");
        }
        return new ArrayList<Integer>(uniqueSorted);
    }

    private void validateGeneratedParams(CapacityAnalysisRequest request) {
        if (request.getPattern() == null) {
            throw new IllegalArgumentException("Access pattern must be specified.");
        }
        if (request.getPattern() == AccessPatternType.CSV_TRACE) {
            throw new IllegalArgumentException("Specify sourceType='CSV_TRACE' and a valid traceId for CSV traces.");
        }
        if (request.getCatalogSize() <= 0) {
            throw new IllegalArgumentException("Catalog size must be greater than 0.");
        }
        if (request.getRequestCount() <= 0) {
            throw new IllegalArgumentException("Request count must be greater than 0.");
        }
    }

    private List<String> buildCapacityInsights(
            List<CapacityPointResult> points,
            WorkloadAnalysis analysis) {
        List<String> insights = new ArrayList<String>();
        if (points.isEmpty()) {
            return insights;
        }

        CapacityPointResult first = points.get(0);
        CapacityPointResult last = points.get(points.size() - 1);

        double firstBestRate = maxHitRate(first.getResults());
        double lastBestRate = maxHitRate(last.getResults());
        double minFirstEvictions = minEvictions(first.getResults());
        double minLastEvictions = minEvictions(last.getResults());

        if (points.size() > 1) {
            insights.add(String.format(Locale.US,
                    "Memory scaling effect: increasing cache capacity from %d to %d raised the best measured hit rate from %.2f%% to %.2f%% (%+.2f percentage points) and reduced minimum evictions from %.0f to %.0f.",
                    first.getCapacity(),
                    last.getCapacity(),
                    firstBestRate,
                    lastBestRate,
                    lastBestRate - firstBestRate,
                    minFirstEvictions,
                    minLastEvictions));
        } else {
            insights.add(String.format(Locale.US,
                    "At capacity %d, %s achieved the best measured hit rate at %.2f%%.",
                    first.getCapacity(), first.getRecommendedPolicy(), firstBestRate));
        }

        // Check whether the recommended policy changed across capacities (crossover point)
        Set<String> winnersAcrossSweep = new LinkedHashSet<String>();
        for (CapacityPointResult pt : points) {
            winnersAcrossSweep.add(pt.getRecommendedPolicy());
        }
        if (winnersAcrossSweep.size() > 1) {
            insights.add("Policy crossover observed: the winning policy changed across tested capacities ("
                    + String.join(" → ", winnersAcrossSweep)
                    + "), showing why capacity size directly influences which replacement policy works best.");
        } else {
            insights.add(String.format(Locale.US,
                    "Consistent winner: %s led (or tied for best) across all %d tested capacities for this %s trace.",
                    first.getRecommendedPolicy(),
                    points.size(),
                    analysis.getClassificationDisplayName().toLowerCase(Locale.US)));
        }

        // Saturation check when any tested capacity reaches or exceeds unique catalog products
        CapacityPointResult saturationPoint = null;
        for (CapacityPointResult pt : points) {
            if (pt.getCapacity() >= analysis.getUniqueProducts()) {
                saturationPoint = pt;
                break;
            }
        }
        if (saturationPoint != null) {
            insights.add(String.format(Locale.US,
                    "Cache saturation reached at capacity %d (>= %d unique products in trace): all products fit without capacity evictions after initial misses, so FIFO, LRU, and LFU converge to the same hit rate.",
                    saturationPoint.getCapacity(),
                    analysis.getUniqueProducts()));
        } else {
            insights.add(String.format(Locale.US,
                    "All tested capacities (%d–%d) remain smaller than the %d unique products accessed, so replacement decisions remain active throughout the run.",
                    first.getCapacity(),
                    last.getCapacity(),
                    analysis.getUniqueProducts()));
        }

        return insights;
    }

    private double maxHitRate(List<BenchmarkResult> results) {
        double max = 0.0;
        for (BenchmarkResult r : results) {
            if (r.getHitRatePercent() > max) {
                max = r.getHitRatePercent();
            }
        }
        return max;
    }

    private long minEvictions(List<BenchmarkResult> results) {
        long min = Long.MAX_VALUE;
        for (BenchmarkResult r : results) {
            if (r.getEvictions() < min) {
                min = r.getEvictions();
            }
        }
        return min == Long.MAX_VALUE ? 0L : min;
    }
}
