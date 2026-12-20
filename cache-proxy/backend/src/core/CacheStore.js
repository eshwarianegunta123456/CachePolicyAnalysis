import { createPolicy, normalizePolicyName } from './policies/createPolicy.js';
import { getPolicyControls, validateCapacity } from './policies/policyControls.js';

/**
 * High-level cache store built on top of a pluggable eviction policy.
 * Adds per-entry TTL (lazy expiry + optional stoppable cleanup timer),
 * hit/miss/eviction metrics, live policy switching, and dynamic capacity resizing.
 */
export class CacheStore {
  /**
   * @param {object} [options]
   * @param {'fifo'|'lru'|'lfu'} [options.policy='lru']
   * @param {number} [options.capacity=100]
   * @param {number|null} [options.ttlMs=null]
   * @param {number|null} [options.defaultTtlMs=null]
   * @param {number} [options.cleanupIntervalMs=0]
   * @param {(key: any, value: any, reason: 'eviction'|'expired') => void} [options.onEvict]
   */
  constructor({
    policy = 'lru',
    capacity = 100,
    ttlMs = null,
    defaultTtlMs = null,
    cleanupIntervalMs = 0,
    maxEntryBytes = null,
    onEvict = null,
  } = {}) {
    this._policyName = normalizePolicyName(policy);
    this._capacity = validateCapacity(capacity);
    this._defaultTtlMs = this._normalizeTtl(defaultTtlMs ?? ttlMs);
    this._maxEntryBytes =
      maxEntryBytes === null || maxEntryBytes === undefined || maxEntryBytes === 0
        ? null
        : validateCapacity(maxEntryBytes);
    this._onEvict = typeof onEvict === 'function' ? onEvict : null;

    this._hits = 0;
    this._misses = 0;
    this._evictions = 0;
    this._expirations = 0;
    this._skippedOversize = 0;
    this._cleanupTimer = null;

    this._handlePolicyEvict = (key, entry) => {
      this._evictions++;
      this._onEvict?.(key, entry?.value, 'eviction');
    };

    this._policy = createPolicy(this._policyName, this._capacity, {
      onEvict: this._handlePolicyEvict,
    });

    if (cleanupIntervalMs > 0) {
      this.startCleanup(cleanupIntervalMs);
    }
  }

  _normalizeTtl(ttl) {
    if (ttl === null || ttl === undefined || ttl === 0) return null;
    if (typeof ttl !== 'number' || !Number.isFinite(ttl) || ttl < 0) {
      throw new RangeError(`TTL must be a non-negative finite number or null, received: ${ttl}`);
    }
    return ttl;
  }

  _isExpired(entry, now = Date.now()) {
    return entry.expiresAt !== null && now >= entry.expiresAt;
  }

  /**
   * Retrieves a cached value, lazily expiring stale entries.
   * @param {any} key
   * @returns {any}
   */
  get(key) {
    const entry = this._policy.get(key);
    if (!entry) {
      this._misses++;
      return undefined;
    }

    if (this._isExpired(entry)) {
      this._policy.delete(key);
      this._misses++;
      this._expirations++;
      this._onEvict?.(key, entry.value, 'expired');
      return undefined;
    }

    this._hits++;
    return entry.value;
  }

  /**
   * Inserts or updates a cached entry with an optional per-entry TTL (ms).
   * @param {any} key
   * @param {any} value
   * @param {number|{ ttlMs?: number|null, ttl?: number|null }} [ttlOrOptions]
   * @returns {CacheStore}
   */
  set(key, value, ttlOrOptions) {
    let rawTtl = this._defaultTtlMs;
    let explicitSizeBytes;
    if (typeof ttlOrOptions === 'number' || ttlOrOptions === null) {
      rawTtl = ttlOrOptions;
    } else if (ttlOrOptions && typeof ttlOrOptions === 'object') {
      rawTtl = ttlOrOptions.ttlMs ?? ttlOrOptions.ttl ?? this._defaultTtlMs;
      explicitSizeBytes = ttlOrOptions.sizeBytes;
    }

    const sizeBytes =
      typeof explicitSizeBytes === 'number'
        ? explicitSizeBytes
        : Buffer.isBuffer(value?.body)
          ? value.body.byteLength
          : 0;

    if (this._maxEntryBytes !== null && sizeBytes > this._maxEntryBytes) {
      this._skippedOversize++;
      return this;
    }

    const ttlMs = this._normalizeTtl(rawTtl);
    const now = Date.now();
    const expiresAt = ttlMs !== null ? now + ttlMs : null;

    this._policy.set(key, {
      value,
      expiresAt,
      createdAt: now,
      ttlMs: ttlMs ?? 0,
      sizeBytes,
    });
    return this;
  }

