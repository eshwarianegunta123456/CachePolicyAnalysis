package com.cachepolicyanalyzer.cache;

import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;

/**
 * Least Frequently Used (LFU) cache replacement policy in O(1) average time.
 * Evicts the entry with the lowest access count, breaking ties by least recently used.
 */
public class LFUCache<K, V> extends AbstractCachePolicy<K, V> {

    private static final class EntryNode<K, V> {
        final K key;
        V value;
        int frequency;

        EntryNode(K key, V value, int frequency) {
            this.key = key;
            this.value = value;
            this.frequency = frequency;
        }
    }

    private final Map<K, EntryNode<K, V>> nodes;
    private final Map<Integer, LinkedHashSet<K>> frequencyBuckets;
    private int minFrequency;

    public LFUCache(int capacity) {
        super("LFU", capacity);
        this.nodes = new HashMap<K, EntryNode<K, V>>(capacity);
        this.frequencyBuckets = new HashMap<Integer, LinkedHashSet<K>>();
        this.minFrequency = 0;
    }

    @Override
    public V get(K key) {
        validateKey(key);
        EntryNode<K, V> node = nodes.get(key);
        if (node == null) {
            recordMiss();
            return null;
        }
        recordHit();
        promoteFrequency(node);
        return node.value;
    }

    @Override
    public void put(K key, V value) {
        validateKey(key);
        EntryNode<K, V> existing = nodes.get(key);
        if (existing != null) {
            existing.value = value;
            promoteFrequency(existing);
            return;
        }

        if (nodes.size() >= getCapacity()) {
            evictLeastFrequent();
        }

        EntryNode<K, V> fresh = new EntryNode<K, V>(key, value, 1);
        nodes.put(key, fresh);
        getOrCreateBucket(1).add(key);
        minFrequency = 1;
    }

    private void promoteFrequency(EntryNode<K, V> node) {
        int oldFreq = node.frequency;
        LinkedHashSet<K> oldBucket = frequencyBuckets.get(oldFreq);
        if (oldBucket != null) {
            oldBucket.remove(node.key);
            if (oldBucket.isEmpty()) {
                frequencyBuckets.remove(oldFreq);
                if (minFrequency == oldFreq) {
                    minFrequency++;
                }
            }
        }
        node.frequency = oldFreq + 1;
        getOrCreateBucket(node.frequency).add(node.key);
    }

    private void evictLeastFrequent() {
        LinkedHashSet<K> minBucket = frequencyBuckets.get(minFrequency);
        if (minBucket == null || minBucket.isEmpty()) {
            return;
        }
        K victimKey = minBucket.iterator().next();
        minBucket.remove(victimKey);
        if (minBucket.isEmpty()) {
            frequencyBuckets.remove(minFrequency);
        }
        nodes.remove(victimKey);
        recordEviction();
    }

    private LinkedHashSet<K> getOrCreateBucket(int frequency) {
        LinkedHashSet<K> bucket = frequencyBuckets.get(frequency);
        if (bucket == null) {
            bucket = new LinkedHashSet<K>();
            frequencyBuckets.put(frequency, bucket);
        }
        return bucket;
    }

    @Override
    public int size() {
        return nodes.size();
    }

    @Override
    public void clear() {
        nodes.clear();
        frequencyBuckets.clear();
        minFrequency = 0;
        resetStats();
    }

    /**
     * Returns an unmodifiable view of key -> access frequency for testing and debugging.
     */
    public Map<K, Integer> getFrequencySnapshot() {
        Map<K, Integer> snapshot = new HashMap<K, Integer>(nodes.size());
        for (Map.Entry<K, EntryNode<K, V>> entry : nodes.entrySet()) {
            snapshot.put(entry.getKey(), entry.getValue().frequency);
        }
        return Collections.unmodifiableMap(snapshot);
    }
}
