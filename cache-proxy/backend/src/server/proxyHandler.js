import { performance } from 'node:perf_hooks';

const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'content-length',
  'transfer-encoding',
  'keep-alive',
  'upgrade',
  'accept-encoding',
]);

const HOP_BY_HOP_RESPONSE_HEADERS = new Set([
  'transfer-encoding',
  'connection',
  'keep-alive',
  'content-encoding',
  'content-length',
  'x-cache',
]);

/**
 * Sorts query parameters deterministically so equivalent queries share one cache key.
 * @param {string} rawQuery
 * @returns {string}
 */
export function sortQueryString(rawQuery) {
  if (!rawQuery) return '';
  const params = new URLSearchParams(rawQuery);
  const entries = Array.from(params.entries());
  if (entries.length === 0) return '';
  entries.sort((a, b) => {
    if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
    if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
    return 0;
  });
  return new URLSearchParams(entries).toString();
}

/**
 * Builds canonical cache key: METHOD + path + sorted query string.
 * @param {string} method
 * @param {string} originalUrl
 */
export function buildCacheKey(method, originalUrl) {
  const qIndex = originalUrl.indexOf('?');
  const rawPath = qIndex === -1 ? originalUrl : originalUrl.slice(0, qIndex);
  const rawQuery = qIndex === -1 ? '' : originalUrl.slice(qIndex + 1);

  const targetPath = rawPath.replace(/^\/proxy(?=\/|$)/, '') || '/';
  const sortedQuery = sortQueryString(rawQuery);
  const normalizedTarget = sortedQuery ? `${targetPath}?${sortedQuery}` : targetPath;

  return {
    cacheKey: `${method.toUpperCase()} ${normalizedTarget}`,
    targetPath,
    rawQuery,
  };
}

/**
 * Parses upstream Cache-Control header directives.
 * @param {string|undefined} headerValue
 */
export function parseCacheControl(headerValue) {
  if (!headerValue || typeof headerValue !== 'string') {
    return { noStore: false, noCache: false, maxAgeSec: null };
  }

  let noStore = false;
  let noCache = false;
  let maxAgeSec = null;

  for (const rawDirective of headerValue.split(',')) {
    const part = rawDirective.trim().toLowerCase();
    if (!part) continue;
    if (part === 'no-store') {
      noStore = true;
    } else if (part === 'no-cache') {
      noCache = true;
    } else if (part.startsWith('max-age=')) {
      const value = Number(part.slice('max-age='.length).replace(/^"|"$/g, ''));
      if (Number.isFinite(value) && value >= 0) {
        maxAgeSec = value;
      }
    }
  }

  return { noStore, noCache, maxAgeSec };
}

function buildUpstreamUrl(baseUrl, targetPath, rawQuery) {
  const url = new URL(baseUrl);
  const basePath = url.pathname.endsWith('/') ? url.pathname.slice(0, -1) : url.pathname;
  url.pathname = `${basePath}${targetPath === '/' && basePath ? '' : targetPath}`;
  url.search = rawQuery ? `?${rawQuery}` : '';
  return url.toString();
}

async function readRawRequestBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return chunks.length > 0 ? Buffer.concat(chunks) : undefined;
}

function copyRequestHeaders(rawHeaders) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(rawHeaders)) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_REQUEST_HEADERS.has(lower) || value === undefined) continue;
    if (Array.isArray(value)) {
      for (const v of value) headers.append(key, v);
    } else {
      headers.set(key, String(value));
    }
  }
  return headers;
}

function extractResponseHeaders(fetchHeaders) {
  const headers = {};
  for (const [key, value] of fetchHeaders.entries()) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_RESPONSE_HEADERS.has(lower)) continue;
    headers[lower] = value;
  }
  if (typeof fetchHeaders.getSetCookie === 'function') {
    const cookies = fetchHeaders.getSetCookie();
    if (cookies.length > 0) {
      headers['set-cookie'] = cookies;
    }
  }
  return headers;
}

function sendProxyResponse(res, payload, xCacheStatus) {
  for (const [key, value] of Object.entries(payload.headers)) {
    res.setHeader(key, value);
  }
  res.setHeader('X-Cache', xCacheStatus);
  res.status(payload.status).send(payload.body);
}

function getSharedCacheConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

function serializeSharedPayload(payload) {
  return JSON.stringify({
    status: payload.status,
    headers: payload.headers,
    body: Buffer.isBuffer(payload.body)
      ? payload.body.toString('base64')
      : Buffer.from(payload.body ?? '').toString('base64'),
  });
}

function deserializeSharedPayload(serialized) {
  const parsed = JSON.parse(serialized);
  return {
    status: parsed.status,
    headers: parsed.headers,
    body: Buffer.from(parsed.body, 'base64'),
  };
}

