package com.cachepolicyanalyzer.trace;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Parses and validates uploaded CSV cache request traces of format: timestamp,product_id.
 * Preserves repeated product IDs and orders requests chronologically.
 */
public class CsvTraceParser {

    public static final long MAX_FILE_SIZE_BYTES = 2L * 1024L * 1024L; // 2 MB
    public static final int MAX_REQUEST_COUNT = 100_000;
    public static final int MAX_PRODUCT_ID_LENGTH = 64;

    public static final class ParsedTrace {
        private final List<String> productSequence;
        private final int distinctProductCount;
        private final String firstTimestamp;
        private final String lastTimestamp;

        public ParsedTrace(
                List<String> productSequence,
                int distinctProductCount,
                String firstTimestamp,
                String lastTimestamp) {
            this.productSequence = productSequence;
            this.distinctProductCount = distinctProductCount;
            this.firstTimestamp = firstTimestamp;
            this.lastTimestamp = lastTimestamp;
        }

        public List<String> getProductSequence() {
            return productSequence;
        }

        public int getTotalRequests() {
            return productSequence.size();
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
    }

    private static final class TraceRow {
        final Instant instant;
        final String rawTimestamp;
        final String productId;

        TraceRow(Instant instant, String rawTimestamp, String productId) {
            this.instant = instant;
            this.rawTimestamp = rawTimestamp;
            this.productId = productId;
        }
    }

    public ParsedTrace parse(InputStream inputStream, long fileSizeBytes) throws IOException {
        if (inputStream == null) {
            throw new IllegalArgumentException("CSV file stream is missing.");
        }
        if (fileSizeBytes <= 0) {
            throw new IllegalArgumentException("CSV file is empty.");
        }
        if (fileSizeBytes > MAX_FILE_SIZE_BYTES) {
            throw new IllegalArgumentException("CSV file exceeds the maximum allowed size of 2 MB.");
        }

        List<TraceRow> rows = new ArrayList<TraceRow>();
        Set<String> distinctProducts = new HashSet<String>();

        BufferedReader reader = new BufferedReader(new InputStreamReader(inputStream, StandardCharsets.UTF_8));
        String headerLine = reader.readLine();
        if (headerLine == null) {
            throw new IllegalArgumentException("CSV file is empty.");
        }

        headerLine = stripBom(headerLine).trim();
        if (headerLine.isEmpty()) {
            throw new IllegalArgumentException("CSV header row is empty. Expected: timestamp,product_id");
        }
        validateHeader(headerLine);

        String line;
        int lineNumber = 1;
        while ((line = reader.readLine()) != null) {
            lineNumber++;
            String trimmed = line.trim();
            if (trimmed.isEmpty()) {
                continue;
            }

            if (rows.size() >= MAX_REQUEST_COUNT) {
                throw new IllegalArgumentException(
                        "CSV exceeds maximum allowed request count of " + MAX_REQUEST_COUNT + " rows.");
            }

            String[] columns = line.split(",", -1);
            if (columns.length != 2) {
                throw new IllegalArgumentException(
                        "Row " + lineNumber + ": expected 2 columns (timestamp,product_id), found " + columns.length + ".");
            }

            String rawTimestamp = columns[0].trim();
            String productId = columns[1].trim();

            if (rawTimestamp.isEmpty()) {
                throw new IllegalArgumentException("Row " + lineNumber + ": timestamp is missing.");
            }
            if (productId.isEmpty()) {
                throw new IllegalArgumentException("Row " + lineNumber + ": product_id is missing.");
            }
            validateProductId(productId, lineNumber);

            Instant parsedInstant = parseTimestamp(rawTimestamp, lineNumber);
            rows.add(new TraceRow(parsedInstant, rawTimestamp, productId));
            distinctProducts.add(productId);
        }

        if (rows.isEmpty()) {
            throw new IllegalArgumentException("CSV file contains no product request rows.");
        }

        // Stable sort ensures chronological order while preserving original file order on timestamp ties.
        Collections.sort(rows, new Comparator<TraceRow>() {
            @Override
            public int compare(TraceRow a, TraceRow b) {
                return a.instant.compareTo(b.instant);
            }
        });

        List<String> sequence = new ArrayList<String>(rows.size());
        for (TraceRow row : rows) {
            sequence.add(row.productId);
        }

        return new ParsedTrace(
                Collections.unmodifiableList(sequence),
                distinctProducts.size(),
                rows.get(0).rawTimestamp,
                rows.get(rows.size() - 1).rawTimestamp
        );
    }

    private void validateHeader(String headerLine) {
        String[] headerCols = headerLine.split(",", -1);
        if (headerCols.length != 2
                || !"timestamp".equalsIgnoreCase(headerCols[0].trim())
                || !"product_id".equalsIgnoreCase(headerCols[1].trim())) {
            throw new IllegalArgumentException(
                    "Invalid CSV header '" + headerLine + "'. Expected: timestamp,product_id");
        }
    }

    private void validateProductId(String productId, int lineNumber) {
        if (productId.length() > MAX_PRODUCT_ID_LENGTH) {
            throw new IllegalArgumentException(
                    "Row " + lineNumber + ": product_id exceeds maximum length of " + MAX_PRODUCT_ID_LENGTH + " characters.");
        }
        for (int i = 0; i < productId.length(); i++) {
            char ch = productId.charAt(i);
            if (Character.isISOControl(ch) || Character.isWhitespace(ch)) {
                throw new IllegalArgumentException(
                        "Row " + lineNumber + ": product_id '" + productId + "' contains invalid whitespace or control characters.");
            }
        }
    }

    private Instant parseTimestamp(String value, int lineNumber) {
        try {
            return Instant.parse(value);
        } catch (DateTimeParseException ignored) {
            // Try OffsetDateTime or LocalDateTime next
        }
        try {
            return OffsetDateTime.parse(value).toInstant();
        } catch (DateTimeParseException ignored) {
            // Try LocalDateTime (with 'T' or single space separator)
        }
        try {
            String normalized = value.indexOf(' ') > 0 ? value.replace(' ', 'T') : value;
            return LocalDateTime.parse(normalized).toInstant(ZoneOffset.UTC);
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException(
                    "Row " + lineNumber + ": invalid timestamp '" + value
                            + "'. Expected ISO-8601 format such as 2026-12-01T10:00:01.");
        }
    }

    private String stripBom(String text) {
        if (text != null && !text.isEmpty() && text.charAt(0) == '\uFEFF') {
            return text.substring(1);
        }
        return text;
    }
}
