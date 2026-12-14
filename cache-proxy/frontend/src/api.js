const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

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

export { API_BASE };
