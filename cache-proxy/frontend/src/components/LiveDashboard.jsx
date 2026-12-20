import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Trash2, RefreshCw } from 'lucide-react';
import {
  API_DISPLAY_BASE,
  fetchStats,
  fetchEvents,
  updatePolicy,
  updateCapacity,
  clearCache,
} from '../api.js';

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function truncateKey(key, maxLen = 20) {
  if (!key) return '';
  return key.length > maxLen ? `${key.slice(0, maxLen - 1)}…` : key;
}

export function LiveDashboard({ onStatusUpdate }) {
  const [stats, setStats] = useState(null);
  const [events, setEvents] = useState([]);
  const [history, setHistory] = useState([]);
  const [capacityInput, setCapacityInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refresh() {
    try {
      const [nextStats, nextEvents] = await Promise.all([fetchStats(), fetchEvents(30)]);
      setStats(nextStats);
      setEvents(nextEvents.events || []);
      onStatusUpdate?.({ connected: true, stats: nextStats });
      setError('');

      setCapacityInput((prev) => (prev === '' ? String(nextStats.capacity) : prev));

      const point = {
        time: formatTime(Date.now()),
        hitRatePct: Number((nextStats.hitRate * 100).toFixed(2)),
        hits: nextStats.hits,
        misses: nextStats.misses,
      };
      setHistory((prev) => [...prev.slice(-59), point]);
    } catch (err) {
      onStatusUpdate?.({ connected: false, stats: null });
      setError(err.message || 'Unable to reach proxy API');
    }
  }

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
  }, []);

  async function handlePolicyChange(e) {
    const nextPolicy = e.target.value;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await updatePolicy(nextPolicy);
      setNotice(`Switched eviction policy to ${nextPolicy.toUpperCase()}`);
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCapacitySubmit(e) {
    e.preventDefault();
    const parsed = Number(capacityInput);
    if (!Number.isInteger(parsed) || parsed < 1) {
      setError('Capacity must be a positive integer (>= 1)');
      return;
    }

    setBusy(true);
    setNotice('');
    setError('');
    try {
      await updateCapacity(parsed);
      setNotice(`Updated cache capacity to ${parsed}`);
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleClearCache() {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await clearCache(false);
      setNotice('Cache entries cleared');
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const topKeysData = (stats?.topKeys || []).map((item) => ({
    ...item,
    shortKey: truncateKey(item.key, 18),
  }));

  const hitRatePct = stats ? (stats.hitRate * 100).toFixed(1) : '0.0';
  const speedup =
    stats && stats.avgHitLatencyMs > 0 && stats.avgMissLatencyMs > 0
      ? `${(stats.avgMissLatencyMs / stats.avgHitLatencyMs).toFixed(0)}x faster on hit`
      : 'Waiting for traffic';

  return (
    <div>
      {error && <div className="banner banner-error">{error}</div>}
      {notice && <div className="banner banner-success">{notice}</div>}

      <div className="card controls-bar">
        <div className="controls-group">
          <div className="field">
            <label htmlFor="policy-select">Eviction Policy</label>
            <select
              id="policy-select"
              className="select"
              value={stats?.policy || 'lru'}
              onChange={handlePolicyChange}
              disabled={busy || !stats}
            >
              <option value="fifo">FIFO (First-In, First-Out)</option>
              <option value="lru">LRU (Least Recently Used)</option>
              <option value="lfu">LFU (Least Frequently Used)</option>
            </select>
          </div>

          <form className="field" onSubmit={handleCapacitySubmit}>
            <label htmlFor="capacity-input">Cache Capacity</label>
            <div className="input-row">
              <input
                id="capacity-input"
                className="input"
                type="number"
                min="1"
                step="1"
                style={{ width: '110px' }}
                value={capacityInput}
                onChange={(e) => setCapacityInput(e.target.value)}
                disabled={busy}
              />
              <button className="btn btn-primary" type="submit" disabled={busy || !stats}>
                Apply
              </button>
            </div>
          </form>
        </div>

        <div className="controls-group">
          <button className="btn btn-secondary" type="button" onClick={refresh} disabled={busy}>
            <RefreshCw size={15} />
            Refresh
          </button>
          <button
            className="btn btn-danger"
            type="button"
            onClick={handleClearCache}
            disabled={busy || !stats}
          >
            <Trash2 size={15} />
            Clear Cache
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <div className="card stat-card">
          <span className="stat-label">Hit Rate</span>
          <span className="stat-value" style={{ color: 'var(--accent)' }}>
            {hitRatePct}%
          </span>
          <span className="stat-sub">
            {stats ? `${stats.size} / ${stats.capacity} entries (${stats.policy.toUpperCase()})` : '—'}
          </span>
        </div>

        <div className="card stat-card">
          <span className="stat-label">Hits</span>
          <span className="stat-value" style={{ color: 'var(--green)' }}>
            {stats ? stats.hits.toLocaleString() : '—'}
          </span>
          <span className="stat-sub">Served from memory</span>
        </div>

        <div className="card stat-card">
          <span className="stat-label">Misses</span>
          <span className="stat-value" style={{ color: 'var(--red)' }}>
            {stats ? stats.misses.toLocaleString() : '—'}
          </span>
          <span className="stat-sub">Forwarded or coalesced</span>
        </div>

        <div className="card stat-card">
          <span className="stat-label">Evictions</span>
          <span className="stat-value">{stats ? stats.evictions.toLocaleString() : '—'}</span>
          <span className="stat-sub">Capacity replacements</span>
        </div>

        <div className="card stat-card">
          <span className="stat-label">Upstream Calls</span>
          <span className="stat-value">{stats ? stats.upstreamCalls.toLocaleString() : '—'}</span>
          <span className="stat-sub">Origin requests made</span>
        </div>

        <div className="card stat-card">
          <span className="stat-label">Avg Hit vs Miss Latency</span>
          <span className="stat-value small-pair mono">
            {stats ? `${stats.avgHitLatencyMs.toFixed(2)}ms / ${stats.avgMissLatencyMs.toFixed(1)}ms` : '—'}
          </span>
          <span className="stat-sub">{speedup}</span>
        </div>
      </div>

      <div className="charts-grid">
        <div className="card">
          <div className="section-header">
            <h2>Live Hit Rate (%)</h2>
            <span className="section-meta">Polling every 2s · {history.length} samples</span>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="hitRateGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={24} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} unit="%" />
                <Tooltip
                  formatter={(value) => [`${value}%`, 'Hit Rate']}
                  contentStyle={{ borderRadius: '8px', borderColor: '#e2e8f0', fontSize: '0.85rem' }}
                />
                <Area
                  type="monotone"
                  dataKey="hitRatePct"
                  stroke="#2563eb"
                  strokeWidth={2.2}
                  fill="url(#hitRateGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="section-header">
            <h2>Top Requested Keys</h2>
            <span className="section-meta">Top {topKeysData.length} keys</span>
          </div>
          {topKeysData.length === 0 ? (
            <div className="empty-state">No requests recorded yet. Run loadgen or hit /proxy/*.</div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topKeysData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="shortKey"
                    width={130}
                    tick={{ fontSize: 11, fill: '#334155', fontFamily: 'monospace' }}
                  />
                  <Tooltip
                    formatter={(value) => [value, 'Requests']}
                    labelFormatter={(_label, payload) => payload?.[0]?.payload?.key || ''}
                    contentStyle={{ borderRadius: '8px', borderColor: '#e2e8f0', fontSize: '0.85rem' }}
                  />
                  <Bar dataKey="count" fill="#0ea5e9" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="section-header">
          <h2>Latest Proxy Events</h2>
          <span className="section-meta">Showing latest {events.length} events</span>
        </div>

        {events.length === 0 ? (
          <div className="empty-state">
            No proxy events yet. Send traffic to {API_DISPLAY_BASE}/proxy/products/1.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Result</th>
                  <th>Cache Key</th>
                  <th>Latency</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev, idx) => (
                  <tr key={`${ev.ts}-${ev.key}-${idx}`}>
                    <td className="mono">{formatTime(ev.ts)}</td>
                    <td>
                      <span className={`badge ${ev.result === 'HIT' ? 'badge-hit' : 'badge-miss'}`}>
                        {ev.result}
                      </span>
                    </td>
                    <td className="mono">{ev.key}</td>
                    <td className="mono">{Number(ev.latencyMs).toFixed(2)} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
