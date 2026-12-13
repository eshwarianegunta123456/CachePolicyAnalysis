package com.cachepolicyanalyzer.cache;

/**
 * Shared base class managing cache capacity validation and hit/miss/eviction counters.
 *
 * @param <K> key type
 * @param <V> value type
 */
public abstract class AbstractCachePolicy<K, V> implements CachePolicy<K, V> {

    private final String name;
    private final int capacity;
    private long hits;
    private long misses;
    private long evictions;

    protected AbstractCachePolicy(String name, int capacity) {
        if (capacity <= 0) {
            throw new IllegalArgumentException("Cache capacity must be greater than 0, got: " + capacity);
        }
        this.name = name;
        this.capacity = capacity;
    }

    @Override
    public String getName() {
        return name;
    }

    @Override
    public int getCapacity() {
        return capacity;
    }

    @Override
    public long getHits() {
        return hits;
    }

    @Override
    public long getMisses() {
        return misses;
    }

    @Override
    public long getEvictions() {
        return evictions;
    }

    protected void recordHit() {
        hits++;
    }

    protected void recordMiss() {
        misses++;
    }

    protected void recordEviction() {
        evictions++;
    }

    protected void validateKey(K key) {
        if (key == null) {
            throw new IllegalArgumentException("Cache key must not be null");
        }
    }

    protected void resetStats() {
        hits = 0L;
        misses = 0L;
        evictions = 0L;
    }
}
