package com.cachepolicyanalyzer.cache;

import java.util.Arrays;
import java.util.List;

/**
 * Verifies LFUCache frequency tracking, LRU tie-breaking on equal frequencies, and edge cases.
 */
public class LFUCacheTest {

    public static void main(String[] args) {
        testFrequencyEvictionAndTieBreaking();
        testCapacityOne();
        testRepeatedUpdatesIncreaseFrequency();
        testEmptyCacheAndClear();
        testInvalidCapacityAndNullKeys();

        System.out.println("ALL LFUCacheTest CHECKS PASSED!");
    }

    private static void testFrequencyEvictionAndTieBreaking() {
        System.out.println("=== LFU Test 1: Frequency eviction and tie-breaking ===");
        LFUCache<String, String> cache = new LFUCache<String, String>(2);
        // Sequence: A (miss), A (hit -> freq 2), B (miss -> freq 1), C (miss -> evicts B)
        List<String> sequence = Arrays.asList("A", "A", "B", "C");

        for (String key : sequence) {
            if (cache.get(key) == null) {
                cache.put(key, "Product-" + key);
                System.out.printf("Request %s -> MISS | Frequencies: %s%n",
                        key, cache.getFrequencySnapshot());
            } else {
                System.out.printf("Request %s -> HIT  | Frequencies: %s%n",
                        key, cache.getFrequencySnapshot());
            }
        }

        assertEquals(2, cache.size(), "Cache size should remain 2");
        assertEquals(1L, cache.getHits(), "Expected 1 hit (second A)");
        assertEquals(3L, cache.getMisses(), "Expected 3 misses (A, B, C)");
        assertEquals(1L, cache.getEvictions(), "Expected 1 eviction (B)");
        assertNull(cache.get("B"), "B (freq 1) should be evicted before A (freq 2)");
        assertNotNull(cache.get("A"), "A should remain cached");
        assertNotNull(cache.get("C"), "C should remain cached");

        // Now A has freq 3 (from get above) and C has freq 2 (from get above). Insert D -> evicts C.
        cache.put("D", "Product-D");
        assertNull(cache.get("C"), "C (lower freq) should be evicted when D is inserted");
        assertNotNull(cache.get("A"), "A should still be cached");
        assertNotNull(cache.get("D"), "D should be cached");
        System.out.println();
    }

    private static void testCapacityOne() {
        LFUCache<String, String> cache = new LFUCache<String, String>(1);
        cache.put("A", "1");
        assertEquals("1", cache.get("A"), "A should hit");
        cache.put("B", "2");
        assertEquals(1, cache.size(), "Size should remain 1");
        assertEquals(1L, cache.getEvictions(), "A should be evicted when B enters");
        assertNull(cache.get("A"), "A should be evicted");
        assertEquals("2", cache.get("B"), "B should be present");
    }

    private static void testRepeatedUpdatesIncreaseFrequency() {
        LFUCache<String, String> cache = new LFUCache<String, String>(2);
        cache.put("A", "v1");
        cache.put("A", "v2");
        cache.put("B", "v1");
        // A has frequency 2, B has frequency 1
        cache.put("C", "v1");
        assertNull(cache.get("B"), "B (freq 1) should be evicted");
        assertEquals("v2", cache.get("A"), "Updated A should remain");

        // Tie-breaking test: clear, insert X then Y (both freq 1), insert Z -> X (oldest in freq 1) evicted
        cache.clear();
        cache.put("X", "1");
        cache.put("Y", "2");
        cache.put("Z", "3");
        assertNull(cache.get("X"), "X should be evicted on frequency tie (LRU tie-break)");
        assertNotNull(cache.get("Y"), "Y should remain");
        assertNotNull(cache.get("Z"), "Z should remain");
    }

    private static void testEmptyCacheAndClear() {
        LFUCache<String, String> cache = new LFUCache<String, String>(2);
        assertEquals(0, cache.size(), "New cache should be empty");
        assertNull(cache.get("NONE"), "get() on empty cache should return null");
        assertEquals(1L, cache.getMisses(), "Miss should be recorded");

        cache.put("X", "1");
        cache.clear();
        assertEquals(0, cache.size(), "clear() should empty cache");
        assertEquals(0L, cache.getMisses(), "clear() should reset misses");
        assertTrue(cache.getFrequencySnapshot().isEmpty(), "Frequency map should be empty");
    }

    private static void testInvalidCapacityAndNullKeys() {
        assertThrowsIllegalArgument(0);
        assertThrowsIllegalArgument(-4);

        LFUCache<String, String> cache = new LFUCache<String, String>(2);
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
            new LFUCache<String, String>(invalidCapacity);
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
