import { useEffect, useState } from 'react';
import { Play, Square, Loader2, ArrowRight } from 'lucide-react';
import { fetchLoadTestStatus, startLoadTest, stopLoadTest } from '../api.js';

export function LoadTesting({ onNavigate, onActivity }) {
  const [requests, setRequests] = useState('200');
  const [concurrency, setConcurrency] = useState('10');
  const [pattern, setPattern] = useState('zipf');
  const [alpha, setAlpha] = useState('1.0');
  const [windowSize, setWindowSize] = useState('40');
  const [uniqueKeys, setUniqueKeys] = useState('200');

  const [runState, setRunState] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function syncStatus() {
    try {
      const state = await fetchLoadTestStatus();
      setRunState(state);
      if (state.status !== 'running') {
        onActivity?.();
      }
      return state;
    } catch (err) {
      setError(err.message || 'Unable to fetch load test status');
      return null;
    }
  }

  useEffect(() => {
    syncStatus();
  }, []);

  const isRunning = runState?.status === 'running';

  useEffect(() => {
    if (!isRunning) return undefined;
    const id = setInterval(syncStatus, 500);
    return () => clearInterval(id);
  }, [isRunning]);

  async function handleStart(e) {
    e.preventDefault();
    setError('');

    const reqNum = Number(requests);
    const concNum = Number(concurrency);
    const alphaNum = Number(alpha);
    const winNum = Number(windowSize);
    const uniqNum = Number(uniqueKeys);

    if (!Number.isInteger(reqNum) || reqNum < 1 || reqNum > 5000) {
      setError('Number of requests must be an integer between 1 and 5000.');
      return;
    }
    if (!Number.isInteger(concNum) || concNum < 1 || concNum > 50) {
      setError('Concurrency must be an integer between 1 and 50.');
      return;
    }
    if (!Number.isFinite(alphaNum) || alphaNum < 0 || alphaNum > 5) {
      setError('Zipf alpha must be between 0 and 5.');
      return;
    }
    if (!Number.isInteger(winNum) || winNum < 1 || winNum > 5000) {
      setError('Recency window must be an integer between 1 and 5000.');
      return;
    }
    if (!Number.isInteger(uniqNum) || uniqNum < 1 || uniqNum > 5000) {
      setError('Unique key count must be an integer between 1 and 5000.');
      return;
    }

    setSubmitting(true);
    try {
      const nextState = await startLoadTest({
        requests: reqNum,
        concurrency: concNum,
        pattern,
        alpha: alphaNum,
        windowSize: winNum,
        uniqueKeys: uniqNum,
      });
      setRunState(nextState);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStop() {
    setError('');
    setSubmitting(true);
    try {
      const nextState = await stopLoadTest();
      setRunState(nextState);
      onActivity?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const result = runState?.result;
  const progress = runState?.progress;
  const hitRatePct = result ? (result.hitRate * 100).toFixed(2) : '0.00';

  return (
    <div>
      <div className="card" style={{ marginBottom: '20px' }}>
        <div className="section-header">
          <div>
            <h2>Website Load Tester</h2>
            <span className="section-meta">
              Generates real concurrent HTTP traffic through the caching proxy backend on port 3000.
            </span>
          </div>
          {runState && runState.status !== 'idle' && (
            <span
              className={`badge ${
                runState.status === 'completed'
                  ? 'badge-hit'
                  : runState.status === 'failed'
                    ? 'badge-miss'
                    : 'badge-policy'
              }`}
            >
              Status: {runState.status.toUpperCase()}
            </span>
          )}
        </div>

        <form onSubmit={handleStart}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="lt-requests">Number of Requests (1–5000)</label>
              <input
                id="lt-requests"
                className="input"
                type="number"
                min="1"
                max="5000"
                step="1"
                value={requests}
                onChange={(e) => setRequests(e.target.value)}
                disabled={isRunning || submitting}
              />
            </div>

            <div className="field">
              <label htmlFor="lt-concurrency">Concurrency (1–50)</label>
              <input
                id="lt-concurrency"
                className="input"
                type="number"
                min="1"
                max="50"
                step="1"
                value={concurrency}
                onChange={(e) => setConcurrency(e.target.value)}
                disabled={isRunning || submitting}
              />
            </div>

            <div className="field">
              <label htmlFor="lt-pattern">Traffic Pattern</label>
              <select
                id="lt-pattern"
                className="select"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                disabled={isRunning || submitting}
              >
                <option value="zipf">Zipf (Skewed Popularity)</option>
                <option value="recency">Recency (Shifting Working Set)</option>
                <option value="scan">Scan (Sequential Sweep)</option>
                <option value="mixed">Mixed (Zipf + Recency + Scan)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="lt-alpha">Zipf Alpha (0–5)</label>
              <input
                id="lt-alpha"
                className="input"
                type="number"
                min="0"
                max="5"
                step="0.1"
                value={alpha}
                onChange={(e) => setAlpha(e.target.value)}
                disabled={isRunning || submitting}
              />
            </div>

            <div className="field">
              <label htmlFor="lt-window">Recency Window (1–5000)</label>
              <input
                id="lt-window"
                className="input"
                type="number"
                min="1"
                max="5000"
                step="1"
                value={windowSize}
                onChange={(e) => setWindowSize(e.target.value)}
                disabled={isRunning || submitting}
              />
            </div>

            <div className="field">
              <label htmlFor="lt-unique">Unique Key Count (1–5000)</label>
              <input
                id="lt-unique"
                className="input"
                type="number"
                min="1"
                max="5000"
                step="1"
                value={uniqueKeys}
                onChange={(e) => setUniqueKeys(e.target.value)}
                disabled={isRunning || submitting}
              />
            </div>
          </div>

          <div className="controls-group">
            <button className="btn btn-primary" type="submit" disabled={isRunning || submitting}>
              {isRunning ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
              {isRunning ? 'Running Load Test…' : 'Start Test'}
            </button>

            <button
              className="btn btn-danger"
              type="button"
              onClick={handleStop}
              disabled={!isRunning || submitting}
            >
              <Square size={14} />
              Stop Test
            </button>
          </div>
        </form>

        {isRunning && progress && (
          <div style={{ marginTop: '16px' }}>
            <div className="section-header" style={{ marginBottom: '6px' }}>
              <span className="section-meta">
                Progress: {progress.completed.toLocaleString()} / {progress.total.toLocaleString()} requests
              </span>
              <span className="section-meta mono">{progress.pct}%</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress.pct}%` }} />
            </div>
          </div>
        )}
      </div>

      {error && <div className="banner banner-error">{error}</div>}
      {runState?.error && <div className="banner banner-error">{runState.error}</div>}

      {!result ? (
        <div className="card empty-state">
          Configure a workload above and click <strong>Start Test</strong> to drive traffic through the
          proxy. Afterward, open <strong>Replay Analyzer</strong> to compare FIFO, LRU, and LFU on the
          exact traffic you just generated.
        </div>
      ) : (
        <>
          <div className="stats-grid">
            <div className="card stat-card">
              <span className="stat-label">Total Requests</span>
              <span className="stat-value">{result.completed.toLocaleString()}</span>
              <span className="stat-sub">
                Target {result.requestsSent.toLocaleString()} · Errors {result.errors}
              </span>
            </div>

            <div className="card stat-card">
              <span className="stat-label">Hits / Misses</span>
              <span className="stat-value small-pair">
                <span style={{ color: 'var(--green)' }}>{result.hits.toLocaleString()}</span>
                {' / '}
                <span style={{ color: 'var(--red)' }}>{result.misses.toLocaleString()}</span>
              </span>
              <span className="stat-sub">Measured from X-Cache</span>
            </div>

            <div className="card stat-card">
              <span className="stat-label">Hit Rate</span>
              <span className="stat-value" style={{ color: 'var(--accent)' }}>
                {hitRatePct}%
              </span>
              <span className="stat-sub">Pattern: {result.pattern.toUpperCase()}</span>
            </div>

            <div className="card stat-card">
              <span className="stat-label">p50 Latency</span>
              <span className="stat-value mono">{result.p50LatencyMs.toFixed(2)} ms</span>
              <span className="stat-sub">Median request time</span>
            </div>

            <div className="card stat-card">
              <span className="stat-label">p95 Latency</span>
              <span className="stat-value mono">{result.p95LatencyMs.toFixed(2)} ms</span>
              <span className="stat-sub">95th percentile</span>
            </div>

            <div className="card stat-card">
              <span className="stat-label">Upstream Calls Saved</span>
              <span className="stat-value" style={{ color: 'var(--green)' }}>
                {result.upstreamCallsSaved.toLocaleString()}
              </span>
              <span className="stat-sub">
                Duration: {(result.durationMs / 1000).toFixed(2)} s ({result.rps.toFixed(1)} req/s)
              </span>
            </div>
          </div>

          {(runState.status === 'completed' || runState.status === 'stopped') && (
            <div className="banner banner-info">
              <div className="banner-left">
                <span>
                  Load test {runState.status === 'stopped' ? 'stopped early' : 'finished'} using{' '}
                  <strong>{result.pattern.toUpperCase()}</strong> ({result.completed.toLocaleString()} requests in{' '}
                  {(result.durationMs / 1000).toFixed(2)}s).
                </span>
              </div>
              <div className="controls-group">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onNavigate?.('overview')}
                >
                  View Overview
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onNavigate?.('replay')}
                >
                  Compare Policies in Replay Analyzer
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
