package com.cachepolicyanalyzer.controller;

import com.cachepolicyanalyzer.dto.CsvTraceUploadResponse;
import com.cachepolicyanalyzer.model.UploadedTraceMetadata;
import com.cachepolicyanalyzer.service.CsvTraceService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * REST endpoints for uploading, validating, and inspecting CSV cache request traces.
 */
@RestController
@RequestMapping("/api/traces")
@CrossOrigin(origins = "*")
public class TraceController {

    private static final String SAMPLE_CSV = ""
            + "timestamp,product_id\n"
            + "2026-12-01T10:00:01,P101\n"
            + "2026-12-01T10:00:02,P102\n"
            + "2026-12-01T10:00:03,P101\n"
            + "2026-12-01T10:00:04,P103\n"
            + "2026-12-01T10:00:05,P101\n"
            + "2026-12-01T10:00:06,P104\n"
            + "2026-12-01T10:00:07,P102\n"
            + "2026-12-01T10:00:08,P105\n"
            + "2026-12-01T10:00:09,P101\n"
            + "2026-12-01T10:00:10,P103\n"
            + "2026-12-01T10:00:11,P106\n"
            + "2026-12-01T10:00:12,P101\n";

    private final CsvTraceService csvTraceService;

    public TraceController(CsvTraceService csvTraceService) {
        this.csvTraceService = csvTraceService;
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public CsvTraceUploadResponse uploadCsvTrace(@RequestParam("file") MultipartFile file) {
        return csvTraceService.uploadAndValidate(file);
    }

    @GetMapping("/recent")
    public List<UploadedTraceMetadata> getRecentTraces() {
        return csvTraceService.getRecentTraces();
    }

    @GetMapping(value = "/sample", produces = "text/csv")
    public ResponseEntity<byte[]> downloadSampleCsv() {
        byte[] content = SAMPLE_CSV.getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"sample-trace.csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(content);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleValidationError(IllegalArgumentException ex) {
        Map<String, String> body = new LinkedHashMap<String, String>();
        body.put("error", ex.getMessage());
        return ResponseEntity.badRequest().body(body);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<Map<String, String>> handleOversizedUpload(MaxUploadSizeExceededException ex) {
        Map<String, String> body = new LinkedHashMap<String, String>();
        body.put("error", "Uploaded CSV file exceeds the maximum allowed size of 2 MB.");
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).body(body);
    }
}
