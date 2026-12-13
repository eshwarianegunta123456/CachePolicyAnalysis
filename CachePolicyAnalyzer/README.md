# CachePolicyAnalyzer

A modular Java + Spring Boot + MySQL project that compares **FIFO**, **LRU**, and **LFU** cache replacement algorithms against simulated e-commerce product access patterns to identify which policy yields the best hit rate and eviction behavior for each traffic profile.

## Project Objective

E-commerce platforms serve product catalog, pricing, and inventory pages under very different traffic patterns—such as flash sales on a handful of viral SKUs, shifting trends, general catalog browsing, and paginated category scans. `CachePolicyAnalyzer` benchmarks **FIFO**, **LRU**, and **LFU** on identical generated workloads, recommends the winning policy, and stores benchmark history in MySQL for inspection via REST APIs and a web dashboard.

## Folder Structure

```text
CachePolicyAnalyzer/
├── .gitignore
├── .vscode/
│   ├── launch.json
│   └── settings.json
├── pom.xml
├── README.md
├── frontend/
│   ├── app.js
│   ├── index.html
│   └── styles.css
└── src/
    ├── main/
    │   ├── java/
    │   │   └── com/
    │   │       └── cachepolicyanalyzer/
    │   │           ├── CachePolicyAnalyzerApplication.java
    │   │           ├── Main.java
    │   │           ├── benchmark/
    │   │           │   └── BenchmarkEngine.java
    │   │           ├── cache/
    │   │           │   ├── AbstractCachePolicy.java
    │   │           │   ├── CachePolicy.java
    │   │           │   ├── FIFOCache.java
    │   │           │   ├── LFUCache.java
    │   │           │   └── LRUCache.java
    │   │           ├── controller/
    │   │           │   └── BenchmarkController.java
    │   │           ├── dto/
    │   │           │   ├── BenchmarkRunRequest.java
    │   │           │   └── BenchmarkRunResponse.java
    │   │           ├── model/
    │   │           │   ├── AccessPatternType.java
    │   │           │   ├── BenchmarkHistoryRecord.java
    │   │           │   └── BenchmarkResult.java
    │   │           ├── repository/
    │   │           │   └── BenchmarkHistoryRepository.java
    │   │           ├── service/
    │   │           │   └── BenchmarkService.java
    │   │           └── workload/
    │   │               └── WorkloadGenerator.java
    │   └── resources/
    │       └── application.properties
    └── test/
        └── java/
            └── com/
                └── cachepolicyanalyzer/
                    └── cache/
                        ├── FIFOCacheTest.java
                        ├── LFUCacheTest.java
                        └── LRUCacheTest.java
```

### Purpose of Each Folder and File

- `.vscode/settings.json`, `.vscode/launch.json`: Configures VS Code Java source/test paths and launch profiles for both the Spring Boot web app and CLI benchmark.
- `pom.xml`: Maven build configuration with Spring Boot Web, Spring Data JPA, and MySQL Connector/J (`spring-boot-starter-parent` 3.4.3).
- `src/main/java/com/cachepolicyanalyzer/cache/`:
  - `CachePolicy.java` & `AbstractCachePolicy.java`: Common cache interface (`get`, `put`, `clear`, `size`) and shared counter/validation logic.
  - `FIFOCache.java`: First-In, First-Out eviction using `HashMap` + `Queue`.
  - `LRUCache.java`: Least Recently Used eviction backed by access-ordered `LinkedHashMap`.
  - `LFUCache.java`: O(1) Least Frequently Used eviction using frequency buckets and LRU tie-breaking.
- `src/main/java/com/cachepolicyanalyzer/workload/`:
  - `WorkloadGenerator.java`: Generates reproducible SKU request sequences for `FLASH_SALE`, `TRENDING_SHIFT`, `GENERAL_BROWSING`, and `SEQUENTIAL_CATALOG`.
- `src/main/java/com/cachepolicyanalyzer/benchmark/`:
  - `BenchmarkEngine.java`: Executes policies on workloads, computes hits/misses/evictions/duration, and identifies the best policy.
- `src/main/java/com/cachepolicyanalyzer/model/`:
  - `AccessPatternType.java`: Supported e-commerce traffic patterns.
  - `BenchmarkResult.java`: Computed metrics for a single policy run.
  - `BenchmarkHistoryRecord.java`: JPA entity mapped to the MySQL `benchmark_history` table.
- `src/main/java/com/cachepolicyanalyzer/repository/`:
  - `BenchmarkHistoryRepository.java`: Spring Data JPA repository for saving and querying benchmark history.
- `src/main/java/com/cachepolicyanalyzer/service/`:
  - `BenchmarkService.java`: Runs benchmarks across FIFO, LRU, and LFU and saves results to MySQL.
- `src/main/java/com/cachepolicyanalyzer/controller/`:
  - `BenchmarkController.java`: Exposes `POST /api/benchmarks/run`, `GET /api/benchmarks/history`, and `GET /api/benchmarks/patterns`.
- `src/main/java/com/cachepolicyanalyzer/dto/`:
  - `BenchmarkRunRequest.java` & `BenchmarkRunResponse.java`: JSON request/response payloads for the REST API.
- `src/main/java/com/cachepolicyanalyzer/CachePolicyAnalyzerApplication.java`: Spring Boot web server entry point.
- `src/main/java/com/cachepolicyanalyzer/Main.java`: Standalone CLI benchmark runner.
- `src/main/resources/application.properties`: Configures `server.port=8080`, serves `frontend/`, and connects to MySQL (`DB_URL`, `DB_USER`, `DB_PASSWORD`).
- `frontend/`:
  - `index.html`, `styles.css`, `app.js`: Frontend dashboard for configuring benchmarks, viewing live FIFO/LRU/LFU results, and browsing MySQL history.
- `src/test/java/com/cachepolicyanalyzer/cache/`:
  - `FIFOCacheTest.java`, `LRUCacheTest.java`, `LFUCacheTest.java`: Standalone unit/scenario tests for each algorithm.

## Prerequisites & Setup

1. **Java JDK 17+ & Maven:** Ensure `JAVA_HOME` points to your JDK and both `%JAVA_HOME%\bin` and Maven `bin` are on your Windows `PATH` (in VS Code, install **Extension Pack for Java**).
2. **MySQL 8.0:** Ensure the MySQL service (`MySQL80`) is running locally on port `3306`. The `cache_policy_analyzer` schema is auto-created on startup via `createDatabaseIfNotExist=true`.

## Running the Project in VS Code

### Option 1: Spring Boot Web App + Frontend + MySQL
1. Open `CachePolicyAnalyzer` in VS Code (**File > Open Folder...**).
2. Copy `.env.example` to `.env` and fill in your local MySQL username/password (`.env` is gitignored), **or** set environment variables in PowerShell before launching:
   ```powershell
   $env:DB_USER = "your_mysql_username"
   $env:DB_PASSWORD = "your_mysql_password"
   mvn spring-boot:run
   ```
   *(Or select **Run Spring Boot App (CachePolicyAnalyzer)** in VS Code's Run & Debug panel with `.env` or `DB_PASSWORD` configured.)*
3. Open `http://localhost:8080` in your browser to run benchmarks and view saved MySQL history.

### Option 2: Run Algorithm Tests or CLI Benchmark
Run any of these main classes directly in VS Code (`Run` button above `main`) or via Maven/Java:
- `com.cachepolicyanalyzer.cache.FIFOCacheTest`
- `com.cachepolicyanalyzer.cache.LRUCacheTest`
- `com.cachepolicyanalyzer.cache.LFUCacheTest`
- `com.cachepolicyanalyzer.Main`
