package com.cachepolicyanalyzer.controller;

import com.cachepolicyanalyzer.dto.BenchmarkRunRequest;
import com.cachepolicyanalyzer.dto.BenchmarkRunResponse;
import com.cachepolicyanalyzer.dto.TraceBenchmarkRequest;
import com.cachepolicyanalyzer.model.AccessPatternType;
import com.cachepolicyanalyzer.model.BenchmarkHistoryRecord;
import com.cachepolicyanalyzer.service.BenchmarkService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * REST endpoints for running FIFO/LRU/LFU benchmarks and retrieving MySQL benchmark history.
 */
@RestController
@RequestMapping("/api/benchmarks")
@CrossOrigin(origins = "*")
public class BenchmarkController {

    private final BenchmarkService benchmarkService;

    public BenchmarkController(BenchmarkService benchmarkService) {
        this.benchmarkService = benchmarkService;
    }

    @PostMapping("/run")
    public BenchmarkRunResponse runBenchmark(@RequestBody BenchmarkRunRequest request) {
        return benchmarkService.runAndSave(request);
    }

    @PostMapping("/run-trace")
    public BenchmarkRunResponse runTraceBenchmark(@RequestBody TraceBenchmarkRequest request) {
        return benchmarkService.runTraceAndSave(request);
    }

    @GetMapping("/history")
    public List<BenchmarkHistoryRecord> getHistory() {
        return benchmarkService.getRecentHistory();
    }

    @GetMapping("/patterns")
    public List<Map<String, String>> getPatterns() {
        List<Map<String, String>> patterns = new ArrayList<Map<String, String>>();
        for (AccessPatternType type : AccessPatternType.selectableValues()) {
            Map<String, String> item = new LinkedHashMap<String, String>();
            item.put("name", type.name());
            item.put("displayName", type.getDisplayName());
            item.put("description", type.getDescription());
            patterns.add(item);
        }
        return patterns;
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleValidationError(IllegalArgumentException ex) {
        Map<String, String> body = new LinkedHashMap<String, String>();
        body.put("error", ex.getMessage());
        return ResponseEntity.badRequest().body(body);
    }
}
