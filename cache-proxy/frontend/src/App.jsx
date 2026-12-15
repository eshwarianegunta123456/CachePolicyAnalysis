import { useEffect, useState } from 'react';
import { Activity, BarChart3, Layers, Send, Gauge } from 'lucide-react';
import { API_DISPLAY_BASE, fetchStats } from './api.js';
import { LiveDashboard } from './components/LiveDashboard.jsx';
import { RequestPlayground } from './components/RequestPlayground.jsx';
import { LoadTesting } from './components/LoadTesting.jsx';
import { ReplayAnalyzer } from './components/ReplayAnalyzer.jsx';

export function App() {
  const [tab, setTab] = useState('overview');
  const [status, setStatus] = useState({ connected: false, stats: null });

  async function refreshHeaderStatus() {
    try {
      const nextStats = await fetchStats();
      setStatus({ connected: true, stats: nextStats });
    } catch {
      setStatus({ connected: false, stats: null });
    }
  }

  useEffect(() => {
    refreshHeaderStatus();
  }, [tab]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Layers size={22} />
          </div>
          <div>
            <h1>Smart Caching Proxy</h1>
            <p className="brand-sub">
              <span className={`status-dot ${status.connected ? '' : 'offline'}`} />
              <span>{status.connected ? 'Connected' : 'Connecting…'}</span>
              <span>·</span>
              <span className="mono">{API_DISPLAY_BASE}</span>
              {status.stats && (
                <>
                  <span>·</span>
                  <span className="badge badge-policy">{status.stats.policy.toUpperCase()}</span>
                  <span className="mono">
                    {status.stats.size}/{status.stats.capacity}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Primary">
          <button
            type="button"
            className={`nav-tab ${tab === 'overview' ? 'active' : ''}`}
            onClick={() => setTab('overview')}
          >
            <Activity size={16} />
            Overview
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === 'playground' ? 'active' : ''}`}
            onClick={() => setTab('playground')}
          >
            <Send size={16} />
            Request Playground
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === 'load-testing' ? 'active' : ''}`}
            onClick={() => setTab('load-testing')}
          >
            <Gauge size={16} />
            Load Testing
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === 'replay' ? 'active' : ''}`}
            onClick={() => setTab('replay')}
          >
            <BarChart3 size={16} />
            Replay Analyzer
          </button>
        </nav>
      </header>

      <main>
        {tab === 'overview' && <LiveDashboard onStatusUpdate={setStatus} />}
        {tab === 'playground' && <RequestPlayground onActivity={refreshHeaderStatus} />}
        {tab === 'load-testing' && (
          <LoadTesting onNavigate={setTab} onActivity={refreshHeaderStatus} />
        )}
        {tab === 'replay' && (
          <ReplayAnalyzer
            currentCapacity={status.stats?.capacity}
            onNavigate={setTab}
            onActivity={refreshHeaderStatus}
          />
        )}
      </main>
    </div>
  );
}

export default App;