  /**
   * Checks whether a non-expired entry exists without altering policy order or stats.
   * @param {any} key
   * @returns {boolean}
   */
  has(key) {
    const controls = getPolicyControls(this._policy);
    const entry = controls ? controls.peek(key) : undefined;
    if (!entry) return false;

    if (this._isExpired(entry)) {
      this._policy.delete(key);
      this._expirations++;
      this._onEvict?.(key, entry.value, 'expired');
      return false;
    }
    return true;
  }

  /**
   * Explicitly deletes an entry by key.
   * @param {any} key
   * @returns {boolean}
   */
  delete(key) {
    return this._policy.delete(key);
  }

  /**
   * Returns all keys currently stored in the underlying policy.
   * @returns {any[]}
   */
  keys() {
    return this._policy.keys();
  }

  get size() {
    return this._policy.size;
  }

  get capacity() {
    return this._capacity;
  }

  get policyName() {
    return this._policyName;
  }

  get maxEntryBytes() {
    return this._maxEntryBytes;
  }

  get skippedOversize() {
    return this._skippedOversize;
  }

  /**
   * Scans and removes all expired entries, returning the number purged.
   * @returns {number}
   */
  purgeExpired() {
    const controls = getPolicyControls(this._policy);
    if (!controls) return 0;

    const now = Date.now();
    const allKeys = this._policy.keys();
    let purged = 0;

    for (const key of allKeys) {
      const entry = controls.peek(key);
      if (entry && this._isExpired(entry, now)) {
        this._policy.delete(key);
        this._expirations++;
        this._onEvict?.(key, entry.value, 'expired');
        purged++;
      }
    }
    return purged;
  }

  /**
   * Starts (or restarts) the periodic background expiration cleanup timer.
   * @param {number} intervalMs
   */
  startCleanup(intervalMs) {
    if (typeof intervalMs !== 'number' || !Number.isFinite(intervalMs) || intervalMs <= 0) {
      throw new RangeError(`cleanupIntervalMs must be > 0, received: ${intervalMs}`);
    }
    this.stopCleanup();
    this._cleanupTimer = setInterval(() => {
      this.purgeExpired();
    }, intervalMs);
    this._cleanupTimer.unref?.();
  }

  /**
   * Stops the background expiration cleanup timer if active.
   */
  stopCleanup() {
    if (this._cleanupTimer !== null) {
      clearInterval(this._cleanupTimer);
      this._cleanupTimer = null;
    }
  }

  /**
   * Switches the active eviction policy and migrates all non-expired entries.
   * @param {'fifo'|'lru'|'lfu'} newPolicyName
   */
  setPolicy(newPolicyName) {
    const normalized = normalizePolicyName(newPolicyName);
    this.purgeExpired();

    const oldControls = getPolicyControls(this._policy);
    const survivingEntries = oldControls ? oldControls.entriesOldestFirst() : [];

    const nextPolicy = createPolicy(normalized, this._capacity, {
      onEvict: this._handlePolicyEvict,
    });

    for (const [key, entry] of survivingEntries) {
      nextPolicy.set(key, entry);
    }

    this._policy = nextPolicy;
    this._policyName = normalized;
  }

  /**
   * Updates the cache capacity, evicting excess entries via the active policy when shrinking.
   * @param {number} newCapacity
   */
  setCapacity(newCapacity) {
    const validated = validateCapacity(newCapacity);
    this._capacity = validated;
    const controls = getPolicyControls(this._policy);
    if (controls) {
      controls.resize(validated);
    }
  }

  /**
   * Clears all cached entries (and optionally resets hit/miss/eviction counters).
   * @param {{ resetStats?: boolean }} [options]
   */
  clear({ resetStats = false } = {}) {
    this._policy.clear();
    if (resetStats) {
      this.resetStats();
    }
  }

  /**
   * Resets hit, miss, eviction, and expiration counters to zero.
   */
  resetStats() {
    this._hits = 0;
    this._misses = 0;
    this._evictions = 0;
    this._expirations = 0;
  }

  /**
   * Returns a snapshot of cache statistics.
   */
  stats() {
    const total = this._hits + this._misses;
    return {
      policy: this._policyName,
      capacity: this._capacity,
      size: this._policy.size,
      hits: this._hits,
      misses: this._misses,
      evictions: this._evictions,
      expirations: this._expirations,
      hitRate: total === 0 ? 0 : this._hits / total,
    };
  }
}
