package com.cachepolicyanalyzer.repository;

import com.cachepolicyanalyzer.model.UploadedTraceMetadata;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

/**
 * Spring Data JPA repository for uploaded CSV trace metadata.
 */
public interface UploadedTraceRepository extends JpaRepository<UploadedTraceMetadata, Long> {

    Optional<UploadedTraceMetadata> findByTraceId(String traceId);

    List<UploadedTraceMetadata> findTop15ByOrderByUploadedAtDescIdDesc();
}
