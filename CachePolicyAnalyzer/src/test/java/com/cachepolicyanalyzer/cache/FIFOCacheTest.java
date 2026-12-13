package com.cachepolicyanalyzer.cache;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Verifies FIFOCache behavior across required test cases without external test dependencies.
 */
public class FIFOCacheTest {

    public static void main(String[] args) {
        testCapacityTwoSequenceABAC();
        testCapacityOne();
        testRepeatedRequestsAndNoDuplicates();
        testEmptyCacheConditions();
        testInvalidCapacityAndNullKeys();

        System.out.println("ALL FIFOCacheTest CHECKS PASSED!");
    }

    private static void testCapacityTwoSequenceABAC() {
        System.out.println("=== Test 1: Capacity 2 with sequence A, B, A, C ===");
        FIFOCache<String, String> cache = new FIFOCache<String, String>(2);
        List<String> sequence = Arrays.asList("A", "B", "A", "C");

        for (String key : sequence) {
            String value = cache.get(key);
            if (value == null) {
                cache.put(key, "Product-" + key);
                System.out.printf("Request %s -> MISS | Queue: %s | Map: %s%n",
                        key, cache.getQueueSnapshot(), cache.getMapSnapshot());
            } else {
                System.out.printf("Request %s -> HIT  | Queue: %s | Map: %s%n",
                        key, cache.getQueueSnapshot(), cache.getMapSnapshot());
            }
        }

        assertEquals(2, cache.size(), "Cache size should remain 2");
        assertEquals(1L, cache.getHits(), "Expected 1 hit (for second A)");
        assertEquals(3L, cache.getMisses(), "Expected 3 misses (A, B, C)");
        assertEquals(1L, cache.getEvictions(), "Expected 1 eviction (A)");
        assertEquals(Arrays.asList("B", "C"), cache.getQueueSnapshot(),
                "Queue should contain [B, C] after A is evicted");
        assertNull(cache.get("A"), "A should have been evicted");
        assertNotNull(cache.get("B"), "B should still be cached");
        assertNotNull(cache.get("C"), "C should still be cached");
        System.out.println();
    }

    private static void testCapacityOne() {
        System.out.println("=== Test 2: Capacity 1 ===");
        FIFOCache<String, String> cache = new FIFOCache<String, String>(1);

        assertNull(cache.get("A"), "First A should miss");
        cache.put("A", "Product-A");
        assertEquals(1, cache.size(), "Size should be 1");

        assertEquals("Product-A", cache.get("A"), "Second A should hit");
        assertEquals(Arrays.asList("A"), cache.getQueueSnapshot(), "Queue should be [A]");

        assertNull(cache.get("B"), "B should miss");
        cache.put("B", "Product-B");
        assertEquals(1, cache.size(), "Size should remain 1");
        assertEquals(1L, cache.getEvictions(), "A should be evicted");
        assertEquals(Arrays.asList("B"), cache.getQueueSnapshot(), "Queue should be [B]");
        assertNull(cache.get("A"), "A should no longer exist in cache");
        System.out.println("Capacity 1 test passed.\n");
    }

    private static void testRepeatedRequestsAndNoDuplicates() {
        System.out.println("=== Test 3: Repeated requests and duplicate prevention ===");
        FIFOCache<String, String> cache = new FIFOCache<String, String>(2);

        cache.put("A", "v1");
        cache.put("A", "v2");
        cache.put("A", "v3");
        assertEquals(1, cache.size(), "Repeated puts of A must not grow size");
        assertEquals(Collections.singletonList("A"), cache.getQueueSnapshot(),
                "Queue must not contain duplicate A entries");
        assertEquals("v3", cache.get("A"), "Value should be updated to v3");

        cache.put("B", "v1");
        // Updating existing A and reading A must not change FIFO order [A, B]
        cache.put("A", "v4");
        assertEquals("v4", cache.get("A"), "Hit on A should return updated value");
        assertEquals(Arrays.asList("A", "B"), cache.getQueueSnapshot(),
                "Insertion order must stay [A, B]");

        cache.put("C", "v1");
        assertEquals(Arrays.asList("B", "C"), cache.getQueueSnapshot(),
                "Oldest key A must be evicted first, leaving [B, C]");
        assertEquals(1L, cache.getEvictions(), "Exactly 1 eviction expected");
        System.out.println("Repeated requests test passed.\n");
    }

    private static void testEmptyCacheConditions() {
        System.out.println("=== Test 4: Empty cache conditions ===");
        FIFOCache<String, String> cache = new FIFOCache<String, String>(3);

        assertEquals(0, cache.size(), "New cache should have size 0");
        assertNull(cache.get("MISSING"), "get() on empty cache should return null");
        assertEquals(1L, cache.getMisses(), "get() on empty cache should record a miss");
        assertEquals(0L, cache.getEvictions(), "Empty cache should have 0 evictions");

        cache.clear();
        assertEquals(0, cache.size(), "clear() on empty cache should keep size 0");
        assertEquals(0L, cache.getMisses(), "clear() should reset miss counter");

        cache.put("X", "Product-X");
        cache.clear();
        assertEquals(0, cache.size(), "clear() should empty cache");
        assertEquals(Collections.<String>emptyList(), cache.getQueueSnapshot(), "Queue should be empty");
        assertNull(cache.get("X"), "X should be absent after clear()");
        System.out.println("Empty cache test passed.\n");
    }

    private static void testInvalidCapacityAndNullKeys() {
        System.out.println("=== Test 5: Invalid capacity and null key handling ===");
        assertThrowsIllegalArgument(0);
        assertThrowsIllegalArgument(-5);

        FIFOCache<String, String> cache = new FIFOCache<String, String>(2);
        boolean nullGetFailed = false;
        try {
            cache.get(null);
        } catch (IllegalArgumentException ex) {
            nullGetFailed = true;
        }
        assertTrue(nullGetFailed, "get(null) should throw IllegalArgumentException");

        boolean nullPutFailed = false;
        try {
            cache.put(null, "val");
        } catch (IllegalArgumentException ex) {
            nullPutFailed = true;
        }
        assertTrue(nullPutFailed, "put(null, val) should throw IllegalArgumentException");
        System.out.println("Invalid capacity and null key test passed.\n");
    }

    private static void assertThrowsIllegalArgument(int invalidCapacity) {
        boolean thrown = false;
        try {
            new FIFOCache<String, String>(invalidCapacity);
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
