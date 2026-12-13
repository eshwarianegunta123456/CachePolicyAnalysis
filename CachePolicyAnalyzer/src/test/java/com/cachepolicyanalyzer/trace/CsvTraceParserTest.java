package com.cachepolicyanalyzer.trace;

import com.cachepolicyanalyzer.benchmark.BenchmarkEngine;
import com.cachepolicyanalyzer.model.AccessPatternType;
import com.cachepolicyanalyzer.model.BenchmarkResult;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;

/**
 * Verifies CSV trace parsing, chronological sorting, duplicate preservation,
 * validation error handling, and cache benchmark execution on parsed sequences.
 */
public class CsvTraceParserTest {

    public static void main(String[] args) throws IOException {
        CsvTraceParser parser = new CsvTraceParser();

        testValidCsvPreservesDuplicatesAndBenchmarks(parser);
        testOutOfOrderTimestampsAreSortedChronologically(parser);
        testBomAndBlankLinesHandled(parser);
        testInvalidCsvInputs(parser);

        System.out.println("ALL CsvTraceParserTest CHECKS PASSED!");
    }

    private static void testValidCsvPreservesDuplicatesAndBenchmarks(CsvTraceParser parser) throws IOException {
        String csv = ""
                + "timestamp,product_id\n"
                + "2026-12-01T10:00:01,P101\n"
                + "2026-12-01T10:00:02,P102\n"
                + "2026-12-01T10:00:03,P101\n"
                + "2026-12-01T10:00:04,P103\n";

        CsvTraceParser.ParsedTrace parsed = parseString(parser, csv);
        assertEquals(Arrays.asList("P101", "P102", "P101", "P103"), parsed.getProductSequence(),
                "Sequence should preserve repeated P101 in chronological order");
        assertEquals(4, parsed.getTotalRequests(), "Total requests mismatch");
        assertEquals(3, parsed.getDistinctProductCount(), "Distinct products mismatch");
        assertEquals("2026-12-01T10:00:01", parsed.getFirstTimestamp(), "First timestamp mismatch");
        assertEquals("2026-12-01T10:00:04", parsed.getLastTimestamp(), "Last timestamp mismatch");

        BenchmarkEngine engine = new BenchmarkEngine();
        List<BenchmarkResult> results = engine.compareDefaultPolicies(
                2, AccessPatternType.CSV_TRACE, parsed.getProductSequence());
        for (BenchmarkResult result : results) {
            assertEquals(1L, result.getHits(), "Expected 1 hit for " + result.getPolicyName());
            assertEquals(3L, result.getMisses(), "Expected 3 misses for " + result.getPolicyName());
            assertEquals(1L, result.getEvictions(), "Expected 1 eviction for " + result.getPolicyName());
        }
    }

    private static void testOutOfOrderTimestampsAreSortedChronologically(CsvTraceParser parser) throws IOException {
        String csv = ""
                + "timestamp,product_id\n"
                + "2026-12-01T10:00:03,P103\n"
                + "2026-12-01T10:00:01,P101\n"
                + "2026-12-01T10:00:02,P102\n"
                + "2026-12-01T10:00:02,P104\n";

        CsvTraceParser.ParsedTrace parsed = parseString(parser, csv);
        assertEquals(Arrays.asList("P101", "P102", "P104", "P103"), parsed.getProductSequence(),
                "Rows should be ordered chronologically while preserving tie order");
    }

    private static void testBomAndBlankLinesHandled(CsvTraceParser parser) throws IOException {
        String csv = "\uFEFFtimestamp,product_id\n\n2026-12-01T10:00:01,P101\n\n2026-12-01T10:00:01,P101\n";
        CsvTraceParser.ParsedTrace parsed = parseString(parser, csv);
        assertEquals(Arrays.asList("P101", "P101"), parsed.getProductSequence(),
                "Duplicate timestamp+product rows must be preserved");
    }

    private static void testInvalidCsvInputs(CsvTraceParser parser) {
        assertInvalid(parser, "", 0, "empty file");
        assertInvalid(parser, "timestamp,product_id\n", 21, "header only");
        assertInvalid(parser, "time,sku\n2026-12-01T10:00:01,P101\n", 40, "bad header");
        assertInvalid(parser, "timestamp,product_id\n2026-12-01T10:00:01\n", 41, "missing column");
        assertInvalid(parser, "timestamp,product_id\n,P101\n", 27, "missing timestamp");
        assertInvalid(parser, "timestamp,product_id\n2026-12-01T10:00:01,\n", 41, "missing product_id");
        assertInvalid(parser, "timestamp,product_id\nnot-a-timestamp,P101\n", 42, "invalid timestamp");

        // Exceeding 2 MB limit
        byte[] sampleBytes = "timestamp,product_id\n2026-12-01T10:00:01,P101\n".getBytes(StandardCharsets.UTF_8);
        boolean oversizedRejected = false;
        try {
            parser.parse(new ByteArrayInputStream(sampleBytes), CsvTraceParser.MAX_FILE_SIZE_BYTES + 1);
        } catch (IllegalArgumentException ex) {
            oversizedRejected = true;
        } catch (IOException ex) {
            throw new AssertionError("Unexpected IOException: " + ex.getMessage());
        }
        assertTrue(oversizedRejected, "Files larger than 2 MB must be rejected");
    }

    private static CsvTraceParser.ParsedTrace parseString(CsvTraceParser parser, String csv) throws IOException {
        byte[] bytes = csv.getBytes(StandardCharsets.UTF_8);
        return parser.parse(new ByteArrayInputStream(bytes), bytes.length);
    }

    private static void assertInvalid(CsvTraceParser parser, String csv, long sizeOverride, String label) {
        boolean rejected = false;
        try {
            byte[] bytes = csv.getBytes(StandardCharsets.UTF_8);
            parser.parse(new ByteArrayInputStream(bytes), sizeOverride);
        } catch (IllegalArgumentException ex) {
            rejected = true;
        } catch (IOException ex) {
            throw new AssertionError("Unexpected IOException for " + label + ": " + ex.getMessage());
        }
        assertTrue(rejected, "Expected IllegalArgumentException for " + label);
    }

    private static void assertEquals(Object expected, Object actual, String message) {
        if (expected == null ? actual != null : !expected.equals(actual)) {
            throw new AssertionError(message + " | Expected: " + expected + ", Actual: " + actual);
        }
    }

    private static void assertTrue(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }
}
