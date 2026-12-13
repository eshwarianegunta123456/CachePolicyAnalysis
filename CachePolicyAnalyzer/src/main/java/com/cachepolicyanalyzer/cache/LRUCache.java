package com.cachepolicyanalyzer.cache;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Least Recently Used (LRU) cache replacement policy.
 * Evicts the entry that has gone the longest without being read or updated.
 */
public class LRUCache<K, V> extends AbstractCachePolicy<K, V> {

    private final Map<K, V> store;

    public LRUCache(final int capacity) {
        super("LRU", capacity);
        this.store = new LinkedHashMap<K, V>(capacity, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
                if (size() > getCapacity()) {
                    recordEviction();
                    return true;
                }
                return false;
            }
        };
    }

    @Override
    public V get(K key) {
        validateKey(key);
        if (store.isEmpty() || !store.containsKey(key)) {
            recordMiss();
            return null;
        }
        recordHit();
        return store.get(key);
    }

    @Override
    public void put(K key, V value) {
        validateKey(key);
        store.put(key, value);
    }

    @Override
    public int size() {
        return store.size();
    }

    @Override
    public void clear() {
        store.clear();
        resetStats();
    }

    /**
     * Returns keys ordered from least recently used (evicted next) to most recently used.
     */
    public List<K> getRecencyOrderSnapshot() {
        return Collections.unmodifiableList(new ArrayList<K>(store.keySet()));
    }
}
