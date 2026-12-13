package com.cachepolicyanalyzer.repository;

import com.cachepolicyanalyzer.model.BenchmarkHistoryRecord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/**
 * Spring Data JPA repository for persisting and querying benchmark history in MySQL.
 */
public interface BenchmarkHistoryRepository extends JpaRepository<BenchmarkHistoryRecord, Long> {

    List<BenchmarkHistoryRecord> findTop60ByOrderByCreatedAtDescIdDesc();
}
