# CachePolicyAnalyzer — Core Algorithms Explained

A step-by-step guide to the cache replacement policies, synthetic e-commerce workload models, statistical workload analyzer, simulation engine, and explainable recommendation logic.

## Overall Pipeline

1. **Input Trace** — Generate 1 of 7 synthetic e-commerce shopping patterns or upload a real CSV request trace.
2. **Workload Analysis** — Inspect the ordered request sequence in two $O(N)$ linear passes to measure frequency skew, recency, sequentiality, and popularity shifts.
3. **Policy Simulation** — Replay the exact same ordered request sequence through fresh, independent `FIFO`, `LRU`, and `LFU` cache instances.
4. **Capacity Sweep** — Test up to 20 user-specified capacities with isolated caches at every step.
5. **Explainable Recommendation** — Rank measured hits and evictions, detect ties, and explain why the winning policy fits the traffic.

---

## 1. Cache Replacement Algorithms (`com.cachepolicyanalyzer.cache`)

Every policy implements `CachePolicy<K, V>` (`get`, `put`, `clear`, `size`) and enforces a fixed maximum capacity $C$.

### 1.1 FIFO — First-In, First-Out (`FIFOCache.java`)
- **Core Rule:** Evicts whichever product SKU was inserted earliest, regardless of how frequently or recently it was accessed.
- **Data Structures:** `HashMap<K, V>` for $O(1)$ lookup paired with `Queue<K>` (`LinkedList`) for strict insertion order.
- **Operations:**
  - `get(key)`: Looks up `key` in `cacheMap`. On hit, increments `hits` and returns the value (**does not change** queue order). On miss, increments `misses` and returns `null`.
  - `put(key, value)`: If `key` already exists, updates the value without adding a duplicate queue entry. If full (`cacheMap.size() >= capacity`), removes the front entry via `insertionQueue.poll()`, deletes it from `cacheMap` (`evictions++`), and adds the new key to the back via `offer(key)`.
- **Trade-off:** Simple with low memory overhead (~80 bytes per entry estimate), but can evict a top-selling product simply because it arrived early.

### 1.2 LRU — Least Recently Used (`LRUCache.java`)
- **Core Rule:** Evicts the product that has gone the longest time without being read or updated.
- **Data Structure:** Java `LinkedHashMap<K, V>(capacity, 0.75f, true)`. Setting `accessOrder = true` keeps an internal doubly-linked list ordered from least recently accessed (head) to most recently accessed (tail).
- **Operations:**
  - `get(key)` and `put(key, value)`: Every access automatically promotes `key` to the tail in $O(1)$ time.
  - **Eviction:** Overriding `removeEldestEntry(Map.Entry)` checks `size() > getCapacity()` on inserts and removes the head entry (`recordEviction()`).
- **Trade-off:** Adapts quickly when trending products shift (~88 bytes per entry estimate), though a long sequential catalog scan can push popular items out.

### 1.3 LFU — Least Frequently Used (`LFUCache.java`)
- **Core Rule:** Evicts the product with the smallest total access count; ties are broken by evicting the least recently used key in that lowest-frequency group.
- **Data Structures ($O(1)$ average time):**
  - `nodes` (`HashMap<K, EntryNode<K, V>>`): Stores key, value, and integer `frequency`.
  - `frequencyBuckets` (`HashMap<Integer, LinkedHashSet<K>>`): Groups keys sharing the same hit count in recency order.
  - `minFrequency` (`int`): Tracks the lowest non-empty frequency bucket so eviction avoids scanning.
- **Operations:**
  - On hit or existing-key update, `promoteFrequency()` moves the key from bucket `f` to `f + 1` (incrementing `minFrequency` if bucket `f` becomes empty).
  - When full on insert, `evictLeastFrequent()` removes `frequencyBuckets.get(minFrequency).iterator().next()`, inserts the new key at frequency `1`, and resets `minFrequency = 1`.
- **Trade-off:** Protects steady bestsellers from short-lived bursts (~144 bytes per entry estimate), though it adapts more slowly when previously hot products go cold.

| Policy | Primary Eviction Criterion | Tie-Breaker | Get / Put Time | Backing Java Structures | Best Suited Traffic |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FIFO** | Earliest insertion time | Strict arrival queue | $O(1)$ avg | `HashMap` + `LinkedList` queue | Baseline simplicity / streaming without reuse |
| **LRU** | Oldest last-access time | Unique access order | $O(1)$ avg | `LinkedHashMap(..., accessOrder=true)` | Recency bursts, shifting trends, new launches |
| **LFU** | Lowest access count | LRU inside lowest bucket | $O(1)$ avg | `HashMap` + `LinkedHashSet` buckets + `minFrequency` | Stable Flash Sales & skewed Zipfian catalogs |

---

## 2. E-Commerce Workload Generation (`WorkloadGenerator.java`)

