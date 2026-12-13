package com.cachepolicyanalyzer.cache;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Verifies LRUCache eviction order, recency promotion on hits/updates, and edge cases.
 */
public class LRUCacheTest {

    public static void main(String[] args) {
        testCapacityTwoSequenceABAC();
        testCapacityOne();
        testRepeatedUpdatesPromoteRecency();
        testEmptyCacheAndClear();
        testInvalidCapacityAndNullKeys();

        System.out.println("ALL LRUCacheTest CHECKS PASSED!");
    }

    private static void testCapacityTwoSequenceABAC() {
        System.out.println("=== LRU Test 1: Capacity 2 with sequence A, B, A, C ===");
        LRUCache<String, String> cache = new LRUCache<String, String>(2);
        List<String> sequence = Arrays.asList("A", "B", "A", "C");

        for (String key : sequence) {
            if (cache.get(key) == null) {
                cache.put(key, "Product-" + key);
                System.out.printf("Request %s -> MISS | Recency (LRU->MRU): %s%n",
                        key, cache.getRecencyOrderSnapshot());
            } else {
                System.out.printf("Request %s -> HIT  | Recency (LRU->MRU): %s%n",
                        key, cache.getRecencyOrderSnapshot());
            }
        }

        // Unlike FIFO, accessing A promotes A to MRU ([B, A]), so C evicts B instead of A.
        assertEquals(2, cache.size(), "Cache size should remain 2");
        assertEquals(1L, cache.getHits(), "Expected 1 hit (second A)");
        assertEquals(3L, cache.getMisses(), "Expected 3 misses (A, B, C)");
        assertEquals(1L, cache.getEvictions(), "Expected 1 eviction (B)");
        assertEquals(Arrays.asList("A", "C"), cache.getRecencyOrderSnapshot(),
                "B should be evicted, leaving [A, C]");
        assertNull(cache.get("B"), "B should have been evicted");
        assertNotNull(cache.get("A"), "A should still be cached");
        assertNotNull(cache.get("C"), "C should still be cached");
        System.out.println();
    }

    private static void testCapacityOne() {
        LRUCache<String, String> cache = new LRUCache<String, String>(1);
        assertNull(cache.get("A"), "First A should miss");
        cache.put("A", "Product-A");
        assertEquals("Product-A", cache.get("A"), "Second A should hit");

        assertNull(cache.get("B"), "B should miss");
        cache.put("B", "Product-B");
        assertEquals(1, cache.size(), "Size should stay 1");
        assertEquals(1L, cache.getEvictions(), "A should be evicted");
        assertNull(cache.get("A"), "A should be absent");
        assertEquals("Product-B", cache.get("B"), "B should be present");
    }

    private static void testRepeatedUpdatesPromoteRecency() {
        LRUCache<String, String> cache = new LRUCache<String, String>(2);
        cache.put("A", "v1");
        cache.put("B", "v1");
        cache.put("A", "v2");
        assertEquals(Arrays.asList("B", "A"), cache.getRecencyOrderSnapshot(),
                "Updating A should promote A to MRU");

        cache.put("C", "v1");
        assertEquals(Arrays.asList("A", "C"), cache.getRecencyOrderSnapshot(),
                "B should be evicted while updated A stays");
        assertEquals("v2", cache.get("A"), "Updated value v2 should persist");
    }

    private static void testEmptyCacheAndClear() {
        LRUCache<String, String> cache = new LRUCache<String, String>(2);
        assertEquals(0, cache.size(), "New cache should be empty");
        assertNull(cache.get("NONE"), "get() on empty cache should return null");
        assertEquals(1L, cache.getMisses(), "Miss should be recorded");

        cache.put("X", "1");
        cache.clear();
        assertEquals(0, cache.size(), "clear() should reset size to 0");
        assertEquals(0L, cache.getMisses(), "clear() should reset misses");
        assertEquals(Collections.<String>emptyList(), cache.getRecencyOrderSnapshot(),
                "Order snapshot should be empty after clear()");
    }

    private static void testInvalidCapacityAndNullKeys() {
        assertThrowsIllegalArgument(0);
        assertThrowsIllegalArgument(-2);

        LRUCache<String, String> cache = new LRUCache<String, String>(2);
        boolean nullGet = false;
        try {
            cache.get(null);
        } catch (IllegalArgumentException ex) {
            nullGet = true;
        }
        assertTrue(nullGet, "get(null) should throw IllegalArgumentException");

        boolean nullPut = false;
        try {
            cache.put(null, "val");
        } catch (IllegalArgumentException ex) {
            nullPut = true;
        }
        assertTrue(nullPut, "put(null, val) should throw IllegalArgumentException");
    }

    private static void assertThrowsIllegalArgument(int invalidCapacity) {
        boolean thrown = false;
        try {
            new LRUCache<String, String>(invalidCapacity);
        } catch (IllegalArgumentException ex) {
            thrown = true;
        }
        assertTrue(thrown, "Expected IllegalArgumentException for capacity: " + invalidCapacity);
    }

    private static void assertEquals(Object expected, Object actual, String message) {
        if (expected == null ? actual != null : !expected.equals(actual)) {
            throw new AssertionError(message + " | Expected: " + expected + ", Actual: " + actual);
        }
    }

    private static void assertNull(Object actual, String message) {
        if (actual != null) {
            throw new AssertionError(message + " | Expected null, got: " + actual);
        }
    }

    private static void assertNotNull(Object actual, String message) {
        if (actual == null) {
            throw new AssertionError(message + " | Expected non-null value");
        }
    }

    private static void assertTrue(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }
}
