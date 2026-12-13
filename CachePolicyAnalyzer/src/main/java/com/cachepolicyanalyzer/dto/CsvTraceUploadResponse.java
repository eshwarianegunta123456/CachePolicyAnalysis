package com.cachepolicyanalyzer.dto;

import com.cachepolicyanalyzer.analysis.WorkloadAnalysis;

import java.time.Instant;
import java.util.List;

/**
 * Response returned after uploading, validating, and analyzing a CSV cache request trace.
 */
public class CsvTraceUploadResponse {

    private final String traceId;
    private final String filename;
    private final long fileSizeBytes;
    private final int totalRequests;
    private final int distinctProductCount;
    private final String firstTimestamp;
    private final String lastTimestamp;
    private final List<String> preview;
    private final WorkloadAnalysis workloadAnalysis;
    private final Instant uploadedAt;

    public CsvTraceUploadResponse(
            String traceId,
            String filename,
            long fileSizeBytes,
            int totalRequests,
            int distinctProductCount,
            String firstTimestamp,
            String lastTimestamp,
            List<String> preview,
            WorkloadAnalysis workloadAnalysis,
            Instant uploadedAt) {
        this.traceId = traceId;
        this.filename = filename;
        this.fileSizeBytes = fileSizeBytes;
        this.totalRequests = totalRequests;
        this.distinctProductCount = distinctProductCount;
        this.firstTimestamp = firstTimestamp;
        this.lastTimestamp = lastTimestamp;
        this.preview = preview;
        this.workloadAnalysis = workloadAnalysis;
        this.uploadedAt = uploadedAt;
    }

    public String getTraceId() {
        return traceId;
    }

    public String getFilename() {
        return filename;
    }

    public long getFileSizeBytes() {
        return fileSizeBytes;
    }

    public int getTotalRequests() {
        return totalRequests;
    }

    public int getDistinctProductCount() {
        return distinctProductCount;
    }

    public String getFirstTimestamp() {
        return firstTimestamp;
    }

    public String getLastTimestamp() {
        return lastTimestamp;
    }

    public List<String> getPreview() {
        return preview;
    }

    public WorkloadAnalysis getWorkloadAnalysis() {
        return workloadAnalysis;
    }

    public Instant getUploadedAt() {
        return uploadedAt;
    }
}
