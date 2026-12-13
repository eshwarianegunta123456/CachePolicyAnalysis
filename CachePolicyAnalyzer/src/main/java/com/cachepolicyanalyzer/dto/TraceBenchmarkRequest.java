package com.cachepolicyanalyzer.dto;

/**
 * Request payload for benchmarking FIFO, LRU, and LFU on a validated uploaded CSV trace.
 */
public class TraceBenchmarkRequest {

    private String traceId;
    private int capacity;

    public String getTraceId() {
        return traceId;
    }

    public void setTraceId(String traceId) {
        this.traceId = traceId;
    }

    public int getCapacity() {
        return capacity;
    }

    public void setCapacity(int capacity) {
        this.capacity = capacity;
    }
}
