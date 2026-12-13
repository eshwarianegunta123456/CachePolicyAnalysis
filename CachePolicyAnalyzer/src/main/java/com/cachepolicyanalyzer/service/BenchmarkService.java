package com.cachepolicyanalyzer.service;

import com.cachepolicyanalyzer.analysis.WorkloadAnalysis;
import com.cachepolicyanalyzer.analysis.WorkloadAnalyzer;
import com.cachepolicyanalyzer.benchmark.BenchmarkEngine;
import com.cachepolicyanalyzer.dto.BenchmarkRunRequest;
import com.cachepolicyanalyzer.dto.BenchmarkRunResponse;
import com.cachepolicyanalyzer.dto.TraceBenchmarkRequest;
import com.cachepolicyanalyzer.model.AccessPatternType;
import com.cachepolicyanalyzer.model.BenchmarkHistoryRecord;
import com.cachepolicyanalyzer.model.BenchmarkResult;
import com.cachepolicyanalyzer.model.UploadedTraceMetadata;
import com.cachepolicyanalyzer.recommendation.PolicyRecommendation;
import com.cachepolicyanalyzer.recommendation.RecommendationEngine;
import com.cachepolicyanalyzer.repository.BenchmarkHistoryRepository;
import com.cachepolicyanalyzer.workload.WorkloadGenerator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

/**
 * Coordinates workload analysis, benchmark execution across cache policies, and MySQL history persistence.
 */
@Service
public class BenchmarkService {

    private static final int PREVIEW_LIMIT = 20;

    private final BenchmarkHistoryRepository historyRepository;
    private final CsvTraceService csvTraceService;
    private final BenchmarkEngine benchmarkEngine;
    private final WorkloadAnalyzer workloadAnalyzer;
    private final RecommendationEngine recommendationEngine;

    public BenchmarkService(
            BenchmarkHistoryRepository historyRepository,
            CsvTraceService csvTraceService) {
        this.historyRepository = historyRepository;
        this.csvTraceService = csvTraceService;
        this.benchmarkEngine = new BenchmarkEngine();
        this.workloadAnalyzer = new WorkloadAnalyzer();
        this.recommendationEngine = new RecommendationEngine();
    }

    @Transactional
    public BenchmarkRunResponse runAndSave(BenchmarkRunRequest request) {
        validateGeneratedRequest(request);

        long seed = (request.getSeed() != null) ? request.getSeed() : WorkloadGenerator.DEFAULT_SEED;
        WorkloadGenerator workloadGenerator = new WorkloadGenerator(seed);

        // Generate one ordered sequence and reuse it identically across FIFO, LRU, and LFU.
        List<String> workload = Collections.unmodifiableList(workloadGenerator.generate(
                request.getPattern(),
                request.getCatalogSize(),
                request.getRequestCount()
        ));

        return executeAndPersist(
                "GENERATED",
                request.getPattern(),
                request.getCapacity(),
                request.getCatalogSize(),
                seed,
                null,
                null,
                workload
        );
    }

    @Transactional
    public BenchmarkRunResponse runTraceAndSave(TraceBenchmarkRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Trace benchmark request must not be null");
        }
        if (request.getCapacity() <= 0) {
            throw new IllegalArgumentException("Cache capacity must be greater than 0");
        }

        List<String> traceSequence = csvTraceService.getTraceSequence(request.getTraceId());
        UploadedTraceMetadata metadata = csvTraceService.getTraceMetadata(request.getTraceId());

        return executeAndPersist(
                "CSV_TRACE",
                AccessPatternType.CSV_TRACE,
                request.getCapacity(),
                metadata.getDistinctProductCount(),
                null,
                metadata.getTraceId(),
                metadata.getFilename(),
                traceSequence
        );
    }

    @Transactional(readOnly = true)
    public List<BenchmarkHistoryRecord> getRecentHistory() {
        return historyRepository.findTop60ByOrderByCreatedAtDescIdDesc();
    }

    private BenchmarkRunResponse executeAndPersist(
            String sourceType,
            AccessPatternType pattern,
            int capacity,
            int catalogSize,
            Long seed,
            String traceId,
            String traceFilename,
            List<String> sequence) {
        // Analyze request trace characteristics independently before running cache policies.
        WorkloadAnalysis analysis = workloadAnalyzer.analyze(sequence);

        List<BenchmarkResult> results = benchmarkEngine.compareDefaultPolicies(
                capacity,
                pattern,
                sequence
        );
        PolicyRecommendation recommendation = recommendationEngine.recommend(analysis, results);

        String runId = UUID.randomUUID().toString();
        Instant createdAt = Instant.now();

        List<BenchmarkHistoryRecord> records = new ArrayList<BenchmarkHistoryRecord>(results.size());
        for (BenchmarkResult result : results) {
            records.add(new BenchmarkHistoryRecord(
                    runId,
                    pattern,
                    capacity,
                    catalogSize,
                    sequence.size(),
                    seed,
                    traceId,
                    traceFilename,
                    analysis.getClassification().name(),
                    analysis.getRepeatedRequestPercent(),
                    analysis.getOneTimeAccessPercent(),
                    analysis.getTop10PercentConcentration(),
                    analysis.getGiniCoefficient(),
                    analysis.getAverageReuseDistance(),
                    analysis.getPopularityShiftScore(),
                    result.getPolicyName(),
                    result.getHits(),
                    result.getMisses(),
                    result.getHitRatePercent(),
                    result.getEvictions(),
                    result.getExecutionTimeMillis(),
                    recommendation.getRecommendedPolicy(),
                    createdAt
            ));
        }
        historyRepository.saveAll(records);

        int previewCount = Math.min(PREVIEW_LIMIT, sequence.size());
        List<String> sequencePreview = new ArrayList<String>(sequence.subList(0, previewCount));

        return new BenchmarkRunResponse(
                runId,
                sourceType,
                pattern,
                capacity,
                catalogSize,
                sequence.size(),
                seed,
                traceId,
                traceFilename,
                recommendation.getRecommendedPolicy(),
                analysis,
                recommendation,
                results,
                sequencePreview,
                createdAt
        );
    }

    private void validateGeneratedRequest(BenchmarkRunRequest request) {
        if (request == null || request.getPattern() == null) {
            throw new IllegalArgumentException("Access pattern must be specified");
        }
        if (request.getPattern() == AccessPatternType.CSV_TRACE) {
            throw new IllegalArgumentException("Use /api/benchmarks/run-trace for uploaded CSV traces");
        }
        if (request.getCapacity() <= 0) {
            throw new IllegalArgumentException("Cache capacity must be greater than 0");
        }
        if (request.getCatalogSize() <= 0) {
            throw new IllegalArgumentException("Catalog size must be greater than 0");
        }
        if (request.getRequestCount() <= 0) {
            throw new IllegalArgumentException("Request count must be greater than 0");
        }
    }
}
