import { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Play, Award, CheckCircle2 } from 'lucide-react';
import { runReplay, updatePolicy } from '../api.js';
import { buildRecommendationSentence } from '../replayUtils.js';

export function ReplayAnalyzer({ currentCapacity, onNavigate, onActivity }) {
  const [capacityInput, setCapacityInput] = useState(
    currentCapacity ? String(currentCapacity) : ''
  );
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [replay, setReplay] = useState(null);

  async function handleRunReplay(e) {
    e.preventDefault();
    setError('');
    setNotice('');

    if (capacityInput !== '') {
      const parsed = Number(capacityInput);
      if (!Number.isInteger(parsed) || parsed < 1) {
        setError('Replay capacity must be a positive integer (>= 1)');
        return;
      }
    }

    setLoading(true);
    try {
      const result = await runReplay(capacityInput === '' ? undefined : Number(capacityInput));
      setReplay(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleApplyRecommended() {
    if (!replay?.recommended) return;
    setApplying(true);
    setError('');
    setNotice('');
    try {
      await updatePolicy(replay.recommended);
      setNotice(`Applied recommended policy: ${replay.recommended.toUpperCase()}`);
      onActivity?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setApplying(false);
    }
  }

  const chartData = (replay?.results || []).map((r) => ({
    policy: r.policy.toUpperCase(),
    Hits: r.hits,
    Misses: r.misses,
    Evictions: r.evictions,
    hitRatePct: Number((r.hitRate * 100).toFixed(2)),
  }));

  const winner = replay?.results?.find((r) => r.policy === replay.recommended);

  return (
    <div>
      <div className="workflow-steps">
        <div className="workflow-step">
          <span className="workflow-step-num">Step 1</span>
          <span className="workflow-step-title">Generate Traffic</span>
          <span className="workflow-step-desc">
            Run a Zipf, Recency, Scan, or Mixed workload from{' '}
            <button
              type="button"
              onClick={() => onNavigate?.('load-testing')}
              style={{
                border: 'none',
                background: 'none',
                padding: 0,
                color: 'var(--accent)',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Load Testing
            </button>
            .
          </span>
        </div>
        <div className="workflow-step">
          <span className="workflow-step-num">Step 2</span>
          <span className="workflow-step-title">Replay Trace</span>
          <span className="workflow-step-desc">
            Click <strong>Run Policy Replay</strong> below to simulate your recorded requests.
          </span>
        </div>
        <div className="workflow-step">
          <span className="workflow-step-num">Step 3</span>
          <span className="workflow-step-title">Compare Policies</span>
          <span className="workflow-step-desc">
            Inspect FIFO, LRU, and LFU hit rates, misses, and evictions side by side.
          </span>
        </div>
        <div className="workflow-step">
          <span className="workflow-step-num">Step 4</span>
          <span className="workflow-step-title">Apply Winner</span>
          <span className="workflow-step-desc">
            Switch the live proxy to the recommended policy in one click.
          </span>
        </div>
      </div>

      <div className="card controls-bar">
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: '1.05rem' }}>Offline Policy Replay Analyzer</h2>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            Replays your live recorded request trace across FIFO, LRU, and LFU to see which policy fits best.
          </p>
        </div>

        <form className="controls-group" onSubmit={handleRunReplay}>
          <div className="field">
            <label htmlFor="replay-capacity">Simulated Capacity</label>
            <input
              id="replay-capacity"
              className="input"
              type="number"
              min="1"
              step="1"
              placeholder={currentCapacity ? String(currentCapacity) : '100'}
              style={{ width: '140px' }}
              value={capacityInput}
              onChange={(e) => setCapacityInput(e.target.value)}
              disabled={loading}
            />
          </div>

          <button className="btn btn-primary" type="submit" disabled={loading}>
            <Play size={15} />
            {loading ? 'Replaying…' : 'Run Policy Replay'}
          </button>
        </form>
      </div>

      {notice && (
        <div className="banner banner-success">
          <div className="banner-left">
            <CheckCircle2 size={18} />
            <span>{notice}</span>
          </div>
        </div>
      )}

      {error && (
        <div className="banner banner-error">
          <div className="banner-left">
            <div>
              <strong>Replay could not run:</strong> {error}
            </div>
          </div>
          {onNavigate && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onNavigate('load-testing')}
            >
              Go to Load Testing
            </button>
          )}
        </div>
      )}

      {!replay && !error && (
        <div className="card empty-state">
          Click <strong>Run Policy Replay</strong> after sending at least 50 proxied requests in{' '}
          <strong>Load Testing</strong> or <strong>Request Playground</strong> to compare FIFO, LRU,
          and LFU on your recorded traffic.
        </div>
      )}

      {replay && (
        <>
          <div className="banner banner-success">
            <div className="banner-left">
              <Award size={20} />
              <div>
                <strong>Recommended Policy: {replay.recommended.toUpperCase()}</strong> —{' '}
                {buildRecommendationSentence(replay)}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleApplyRecommended}
              disabled={applying}
            >
              {applying ? 'Applying…' : `Apply ${replay.recommended.toUpperCase()}`}
            </button>
          </div>

          <div className="charts-grid">
            <div className="card">
              <div className="section-header">
                <h2>FIFO vs LRU vs LFU (Hits, Misses &amp; Evictions)</h2>
                <span className="section-meta">
                  Trace: {replay.traceLength.toLocaleString()} requests · Cap: {replay.capacity}
                </span>
              </div>
              <div className="chart-box" style={{ height: '300px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="policy" tick={{ fontSize: 12, fontWeight: 600 }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip
                      contentStyle={{ borderRadius: '8px', borderColor: '#e2e8f0', fontSize: '0.85rem' }}
                    />
                    <Legend />
                    <Bar dataKey="Hits" fill="#16a34a" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Misses" fill="#dc2626" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Evictions" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <div className="section-header">
                <h2>Policy Comparison Table</h2>
                <span className="section-meta">Ranked by hit rate</span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Policy</th>
                      <th>Hit Rate</th>
                      <th>Hits</th>
                      <th>Misses</th>
                      <th>Evictions</th>
                      <th>vs Winner</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...replay.results]
                      .sort((a, b) => b.hitRate - a.hitRate || a.evictions - b.evictions)
                      .map((row) => {
                        const isWinner = row.policy === replay.recommended;
                        const deltaPct = winner
                          ? ((row.hitRate - winner.hitRate) * 100).toFixed(2)
                          : '0.00';

                        return (
                          <tr key={row.policy} className={isWinner ? 'row-recommended' : ''}>
                            <td>
                              <strong>{row.policy.toUpperCase()}</strong>{' '}
                              {isWinner && <span className="badge badge-hit">Recommended</span>}
                            </td>
                            <td className="mono">
                              <strong>{(row.hitRate * 100).toFixed(2)}%</strong>
                            </td>
                            <td className="mono">{row.hits.toLocaleString()}</td>
                            <td className="mono">{row.misses.toLocaleString()}</td>
                            <td className="mono">{row.evictions.toLocaleString()}</td>
                            <td className="mono">
                              {isWinner ? 'Best' : `${deltaPct} pp`}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
