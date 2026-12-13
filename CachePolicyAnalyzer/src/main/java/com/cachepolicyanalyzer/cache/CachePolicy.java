package com.cachepolicyanalyzer.cache;

/**
 * Contract for cache replacement policies evaluated by the benchmark engine.
 *
 * @param <K> key type (e.g., product SKU or ID)
 * @param <V> cached value type
 */
public interface CachePolicy<K, V> {

    /**
     * Retrieves a cached value if present, recording a hit or miss according to the policy.
     */
    V get(K key);

    /**
     * Inserts or updates a cache entry, evicting an existing entry if the cache is full.
     */
    void put(K key, V value);

    /**
     * Returns the short algorithm name (e.g., "FIFO", "LRU", "LFU").
     */
    String getName();

    int getCapacity();

    int size();

    long getHits();

    long getMisses();

    long getEvictions();

    void clear();
}
