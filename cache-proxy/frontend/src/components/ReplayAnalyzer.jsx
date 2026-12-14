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
import { Play, Award } from 'lucide-react';
import { runReplay } from '../api.js';

function buildRecommendationSentence(replay) {
  const { results, recommended, traceLength, capacity } = replay;
  const winner = results.find((r) => r.policy === recommended);
  if (!winner) return '';

  const others = results
    .filter((r) => r.policy !== recommended)
    .sort((a, b) => b.hitRate - a.hitRate);

  const runnerUp = others[0];
  const worst = others[others.length - 1];
  const winnerPct = (winner.hitRate * 100).toFixed(1);

  if (runnerUp && winner.hitRate === runnerUp.hitRate) {
    const diffWorst = ((winner.hitRate - worst.hitRate) * 100).toFixed(1);
    return (
      `On your recorded traffic (${traceLength.toLocaleString()} requests, capacity ${capacity}), ` +
      `${winner.policy.toUpperCase()} ties ${runnerUp.policy.toUpperCase()} at ${winnerPct}% hit rate ` +
      `with fewer evictions (${winner.evictions} vs ${runnerUp.evictions}) and beats ` +
      `${worst.policy.toUpperCase()} by ${diffWorst} percentage points.`
    );
  }

  const comparisons = others.map((other) => {
    const diffPts = ((winner.hitRate - other.hitRate) * 100).toFixed(1);
    return `${other.policy.toUpperCase()} by ${diffPts} percentage points`;
  });

  return (
    `On your recorded traffic (${traceLength.toLocaleString()} requests, capacity ${capacity}), ` +
    `${winner.policy.toUpperCase()} (${winnerPct}% hit rate) beats ${comparisons.join(' and ')}.`
  );
}

export function ReplayAnalyzer({ currentCapacity }) {
  const [capacityInput, setCapacityInput] = useState(
    currentCapacity ? String(currentCapacity) : ''
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [replay, setReplay] = useState(null);

  async function handleRunReplay(e) {
    e.preventDefault();
    setError('');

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

      {error && (
        <div className="banner banner-error">
          <div>
            <strong>Replay could not run:</strong> {error}
          </div>
        </div>
      )}

      {!replay && !error && (
        <div className="card empty-state">
          Click <strong>Run Policy Replay</strong> after sending at least 50 proxied requests (e.g. via{' '}
          <code>node tools\loadgen.js</code>) to compare FIFO, LRU, and LFU on your actual workload.
        </div>
      )}

      {replay && (
        <>
          <div className="banner banner-success">
            <Award size={20} />
            <div>
              <strong>Recommended Policy: {replay.recommended.toUpperCase()}</strong> —{' '}
              {buildRecommendationSentence(replay)}
            </div>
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
