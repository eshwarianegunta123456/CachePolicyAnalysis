import {
  LOADGEN_LIMITS,
  LOADGEN_PATTERNS,
  runLoadTest,
} from '../core/index.js';

export function validateLoadTestInput(body = {}) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object' };
  }

  const requests = body.requests ?? 200;
  const concurrency = body.concurrency ?? 10;
  const pattern = typeof body.pattern === 'string' ? body.pattern.trim().toLowerCase() : (body.pattern ?? 'zipf');
  const alpha = body.alpha ?? 1.0;
  const windowSize = body.windowSize ?? 40;
  const uniqueKeys = body.uniqueKeys ?? 200;
  const seed = body.seed ?? 42;

  if (!Number.isInteger(requests) || requests < LOADGEN_LIMITS.minRequests || requests > LOADGEN_LIMITS.maxRequests) {
    return {
      error: `requests must be an integer between ${LOADGEN_LIMITS.minRequests} and ${LOADGEN_LIMITS.maxRequests}`,
    };
  }
  if (
    !Number.isInteger(concurrency) ||
    concurrency < LOADGEN_LIMITS.minConcurrency ||
    concurrency > LOADGEN_LIMITS.maxConcurrency
  ) {
    return {
      error: `concurrency must be an integer between ${LOADGEN_LIMITS.minConcurrency} and ${LOADGEN_LIMITS.maxConcurrency}`,
    };
  }
  if (typeof pattern !== 'string' || !LOADGEN_PATTERNS.includes(pattern)) {
    return {
      error: `pattern must be one of: ${LOADGEN_PATTERNS.join(', ')}`,
    };
  }
  if (typeof alpha !== 'number' || !Number.isFinite(alpha) || alpha < LOADGEN_LIMITS.minAlpha || alpha > LOADGEN_LIMITS.maxAlpha) {
    return {
      error: `alpha must be a number between ${LOADGEN_LIMITS.minAlpha} and ${LOADGEN_LIMITS.maxAlpha}`,
    };
  }
  if (
    !Number.isInteger(windowSize) ||
    windowSize < LOADGEN_LIMITS.minWindowSize ||
    windowSize > LOADGEN_LIMITS.maxWindowSize
  ) {
    return {
      error: `windowSize must be an integer between ${LOADGEN_LIMITS.minWindowSize} and ${LOADGEN_LIMITS.maxWindowSize}`,
    };
  }
  if (
    !Number.isInteger(uniqueKeys) ||
    uniqueKeys < LOADGEN_LIMITS.minUniqueKeys ||
    uniqueKeys > LOADGEN_LIMITS.maxUniqueKeys
  ) {
    return {
      error: `uniqueKeys must be an integer between ${LOADGEN_LIMITS.minUniqueKeys} and ${LOADGEN_LIMITS.maxUniqueKeys}`,
    };
  }
  if (!Number.isInteger(seed)) {
    return { error: 'seed must be an integer' };
  }

  return {
    config: {
      requests,
      concurrency,
      pattern,
      alpha,
      windowSize,
      uniqueKeys,
      seed,
    },
  };
}

/**
 * Manages non-overlapping background load tests targeting the running proxy server.
 */
export class LoadTestRunner {
  constructor({ getSelfBaseUrl }) {
    this._getSelfBaseUrl = getSelfBaseUrl;
    this._controller = null;
    this._runPromise = null;
    this._runId = 0;
    this._state = {
      status: 'idle',
      runId: 0,
      config: null,
      progress: { completed: 0, total: 0, pct: 0 },
      result: null,
      error: null,
      startedAt: null,
      finishedAt: null,
    };
  }

  getState() {
    return structuredClone(this._state);
  }

  start(rawInput) {
    if (this._state.status === 'running') {
      const err = new Error('A load test is already running. Stop it or wait for it to finish.');
      err.statusCode = 409;
      throw err;
    }

    const { error, config } = validateLoadTestInput(rawInput);
    if (error) {
      const err = new Error(error);
      err.statusCode = 400;
      throw err;
    }

    const selfBase = this._getSelfBaseUrl();
    if (!selfBase) {
      const err = new Error('Proxy server listening address is not initialized');
      err.statusCode = 500;
      throw err;
    }

    const runId = ++this._runId;
    const controller = new AbortController();
    this._controller = controller;

    this._state = {
      status: 'running',
      runId,
      config,
      progress: { completed: 0, total: config.requests, pct: 0 },
      result: {
        pattern: config.pattern,
        requestsSent: config.requests,
        completed: 0,
        errors: 0,
        hits: 0,
        misses: 0,
        hitRate: 0,
        p50LatencyMs: 0,
        p95LatencyMs: 0,
        upstreamCallsSaved: 0,
        durationMs: 0,
        rps: 0,
        stoppedEarly: false,
      },
      error: null,
      startedAt: Date.now(),
      finishedAt: null,
    };

    const targetBaseUrl = `${selfBase.replace(/\/$/, '')}/proxy/products`;

    this._runPromise = runLoadTest({
      targetBaseUrl,
      ...config,
      signal: controller.signal,
      onProgress: (snapshot) => {
        if (this._state.runId !== runId || this._state.status !== 'running') return;
        const completed = snapshot.completed + snapshot.errors;
        this._state.progress = {
          completed,
          total: config.requests,
          pct: Math.min(100, Math.round((completed / config.requests) * 100)),
        };
        this._state.result = snapshot;
      },
    })
      .then((finalResult) => {
        if (this._state.runId !== runId) return;
        const wasAborted = controller.signal.aborted;
        const completed = finalResult.completed + finalResult.errors;
        this._state.status = wasAborted ? 'stopped' : 'completed';
        this._state.progress = {
          completed,
          total: config.requests,
          pct: Math.min(100, Math.round((completed / config.requests) * 100)),
        };
        this._state.result = finalResult;
        this._state.finishedAt = Date.now();
      })
      .catch((err) => {
        if (this._state.runId !== runId) return;
        this._state.status = controller.signal.aborted ? 'stopped' : 'failed';
        this._state.error = err?.message || String(err);
        this._state.finishedAt = Date.now();
      })
      .finally(() => {
        if (this._controller === controller) {
          this._controller = null;
          this._runPromise = null;
        }
      });

    return this.getState();
  }

  async stop() {
    if (this._state.status !== 'running' || !this._controller) {
      const err = new Error('No load test is currently running');
      err.statusCode = 409;
      throw err;
    }

    this._controller.abort();
    if (this._runPromise) {
      await this._runPromise;
    }
    return this.getState();
  }

  dispose() {
    if (this._controller) {
      this._controller.abort();
      this._controller = null;
    }
  }
}
