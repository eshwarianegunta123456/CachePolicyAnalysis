package com.cachepolicyanalyzer.controller;

import com.cachepolicyanalyzer.dto.CapacityAnalysisRequest;
import com.cachepolicyanalyzer.dto.CapacityAnalysisResponse;
import com.cachepolicyanalyzer.model.CapacityExperimentRecord;
import com.cachepolicyanalyzer.service.CapacityAnalysisService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * REST endpoints for running multi-capacity cache analysis and viewing saved sweep experiments.
 */
@RestController
@RequestMapping("/api/capacity-analysis")
@CrossOrigin(origins = "*")
public class CapacityAnalysisController {

    private final CapacityAnalysisService capacityAnalysisService;

    public CapacityAnalysisController(CapacityAnalysisService capacityAnalysisService) {
        this.capacityAnalysisService = capacityAnalysisService;
    }

    @PostMapping("/run")
    public CapacityAnalysisResponse runCapacityAnalysis(@RequestBody CapacityAnalysisRequest request) {
        return capacityAnalysisService.runCapacitySweep(request);
    }

    @GetMapping("/history")
    public List<CapacityExperimentRecord> getCapacityHistory() {
        return capacityAnalysisService.getRecentExperiments();
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleValidationError(IllegalArgumentException ex) {
        Map<String, String> body = new LinkedHashMap<String, String>();
        body.put("error", ex.getMessage());
        return ResponseEntity.badRequest().body(body);
    }
}