Generates an ordered list of `SKU-0001` ... `SKU-XXXX` matching Catalog Size ($M$) and Total Requests ($N$), initialized with `new Random(seed + pattern.ordinal())` (`DEFAULT_SEED = 42L`) for repeatability:

1. **Flash Sale (`FLASH_SALE`):** Hot pool = `max(5, M/12)` (bounded by $M$). **80%** of requests draw from the hot pool; **20%** draw from the full catalog.
2. **Normal Shopping (`NORMAL_SHOPPING`):** Top `20%` receives **55%** of requests, middle `20%–50%` receives **30%**, and the full catalog receives **15%**.
3. **Seasonal Demand (`SEASONAL_DEMAND`):** Divides requests into **4 equal seasons**, shifting an active category slice of size `max(5, M/10)` each season (**85%** active category, **15%** anywhere).
4. **New Product Launch (`NEW_PRODUCT_LAUNCH`):** First **25%** target existing products; final **75%** direct **80%** of traffic onto newly launched `launchPoolSize` SKUs.
5. **Sequential Browsing (`SEQUENTIAL_BROWSING`):** Advances cursor `0 -> 1 -> 2 ... mod M`, stepping backward `1–4` items with **15%** probability.
6. **Zipfian Distribution (`ZIPFIAN_DISTRIBUTION`):** Builds a normalized CDF proportional to $1 / \text{rank}^{1.05}$ and samples ranks using `Arrays.binarySearch(cdf, sample)`.
7. **Random Access (`RANDOM_ACCESS`):** Uniform `random.nextInt(M)` across the catalog.

---

## 3. Statistical Workload Analysis (`WorkloadAnalyzer.java`)

Analyzes the actual request list (generated or CSV) in **two $O(N)$ linear passes**, independent of cache policy logic:

- **Pass 1 (Frequency & Sequence):** Counts SKU frequencies, extracts trailing numbers to detect sequential transitions (`currId - prevId == 1`), counts one-time SKUs, and calculates **Top-10% Share** and the **Gini Coefficient** ($0$ = uniform, $\approx 1$ = extreme skew).
- **Pass 2 (Recency & Popularity Shift):** Tracks `lastSeenIndex[sku]` for reuse gaps and **Short-Term Repeat %** (repeats within `clamp(unique/4, 8, 50)` requests). Splits the trace into up to 4 equal periods and computes maximum **Total Variation Distance** ($\frac{1}{2}\sum |P_w(x) - P_{w-1}(x)|$).

### Classification Decision Order
1. **Sequential Browsing:** `sequentialTransitionPercent >= 45.0%`
2. **Changing Popularity:** `popularityShiftScore >= 0.45` and `repeatRate >= 25%` and `Gini >= 0.25`
3. **Skewed / Zipfian:** `((top10% >= 48% && Gini >= 0.58) || Gini >= 0.65)` and `repeatRate >= 35%`
4. **Recency-Heavy:** `shortTermRepeatPercent >= 45%` or (`repeatRate >= 30%` with low average reuse distance)
5. **Frequency-Heavy:** `repeatRate >= 50%` and (`Gini >= 0.24 || top10% >= 24%`)
6. **Uniform Random (Fallback):** Broadly spread requests with low skew and low locality.

---

## 4. Fair Simulation Engine & Capacity Sweep

- **Benchmark Loop (`BenchmarkEngine.java`):** Clears caches and replays the **identical ordered sequence** across `FIFOCache`, `LRUCache`, and `LFUCache`:
  ```java
  policy.clear();
  long startNanos = System.nanoTime();
  for (String sku : workload) {
      if (policy.get(sku) == null) {
          policy.put(sku, "ProductData[" + sku + "]");
      }
  }
  long elapsedNanos = System.nanoTime() - startNanos;
  ```
- **Multi-Capacity Sweep (`CapacityAnalysisService.java`):** Generates or loads **one immutable shared sequence**, deduplicates and sorts up to 20 capacities, and creates fresh isolated caches at each capacity step.
- **CSV Trace Validation (`CsvTraceParser.java`):** Streams UTF-8 files (`<= 2 MB`, `<= 100,000` rows), validates `timestamp,product_id`, sorts chronologically, and preserves repeated SKUs.

---

## 5. Explainable Recommendation Engine (`RecommendationEngine.java`)

Never predicts winners from dropdown labels—always ranks actual measured outcomes:

1. **Rank by Hits:** Selects the policy (or policies) with the highest measured `hits`.
2. **Tie-Break by Evictions:** Breaks hit ties by selecting lowest `evictions`; if still equal, explicitly reports a **Tie**.
3. **Explain Trade-offs:** Calculates hit-rate percentage-point gaps vs. runners-up, estimates per-entry JVM memory (`80 B` FIFO, `88 B` LRU, `144 B` LFU), and links workload metrics to the winning policy's strengths and limitations.
