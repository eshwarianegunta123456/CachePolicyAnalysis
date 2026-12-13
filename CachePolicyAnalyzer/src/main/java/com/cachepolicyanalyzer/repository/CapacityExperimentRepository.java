package com.cachepolicyanalyzer.repository;

import com.cachepolicyanalyzer.model.CapacityExperimentRecord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/**
 * Spring Data JPA repository for persisting and retrieving capacity sweep experiments in MySQL.
 */
public interface CapacityExperimentRepository extends JpaRepository<CapacityExperimentRecord, Long> {

    List<CapacityExperimentRecord> findTop60ByOrderByCreatedAtDescIdDesc();
}
