package com.cachepolicyanalyzer.cache;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;
import java.util.Queue;

/**
 * First-In, First-Out (FIFO) cache replacement policy.
 * Evicts the entry that was inserted earliest, regardless of hits or access frequency.
 *
 * @param <K> key type (for example, product ID or SKU)
 * @param <V> cached value type
 */
public class FIFOCache<K, V> implements CachePolicy<K, V> {

    private final int capacity;
    private final HashMap<K, V> cacheMap;
    private final Queue<K> insertionQueue;
    private long hits;
    private long misses;
    private long evictions;

    public FIFOCache(int capacity) {
        if (capacity <= 0) {
            throw new IllegalArgumentException("Cache capacity must be greater than 0, got: " + capacity);
        }
        this.capacity = capacity;
        this.cacheMap = new HashMap<K, V>(capacity);
        this.insertionQueue = new LinkedList<K>();
        this.hits = 0L;
        this.misses = 0L;
        this.evictions = 0L;
    }

    @Override
    public V get(K key) {
        if (key == null) {
            throw new IllegalArgumentException("Cache key must not be null");
        }
        if (cacheMap.isEmpty() || !cacheMap.containsKey(key)) {
            misses++;
            return null;
        }
        hits++;
        return cacheMap.get(key);
    }

    @Override
    public void put(K key, V value) {
        if (key == null) {
            throw new IllegalArgumentException("Cache key must not be null");
        }

        // Prevent duplicate queue entries: if the key is already cached, only update its value.
        if (cacheMap.containsKey(key)) {
            cacheMap.put(key, value);
            return;
        }

        // When the cache is full, remove the oldest inserted key from the front of the queue.
        if (cacheMap.size() >= capacity) {
            K oldestKey = insertionQueue.poll();
            if (oldestKey != null) {
                cacheMap.remove(oldestKey);
                evictions++;
            }
        }

        cacheMap.put(key, value);
        insertionQueue.offer(key);
    }

    @Override
    public void clear() {
        cacheMap.clear();
        insertionQueue.clear();
        hits = 0L;
        misses = 0L;
        evictions = 0L;
    }

    @Override
    public int size() {
        return cacheMap.size();
    }

    @Override
    public String getName() {
        return "FIFO";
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

    /**
     * Returns an unmodifiable snapshot of the insertion queue from oldest to newest.
     */
    public List<K> getQueueSnapshot() {
        return Collections.unmodifiableList(new ArrayList<K>(insertionQueue));
    }

    /**
     * Returns an unmodifiable snapshot of the cached key-value pairs.
     */
    public Map<K, V> getMapSnapshot() {
        return Collections.unmodifiableMap(new HashMap<K, V>(cacheMap));
    }
}
