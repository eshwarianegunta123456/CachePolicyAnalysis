package com.cachepolicyanalyzer.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * JPA entity storing metadata for uploaded CSV product request traces separately from generated workloads.
 */
@Entity
@Table(name = "uploaded_traces")
public class UploadedTraceMetadata {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 36)
    private String traceId;

    @Column(nullable = false, length = 255)
    private String filename;

    @Column(nullable = false)
    private long fileSizeBytes;

    @Column(nullable = false)
    private int totalRequests;

    @Column(nullable = false)
    private int distinctProductCount;

    @Column(nullable = false, length = 64)
    private String firstTimestamp;

    @Column(nullable = false, length = 64)
    private String lastTimestamp;

    @Column(nullable = false)
    private Instant uploadedAt;

    protected UploadedTraceMetadata() {
        // Required by JPA
    }

    public UploadedTraceMetadata(
            String traceId,
            String filename,
            long fileSizeBytes,
            int totalRequests,
            int distinctProductCount,
            String firstTimestamp,
            String lastTimestamp,
            Instant uploadedAt) {
        this.traceId = traceId;
        this.filename = filename;
        this.fileSizeBytes = fileSizeBytes;
        this.totalRequests = totalRequests;
        this.distinctProductCount = distinctProductCount;
        this.firstTimestamp = firstTimestamp;
        this.lastTimestamp = lastTimestamp;
        this.uploadedAt = uploadedAt;
    }

    public Long getId() {
        return id;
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

    public Instant getUploadedAt() {
        return uploadedAt;
    }
}
