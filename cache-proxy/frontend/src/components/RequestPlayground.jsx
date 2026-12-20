import { useState } from 'react';
import { Send, RotateCcw, Loader2 } from 'lucide-react';
import { API_BASE, API_DISPLAY_BASE, sendProxyRequest } from '../api.js';

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function RequestPlayground({ onActivity }) {
  const [method, setMethod] = useState('GET');
  const [endpoint, setEndpoint] = useState('products');
  const [productId, setProductId] = useState('1');
  const [city, setCity] = useState('Seattle');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [latestResponse, setLatestResponse] = useState(null);
  const [lastTargetPath, setLastTargetPath] = useState('');
  const [history, setHistory] = useState([]);

  function buildTargetPath() {
    if (endpoint === 'products') {
      const idNum = Number(productId);
      if (!Number.isInteger(idNum) || idNum < 1 || idNum > 5000) {
        throw new Error('Product ID must be an integer between 1 and 5000.');
      }
      return `/proxy/products/${idNum}`;
    }

    const trimmedCity = city.trim();
    if (!trimmedCity) {
      throw new Error('City name cannot be empty.');
    }
    return `/proxy/weather?city=${encodeURIComponent(trimmedCity)}`;
  }

  async function executeRequest(targetPath) {
    setError('');
    setLoading(true);
    try {
      const res = await sendProxyRequest(targetPath, method);
      setLatestResponse(res);
      setLastTargetPath(targetPath);
      setHistory((prev) => [res, ...prev.slice(0, 49)]);
      onActivity?.();
    } catch (err) {
      setError(err.message || 'Failed to reach proxy backend.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      const path = buildTargetPath();
      await executeRequest(path);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRepeat() {
    if (!lastTargetPath) return;
    await executeRequest(lastTargetPath);
  }

  let previewPath = '';
  try {
    previewPath =
      endpoint === 'products'
        ? `/proxy/products/${productId || '1'}`
        : `/proxy/weather?city=${encodeURIComponent(city.trim() || 'Seattle')}`;
  } catch {
    previewPath = '/proxy/products/1';
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: '20px' }}>
        <div className="section-header">
          <div>
            <h2>Request Playground</h2>
            <span className="section-meta">
              Send live GET requests through the proxy on {API_DISPLAY_BASE} and inspect MISS vs HIT latency.
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="pg-method">HTTP Method</label>
              <select
                id="pg-method"
                className="select"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                disabled={loading}
              >
                <option value="GET">GET</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="pg-endpoint">Endpoint</label>
              <select
                id="pg-endpoint"
                className="select"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                disabled={loading}
              >
                <option value="products">Products (/proxy/products/:id)</option>
                <option value="weather">Weather (/proxy/weather?city=...)</option>
              </select>
            </div>

            {endpoint === 'products' ? (
              <div className="field">
                <label htmlFor="pg-product-id">Product ID (1–5000)</label>
                <input
                  id="pg-product-id"
                  className="input"
                  type="number"
                  min="1"
                  max="5000"
                  step="1"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  disabled={loading}
                />
              </div>
            ) : (
              <div className="field">
                <label htmlFor="pg-city">City</label>
                <input
                  id="pg-city"
                  className="input"
                  type="text"
                  placeholder="e.g. Seattle"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  disabled={loading}
                />
              </div>
            )}
          </div>

          <div className="url-preview mono">
            {method} {API_BASE}
            {previewPath}
          </div>

          <div className="controls-group">
            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
              {loading ? 'Sending…' : 'Send Request'}
            </button>

            <button
              className="btn btn-secondary"
              type="button"
              onClick={handleRepeat}
              disabled={loading || !lastTargetPath}
            >
              <RotateCcw size={15} />
              Send Same Request Again
            </button>
          </div>
        </form>
      </div>

      {error && <div className="banner banner-error">{error}</div>}

      {!latestResponse ? (
        <div className="card empty-state" style={{ marginBottom: '20px' }}>
          Click <strong>Send Request</strong> to fetch from the upstream through the proxy, then click{' '}
          <strong>Send Same Request Again</strong> to observe an instant <code>X-Cache: HIT</code>.
        </div>
      ) : (
        <div className="two-col-grid">
          <div className="card">
            <div className="section-header">
              <h2>Response Body</h2>
              <div className="controls-group" style={{ gap: '8px' }}>
                <span
                  className={`badge ${
                    latestResponse.status >= 200 && latestResponse.status < 300
                      ? 'badge-hit'
                      : 'badge-miss'
                  }`}
                >
                  HTTP {latestResponse.status} {latestResponse.statusText}
                </span>
                <span
                  className={`badge ${
                    latestResponse.xCache === 'HIT' ? 'badge-hit' : 'badge-miss'
                  }`}
                >
                  X-Cache: {latestResponse.xCache}
                </span>
                <span className="badge badge-neutral mono">
                  {latestResponse.latencyMs.toFixed(2)} ms
                </span>
              </div>
            </div>

            <pre className="json-viewer mono">
              {latestResponse.isJson
                ? JSON.stringify(latestResponse.body, null, 2)
                : String(latestResponse.body)}
            </pre>
          </div>

          <div className="card">
            <div className="section-header">
              <h2>Response Headers</h2>
              <span className="section-meta">
                {Object.keys(latestResponse.headers).length} headers
              </span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Header</th>
                    <th>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(latestResponse.headers).map(([name, val]) => (
                    <tr key={name}>
                      <td className="mono" style={{ fontWeight: 600 }}>
                        {name}
                      </td>
                      <td className="mono" style={{ wordBreak: 'break-all' }}>
                        {name.toLowerCase() === 'x-cache' ? (
                          <span
                            className={`badge ${
                              String(val).toUpperCase() === 'HIT' ? 'badge-hit' : 'badge-miss'
                            }`}
                          >
                            {val}
                          </span>
                        ) : (
                          val
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="section-header">
          <h2>Request History</h2>
          <span className="section-meta">{history.length} requests sent in this session</span>
        </div>

        {history.length === 0 ? (
          <div className="empty-state">No playground requests sent yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Endpoint</th>
                  <th>Status</th>
                  <th>Cache Result</th>
                  <th>Latency</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item, idx) => (
                  <tr key={`${item.ts}-${idx}`}>
                    <td className="mono">{formatTime(item.ts)}</td>
                    <td className="mono">
                      {item.method} {item.path}
                    </td>
                    <td className="mono">{item.status}</td>
                    <td>
                      <span
                        className={`badge ${item.xCache === 'HIT' ? 'badge-hit' : 'badge-miss'}`}
                      >
                        {item.xCache}
                      </span>
                    </td>
                    <td className="mono">{item.latencyMs.toFixed(2)} ms</td>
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