async function sharedRedisGet(cacheKey) {
  const config = getSharedCacheConfig();
  if (!config) return undefined;

  try {
    const response = await fetch(config.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(['GET', `smart-cache:${cacheKey}`]),
    });
    if (!response.ok) return undefined;

    const data = await response.json();
    return typeof data.result === 'string'
      ? deserializeSharedPayload(data.result)
      : undefined;
  } catch {
    return undefined;
  }
}

async function sharedRedisSet(cacheKey, payload, ttlMs) {
  const config = getSharedCacheConfig();
  if (!config) return;

  try {
    const command = ['SET', `smart-cache:${cacheKey}`, serializeSharedPayload(payload)];
    if (typeof ttlMs === 'number' && ttlMs > 0) {
      command.push('PX', String(ttlMs));
    }

    await fetch(config.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
    });
  } catch {
    // A shared-cache outage must not break proxy responses.
  }
}

/**
 * Creates the Express handler for ANY /proxy/* requests with caching,
 * Cache-Control compliance, and in-flight request coalescing.
 */
export function createProxyHandler({ cache, metrics, getUpstreamUrl, defaultTtlMs }) {
  // cacheKey -> Promise<{ status, headers, body }>
  const inFlight = new Map();

  async function fetchUpstream(req, targetUrl) {
    metrics.recordUpstreamCall();
    const body = await readRawRequestBody(req);
    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers: copyRequestHeaders(req.headers),
      body,
      redirect: 'manual',
    });

    const responseBuffer = Buffer.from(await upstreamRes.arrayBuffer());
    return {
      status: upstreamRes.status,
      headers: extractResponseHeaders(upstreamRes.headers),
      body: responseBuffer,
    };
  }

  return async function proxyHandler(req, res) {
    const startMs = performance.now();
    const upstreamBase = getUpstreamUrl();

    if (!upstreamBase) {
      res.status(500).json({ error: 'UPSTREAM_URL is not configured' });
      return;
    }

    const method = req.method.toUpperCase();
    const { cacheKey, targetPath, rawQuery } = buildCacheKey(method, req.originalUrl);

    let targetUrl;
    try {
      targetUrl = buildUpstreamUrl(upstreamBase, targetPath, rawQuery);
    } catch {
      res.status(500).json({ error: `Invalid UPSTREAM_URL: ${upstreamBase}` });
      return;
    }

    // Only GET responses are eligible for caching and request coalescing
    if (method === 'GET') {
      const cached = cache.get(cacheKey);
      if (cached) {
        const latencyMs = performance.now() - startMs;
        metrics.recordHit(cacheKey, latencyMs);
        sendProxyResponse(res, cached, 'HIT');
        return;
      }

      const sharedCached = await sharedRedisGet(cacheKey);
      if (sharedCached) {
        cache.set(cacheKey, sharedCached);
        const latencyMs = performance.now() - startMs;
        metrics.recordHit(cacheKey, latencyMs);
        sendProxyResponse(res, sharedCached, 'HIT');
        return;
      }

      let pending = inFlight.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          const result = await fetchUpstream(req, targetUrl);
          if (result.status === 200) {
            const cc = parseCacheControl(result.headers['cache-control']);
            if (!cc.noStore && !cc.noCache) {
              if (!(cc.maxAgeSec === 0 && defaultTtlMs == null)) {
                const ttlMs = cc.maxAgeSec === null
                  ? defaultTtlMs
                  : cc.maxAgeSec > 0
                    ? cc.maxAgeSec * 1000
                    : defaultTtlMs;
                cache.set(cacheKey, result, { ttlMs, sizeBytes: result.body.byteLength });
                await sharedRedisSet(cacheKey, result, ttlMs);
              }
            }
          }
          return result;
        })();

        inFlight.set(cacheKey, pending);
        pending
          .finally(() => {
            if (inFlight.get(cacheKey) === pending) {
              inFlight.delete(cacheKey);
            }
          })
          .catch(() => {});
      }

      try {
        const upstreamResult = await pending;
        const latencyMs = performance.now() - startMs;
        metrics.recordMiss(cacheKey, latencyMs);
        sendProxyResponse(res, upstreamResult, 'MISS');
      } catch (err) {
        res.status(502).json({
          error: 'Upstream request failed',
          detail: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    // Non-GET requests always forward directly to upstream and are never cached
    try {
      const upstreamResult = await fetchUpstream(req, targetUrl);
      const latencyMs = performance.now() - startMs;
      metrics.recordBypass(cacheKey, latencyMs);
      sendProxyResponse(res, upstreamResult, 'MISS');
    } catch (err) {
      res.status(502).json({
        error: 'Upstream request failed',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };
}
