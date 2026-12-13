package com.cachepolicyanalyzer;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Spring Boot application entry point serving REST APIs, MySQL history, and the frontend UI.
 */
@SpringBootApplication
public class CachePolicyAnalyzerApplication {

    public static void main(String[] args) {
        SpringApplication.run(CachePolicyAnalyzerApplication.class, args);
    }
}
