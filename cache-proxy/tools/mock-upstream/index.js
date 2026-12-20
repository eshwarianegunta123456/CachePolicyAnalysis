import express from 'express';
import { setTimeout as delay } from 'node:timers/promises';

const PORT = Number(process.env.PORT ?? 4000);
const DELAY_MS = Number(process.env.DELAY_MS ?? 400);

const CATEGORIES = ['electronics', 'books', 'home', 'audio', 'accessories'];
const ADJECTIVES = ['Pro', 'Ultra', 'Compact', 'Wireless', 'Studio', 'Essential', 'Smart', 'Classic'];
const NOUNS = ['Keyboard', 'Monitor', 'Headphones', 'Router', 'Lamp', 'Speaker', 'Hub', 'Webcam'];

let totalUpstreamRequests = 0;
const routeCounts = {
  products: 0,
  weather: 0,
};
const startedAt = Date.now();

function buildProduct(id) {
  const category = CATEGORIES[id % CATEGORIES.length];
  const adj = ADJECTIVES[id % ADJECTIVES.length];
  const noun = NOUNS[(id * 3) % NOUNS.length];
  const price = Number((19.99 + ((id * 17) % 380)).toFixed(2));
  return {
    id,
    sku: `SKU-${String(id).padStart(4, '0')}`,
    name: `${adj} ${noun} #${id}`,
    category,
    price,
    inStock: id % 7 !== 0,
    rating: Number((3.5 + ((id % 15) * 0.1)).toFixed(1)),
  };
}

function buildWeather(city) {
  let hash = 0;
  for (let i = 0; i < city.length; i++) {
    hash = (hash * 31 + city.charCodeAt(i)) >>> 0;
  }
  const conditions = ['Sunny', 'Partly Cloudy', 'Clear', 'Light Rain', 'Breezy', 'Overcast'];
  return {
    city,
    temperatureC: 12 + (hash % 22),
    humidityPct: 35 + (hash % 55),
    windKmh: 5 + (hash % 28),
    condition: conditions[hash % conditions.length],
    observedAt: new Date().toISOString(),
  };
}

const app = express();

// Observability endpoint (does not increment upstream request count)
app.get('/_stats', (_req, res) => {
  res.json({
    totalUpstreamRequests,
    routeCounts,
    delayMs: DELAY_MS,
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
  });
});

app.get('/products/:id', async (req, res) => {
  totalUpstreamRequests++;
  routeCounts.products++;

  if (DELAY_MS > 0) {
    await delay(DELAY_MS);
  }

  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 5000) {
    res.status(404).json({
      error: `Product id must be an integer between 1 and 5000, got "${req.params.id}"`,
    });
    return;
  }

  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json({
    ...buildProduct(id),
    upstreamRequestNumber: totalUpstreamRequests,
    fetchedAt: new Date().toISOString(),
  });
});

app.get('/weather', async (req, res) => {
  totalUpstreamRequests++;
  routeCounts.weather++;

  if (DELAY_MS > 0) {
    await delay(DELAY_MS);
  }

  const city = typeof req.query.city === 'string' && req.query.city.trim()
    ? req.query.city.trim()
    : 'San Francisco';

  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json({
    ...buildWeather(city),
    upstreamRequestNumber: totalUpstreamRequests,
  });
});

const server = app.listen(PORT, () => {
  console.log(
    `Mock Upstream (Express) listening on http://localhost:${PORT} (artificial delay=${DELAY_MS}ms)`
  );
});

function shutdown() {
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

export default app;
