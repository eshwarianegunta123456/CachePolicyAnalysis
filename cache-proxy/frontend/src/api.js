const DEFAULT_API_BASE =
  import.meta.env.DEV && typeof window !== 'undefined' && window.location.port === '5173'
    ? 'http://localhost:3000'
    : '';
const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE).replace(/\/$/, '');
const API_DISPLAY_BASE =
  API_BASE || (typeof window !== 'undefined' ? window.location.origin : '');

async function requestJson(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export function fetchHealth() {
  return requestJson('/api/health');
}

export function fetchStats() {
  return requestJson('/api/stats');
}

export function fetchEvents(limit = 30) {
  return requestJson(`/api/events?limit=${limit}`);
}

export function updatePolicy(policy) {
  return requestJson('/api/policy', {
    method: 'POST',
    body: JSON.stringify({ policy }),
  });
}

export function updateCapacity(capacity) {
  return requestJson('/api/capacity', {
    method: 'POST',
    body: JSON.stringify({ capacity }),
  });
}

export function clearCache(resetStats = false) {
  return requestJson('/api/cache/clear', {
    method: 'POST',
    body: JSON.stringify({ resetStats }),
  });
}

export function runReplay(capacity) {
  const payload = capacity !== undefined && capacity !== '' ? { capacity: Number(capacity) } : {};
  return requestJson('/api/replay', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchLoadTestStatus() {
  return requestJson('/api/load-test');
}

export function startLoadTest(config) {
  return requestJson('/api/load-test', {
    method: 'POST',
    body: JSON.stringify(config),
  });
}

export function stopLoadTest() {
  return requestJson('/api/load-test/stop', {
    method: 'POST',
  });
}

/**
 * Sends a live HTTP request through the caching proxy backend (/proxy/*)
 * and captures status, X-Cache header, response headers, body, and latency.
 */
export async function sendProxyRequest(proxyPath, method = 'GET') {
  const normalizedPath = proxyPath.startsWith('/') ? proxyPath : `/${proxyPath}`;
  const url = `${API_BASE}${normalizedPath}`;
  const startMs = performance.now();

  const res = await fetch(url, { method });
  const rawText = await res.text();
  const latencyMs = Math.round((performance.now() - startMs) * 100) / 100;

  let parsedBody = rawText;
  let isJson = false;
  try {
    parsedBody = JSON.parse(rawText);
    isJson = true;
  } catch {
    // Keep plain text fallback
  }

  const headers = {};
  res.headers.forEach((value, key) => {
    headers[key] = value;
  });

  const xCache = (res.headers.get('x-cache') || 'MISS').toUpperCase();

  return {
    ts: Date.now(),
    method: method.toUpperCase(),
    path: normalizedPath,
    url,
    status: res.status,
    statusText: res.statusText,
    xCache,
    latencyMs,
    headers,
    body: parsedBody,
    isJson,
  };
}

export { API_BASE, API_DISPLAY_BASE };
