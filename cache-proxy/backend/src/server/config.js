import { normalizePolicyName } from '../core/index.js';

function parsePositiveInt(raw, fallback, name) {
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new RangeError(`${name} must be a positive integer, received: ${raw}`);
  }
  return parsed;
}

function parseNonNegativeInt(raw, fallback, name) {
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new RangeError(`${name} must be a non-negative integer, received: ${raw}`);
  }
  return parsed;
}

/**
 * Loads server configuration from environment variables with optional overrides.
 * @param {object} [overrides]
 */
export function loadConfig(overrides = {}) {
  const port = overrides.port ?? parseNonNegativeInt(process.env.PORT, 3000, 'PORT');
  const upstreamUrl = overrides.upstreamUrl ?? process.env.UPSTREAM_URL ?? 'http://localhost:4000';
  const capacity = overrides.capacity ?? parsePositiveInt(process.env.CAPACITY, 100, 'CAPACITY');
  const policy = normalizePolicyName(overrides.policy ?? process.env.POLICY ?? 'lru');
  const defaultTtlMs =
    overrides.defaultTtlMs ??
    parseNonNegativeInt(process.env.DEFAULT_TTL_MS, 0, 'DEFAULT_TTL_MS');
  const corsOrigin = overrides.corsOrigin ?? process.env.CORS_ORIGIN ?? 'http://localhost:5173';
  const cleanupIntervalMs =
    overrides.cleanupIntervalMs ??
    parseNonNegativeInt(process.env.CLEANUP_INTERVAL_MS, 5000, 'CLEANUP_INTERVAL_MS');

  return {
    port,
    upstreamUrl,
    capacity,
    policy,
    defaultTtlMs: defaultTtlMs > 0 ? defaultTtlMs : null,
    corsOrigin,
    cleanupIntervalMs,
  };
}
