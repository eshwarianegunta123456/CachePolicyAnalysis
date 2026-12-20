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

function parseCorsOrigin(raw) {
  if (!raw || raw === '*') return raw || 'http://localhost:5173';
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length <= 1 ? (parts[0] || 'http://localhost:5173') : parts;
}

function getDefaultCorsOrigin() {
  const vercelHosts = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ].filter(Boolean);

  if (vercelHosts.length === 0) {
    return 'http://localhost:5173';
  }

  const origins = vercelHosts.map((host) => (host.startsWith('http') ? host : `https://${host}`));
  return Array.from(new Set(['http://localhost:5173', ...origins]));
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
    parseNonNegativeInt(
      process.env.DEFAULT_TTL_MS,
      process.env.VERCEL ? 3600000 : 0,
      'DEFAULT_TTL_MS'
    );
  const maxEntryBytes =
    overrides.maxEntryBytes ??
    parseNonNegativeInt(process.env.MAX_ENTRY_BYTES, 0, 'MAX_ENTRY_BYTES');
  const rawCors = overrides.corsOrigin ?? process.env.CORS_ORIGIN ?? getDefaultCorsOrigin();
  const corsOrigin = typeof rawCors === 'string' ? parseCorsOrigin(rawCors) : rawCors;
  const cleanupIntervalMs =
    overrides.cleanupIntervalMs ??
    parseNonNegativeInt(process.env.CLEANUP_INTERVAL_MS, 5000, 'CLEANUP_INTERVAL_MS');

  return {
    port,
    upstreamUrl,
    capacity,
    policy,
    defaultTtlMs: defaultTtlMs > 0 ? defaultTtlMs : null,
    maxEntryBytes: maxEntryBytes > 0 ? maxEntryBytes : null,
    corsOrigin,
    cleanupIntervalMs,
  };
}
