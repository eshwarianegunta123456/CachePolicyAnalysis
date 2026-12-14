import { useState } from 'react';
import { Activity, BarChart3, Layers } from 'lucide-react';
import { API_BASE } from './api.js';
import { LiveDashboard } from './components/LiveDashboard.jsx';
import { ReplayAnalyzer } from './components/ReplayAnalyzer.jsx';

export function App() {
  const [tab, setTab] = useState('dashboard');
  const [status, setStatus] = useState({ connected: false, stats: null });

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
              <span className="mono">{API_BASE}</span>
              {status.stats && (
                <>
                  <span>·</span>
                  <span className="badge badge-policy">{status.stats.policy.toUpperCase()}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Primary">
          <button
            type="button"
            className={`nav-tab ${tab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setTab('dashboard')}
          >
            <Activity size={16} />
            Live Dashboard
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
        {tab === 'dashboard' ? (
          <LiveDashboard onStatusUpdate={setStatus} />
        ) : (
          <ReplayAnalyzer currentCapacity={status.stats?.capacity} />
        )}
      </main>
    </div>
  );
}

export default App;
