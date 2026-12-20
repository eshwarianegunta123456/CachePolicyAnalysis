import http from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';

const PORT = Number(process.env.UPSTREAM_PORT ?? 4000);
const HOST = process.env.UPSTREAM_HOST ?? '127.0.0.1';

const PRODUCTS = [
  { id: 1, name: 'Mechanical Keyboard', category: 'electronics', price: 129.99, inStock: true },
  { id: 2, name: 'Ergonomic Mouse', category: 'electronics', price: 79.5, inStock: true },
  { id: 3, name: '27-inch 4K Monitor', category: 'electronics', price: 399.0, inStock: true },
  { id: 4, name: 'Systems Architecture Handbook', category: 'books', price: 44.0, inStock: true },
  { id: 5, name: 'Distributed Caching Patterns', category: 'books', price: 38.5, inStock: false },
];

let upstreamRequestCount = 0;
const countsByPath = new Map();

function sendJson(res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  const path = url.pathname;

  // Observability endpoint: intentionally does not increment upstreamRequestCount
  if (req.method === 'GET' && path === '/request-count') {
    sendJson(res, 200, {
      count: upstreamRequestCount,
      byPath: Object.fromEntries(countsByPath),
    });
    return;
  }

  upstreamRequestCount++;
  countsByPath.set(path, (countsByPath.get(path) ?? 0) + 1);
  const callNumber = upstreamRequestCount;

  if (req.method === 'GET' && path === '/products') {
    const category = url.searchParams.get('category');
    const items = category
      ? PRODUCTS.filter((p) => p.category.toLowerCase() === category.toLowerCase())
      : PRODUCTS;

    sendJson(res, 200, {
      items,
      total: items.length,
      category: category ?? 'all',
      query: url.search,
      upstreamCallNumber: callNumber,
      generatedAt: new Date().toISOString(),
    });
    return;
  }

  const productMatch = path.match(/^\/products\/([^/]+)$/);
  if (req.method === 'GET' && productMatch) {
    const rawId = productMatch[1];
    const numericId = Number(rawId);
    const product = PRODUCTS.find((p) => p.id === numericId);
    if (!product) {
      sendJson(res, 404, {
        error: `Product ${rawId} not found`,
        upstreamCallNumber: callNumber,
      });
      return;
    }
    sendJson(res, 200, {
      product,
      upstreamCallNumber: callNumber,
      generatedAt: new Date().toISOString(),
    });
    return;
  }

  if (req.method === 'GET' && path === '/slow') {
    await delay(250);
    sendJson(res, 200, {
      ok: true,
      endpoint: '/slow',
      simulatedDelayMs: 250,
      upstreamCallNumber: callNumber,
      generatedAt: new Date().toISOString(),
    });
    return;
  }

  if (req.method === 'GET' && (path === '/ttl' || path === '/short-ttl')) {
    sendJson(
      res,
      200,
      {
        message: 'Short TTL response (max-age=2)',
        upstreamCallNumber: callNumber,
        generatedAt: new Date().toISOString(),
      },
      { 'Cache-Control': 'max-age=2' }
    );
    return;
  }

  sendJson(res, 404, {
    error: `Unknown upstream route: ${req.method} ${path}`,
    upstreamCallNumber: callNumber,
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Mock Upstream Server listening on http://${HOST}:${PORT}`);
});

function shutdown() {
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
