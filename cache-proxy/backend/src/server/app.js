import express from 'express';
import cors from 'cors';
import { CacheStore } from '../core/index.js';
import { loadConfig } from './config.js';
import { Metrics } from './metrics.js';
import { createApiRouter } from './apiRouter.js';
import { createProxyHandler } from './proxyHandler.js';
import { LoadTestRunner } from './loadTestRunner.js';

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

  let selfPort = config.port;
  const getSelfBaseUrl = () => overrides.selfBaseUrl ?? `http://127.0.0.1:${selfPort}`;
  const loadTestRunner = new LoadTestRunner({ getSelfBaseUrl });

  const app = express();
  app.use(
    cors({
      origin: config.corsOrigin,
      exposedHeaders: ['X-Cache', 'Cache-Control', 'X-Upstream-Header'],
    })
  );

  app.use('/api', createApiRouter({ cache, metrics, getUpstreamUrl, loadTestRunner }));

  const proxyHandler = createProxyHandler({
    cache,
    metrics,
    getUpstreamUrl,
    defaultTtlMs: config.defaultTtlMs,
  });
  app.use('/proxy', proxyHandler);

  function setServerPort(port) {
    selfPort = port;
  }

  function close() {
    loadTestRunner.dispose();
    cache.stopCleanup();
  }

  return { app, cache, metrics, config, loadTestRunner, setServerPort, close };
}
