import express from 'express';
import cors from 'cors';
import { CacheStore } from '../core/index.js';
import { loadConfig } from './config.js';
import { Metrics } from './metrics.js';
import { createApiRouter } from './apiRouter.js';
import { createProxyHandler } from './proxyHandler.js';

/**
 * Builds and returns the configured Express application along with
 * its internal cache, metrics, config, and shutdown helper.
 *
 * @param {object} [overrides]
 */
export function createApp(overrides = {}) {
  const config = loadConfig(overrides);

  const cache = new CacheStore({
    policy: config.policy,
    capacity: config.capacity,
    defaultTtlMs: config.defaultTtlMs,
    maxEntryBytes: config.maxEntryBytes,
    cleanupIntervalMs: config.cleanupIntervalMs,
  });

  const metrics = new Metrics();
  const getUpstreamUrl = () => overrides.upstreamUrl ?? process.env.UPSTREAM_URL ?? config.upstreamUrl;

  const app = express();
  app.use(
    cors({
      origin: config.corsOrigin,
    })
  );

  app.use('/api', createApiRouter({ cache, metrics, getUpstreamUrl }));

  const proxyHandler = createProxyHandler({ cache, metrics, getUpstreamUrl });
  app.use('/proxy', proxyHandler);

  function close() {
    cache.stopCleanup();
  }

  return { app, cache, metrics, config, close };
}
