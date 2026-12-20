const DEFAULT_EVENT_BUFFER_SIZE = 500;
const DEFAULT_TRACE_CAP = 200_000;

/**
 * Bounded O(1) circular ring buffer.
 */
class RingBuffer {
  constructor(capacity) {
    this.capacity = capacity;
    this.buffer = new Array(capacity);
    this.head = 0; // index of next write (and oldest element when full)
    this.count = 0;
  }

  push(item) {
    if (this.capacity === 0) return;
    this.buffer[this.head] = item;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count++;
    }
  }

  /**
   * Returns items in chronological order (oldest -> newest).
   */
  toArrayChronological() {
    if (this.count === 0) return [];
    const result = new Array(this.count);
    const start = this.count < this.capacity ? 0 : this.head;
    for (let i = 0; i < this.count; i++) {
      result[i] = this.buffer[(start + i) % this.capacity];
    }
    return result;
  }

  /**
   * Returns up to `limit` items ordered newest -> oldest.
   */
  getNewest(limit) {
    const n = Math.min(limit, this.count);
    const result = new Array(n);
    for (let i = 0; i < n; i++) {
      const idx = (this.head - 1 - i + this.capacity) % this.capacity;
      result[i] = this.buffer[idx];
    }
    return result;
  }

  clear() {
    this.buffer = new Array(this.capacity);
    this.head = 0;
    this.count = 0;
  }
}

/**
 * Collects proxy request metrics, latency averages, top keys,
 * a 500-entry event ring buffer, and a 200,000-entry key trace.
 */
export class Metrics {
  constructor({
    eventBufferSize = DEFAULT_EVENT_BUFFER_SIZE,
    traceCap = DEFAULT_TRACE_CAP,
  } = {}) {
    this._hits = 0;
    this._misses = 0;
    this._upstreamCalls = 0;
    this._hitLatencyTotalMs = 0;
    this._missLatencyTotalMs = 0;
    this._keyCounts = new Map();
    this._events = new RingBuffer(eventBufferSize);
    this._trace = new RingBuffer(traceCap);
  }

  _recordRequest(key, result, latencyMs) {
    const roundedLatency = Math.round(latencyMs * 1000) / 1000;
    this._keyCounts.set(key, (this._keyCounts.get(key) ?? 0) + 1);
    this._events.push({
      ts: Date.now(),
      key,
      result,
      latencyMs: roundedLatency,
    });
    this._trace.push(key);
  }

  recordHit(key, latencyMs) {
    this._hits++;
    this._hitLatencyTotalMs += latencyMs;
    this._recordRequest(key, 'HIT', latencyMs);
  }

  recordMiss(key, latencyMs) {
    this._misses++;
    this._missLatencyTotalMs += latencyMs;
    this._recordRequest(key, 'MISS', latencyMs);
  }

  recordBypass(key, latencyMs) {
    const roundedLatency = Math.round(latencyMs * 1000) / 1000;
    this._keyCounts.set(key, (this._keyCounts.get(key) ?? 0) + 1);
    this._events.push({
      ts: Date.now(),
      key,
      result: 'MISS',
      latencyMs: roundedLatency,
    });
  }

  recordUpstreamCall() {
    this._upstreamCalls++;
  }

  get hits() {
    return this._hits;
  }

  get misses() {
    return this._misses;
  }

  get upstreamCalls() {
    return this._upstreamCalls;
  }

  get avgHitLatencyMs() {
    return this._hits === 0 ? 0 : Math.round((this._hitLatencyTotalMs / this._hits) * 1000) / 1000;
  }

  get avgMissLatencyMs() {
    return this._misses === 0 ? 0 : Math.round((this._missLatencyTotalMs / this._misses) * 1000) / 1000;
  }

  getTopKeys(limit = 10) {
    return Array.from(this._keyCounts.entries())
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .slice(0, limit)
      .map(([key, count]) => ({ key, count }));
  }

  getEvents(limit = 50) {
    return this._events.getNewest(limit);
  }

  getTrace() {
    return this._trace.toArrayChronological();
  }

  summary() {
    const total = this._hits + this._misses;
    return {
      hits: this._hits,
      misses: this._misses,
      hitRate: total === 0 ? 0 : this._hits / total,
      upstreamCalls: this._upstreamCalls,
      avgHitLatencyMs: this.avgHitLatencyMs,
      avgMissLatencyMs: this.avgMissLatencyMs,
      topKeys: this.getTopKeys(10),
    };
  }

  reset() {
    this._hits = 0;
    this._misses = 0;
    this._upstreamCalls = 0;
    this._hitLatencyTotalMs = 0;
    this._missLatencyTotalMs = 0;
    this._keyCounts.clear();
    this._events.clear();
    this._trace.clear();
  }
}
