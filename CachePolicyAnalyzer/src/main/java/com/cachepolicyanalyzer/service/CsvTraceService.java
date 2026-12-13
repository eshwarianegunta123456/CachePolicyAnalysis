package com.cachepolicyanalyzer.service;

import com.cachepolicyanalyzer.analysis.WorkloadAnalysis;
import com.cachepolicyanalyzer.analysis.WorkloadAnalyzer;
import com.cachepolicyanalyzer.dto.CsvTraceUploadResponse;
import com.cachepolicyanalyzer.model.UploadedTraceMetadata;
import com.cachepolicyanalyzer.repository.UploadedTraceRepository;
import com.cachepolicyanalyzer.trace.CsvTraceParser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Handles validation, statistical workload analysis, metadata persistence,
 * and bounded sequence caching for uploaded CSV traces.
 */
@Service
public class CsvTraceService {

    private static final int PREVIEW_LIMIT = 20;
    private static final int MAX_CACHED_TRACES = 25;

    private final UploadedTraceRepository traceRepository;
    private final CsvTraceParser parser;
    private final WorkloadAnalyzer workloadAnalyzer;
    private final Map<String, List<String>> traceSequences;

    public CsvTraceService(UploadedTraceRepository traceRepository) {
        this.traceRepository = traceRepository;
        this.parser = new CsvTraceParser();
        this.workloadAnalyzer = new WorkloadAnalyzer();
        this.traceSequences = Collections.synchronizedMap(
                new LinkedHashMap<String, List<String>>(16, 0.75f, true) {
                    @Override
                    protected boolean removeEldestEntry(Map.Entry<String, List<String>> eldest) {
                        return size() > MAX_CACHED_TRACES;
                    }
                }
        );
    }

    @Transactional
    public CsvTraceUploadResponse uploadAndValidate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Please select a non-empty CSV file.");
        }
        if (file.getSize() > CsvTraceParser.MAX_FILE_SIZE_BYTES) {
            throw new IllegalArgumentException("CSV file exceeds the maximum allowed size of 2 MB.");
        }

        String sanitizedFilename = sanitizeFilename(file.getOriginalFilename());
        if (!sanitizedFilename.toLowerCase(Locale.ROOT).endsWith(".csv")) {
            throw new IllegalArgumentException("Only .csv files are supported.");
        }

        CsvTraceParser.ParsedTrace parsed;
        try (InputStream inputStream = file.getInputStream()) {
            parsed = parser.parse(inputStream, file.getSize());
        } catch (IOException ex) {
            throw new IllegalArgumentException("Unable to read uploaded CSV file: " + ex.getMessage());
        }

        WorkloadAnalysis analysis = workloadAnalyzer.analyze(parsed.getProductSequence());

        String traceId = UUID.randomUUID().toString();
        Instant uploadedAt = Instant.now();

        UploadedTraceMetadata metadata = new UploadedTraceMetadata(
                traceId,
                sanitizedFilename,
                file.getSize(),
                parsed.getTotalRequests(),
                parsed.getDistinctProductCount(),
                parsed.getFirstTimestamp(),
                parsed.getLastTimestamp(),
                uploadedAt
        );
        traceRepository.save(metadata);

        traceSequences.put(traceId, parsed.getProductSequence());

        int previewCount = Math.min(PREVIEW_LIMIT, parsed.getTotalRequests());
        List<String> preview = new ArrayList<String>(parsed.getProductSequence().subList(0, previewCount));

        return new CsvTraceUploadResponse(
                traceId,
                sanitizedFilename,
                file.getSize(),
                parsed.getTotalRequests(),
                parsed.getDistinctProductCount(),
                parsed.getFirstTimestamp(),
                parsed.getLastTimestamp(),
                preview,
                analysis,
                uploadedAt
        );
    }

    public List<String> getTraceSequence(String traceId) {
        if (traceId == null || traceId.trim().isEmpty()) {
            throw new IllegalArgumentException("Trace ID must be specified.");
        }
        List<String> sequence = traceSequences.get(traceId);
        if (sequence == null) {
            throw new IllegalArgumentException(
                    "Uploaded CSV trace was not found or expired. Please re-upload the CSV file.");
        }
        return sequence;
    }

    @Transactional(readOnly = true)
    public UploadedTraceMetadata getTraceMetadata(String traceId) {
        return traceRepository.findByTraceId(traceId)
                .orElseThrow(() -> new IllegalArgumentException("Uploaded trace metadata not found for ID: " + traceId));
    }

    @Transactional(readOnly = true)
    public List<UploadedTraceMetadata> getRecentTraces() {
        return traceRepository.findTop15ByOrderByUploadedAtDescIdDesc();
    }

    private String sanitizeFilename(String originalFilename) {
        if (originalFilename == null || originalFilename.trim().isEmpty()) {
            return "trace.csv";
        }
        String baseName = Paths.get(originalFilename).getFileName().toString().trim();
        String cleaned = baseName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (cleaned.length() > 255) {
            cleaned = cleaned.substring(cleaned.length() - 255);
        }
        return cleaned.isEmpty() ? "trace.csv" : cleaned;
    }
}
