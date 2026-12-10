import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serviceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseOrigins(raw: string | undefined): string[] {
  const defaults = [
    'https://drjingle.com',
    'https://www.drjingle.com',
    'http://localhost:4321',
    'http://127.0.0.1:4321',
  ];
  if (!raw?.trim()) return defaults;
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

export const config = {
  port: Number(process.env.PORT ?? 8787),
  host: process.env.HOST ?? '0.0.0.0',
  databaseUrl: process.env.DATABASE_URL?.trim() || null,
  sqlitePath: process.env.SQLITE_PATH ?? path.join(serviceRoot, 'data', 'monitor.sqlite'),
  watchedPath:
    process.env.WATCHED_OUTPOINTS_PATH ?? path.join(serviceRoot, 'data', 'watched-outpoints.json'),
  mempoolWsUrl: process.env.MEMPOOL_WS_URL ?? 'wss://mempool.space/api/v1/ws',
  esploraBaseUrl: process.env.ESPLORA_BASE_URL ?? 'https://mempool.space/api',
  confirmIntervalMs: Number(process.env.CONFIRM_INTERVAL_MS ?? 5 * 60 * 1000),
  confirmBatchSize: Number(process.env.CONFIRM_BATCH_SIZE ?? 40),
  confirmMinDelayMs: Number(process.env.CONFIRM_MIN_DELAY_MS ?? 1200),
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  esploraUserAgent: process.env.ESPLORA_USER_AGENT ?? 'drjingle-patoshi-monitor/1.0 (+https://drjingle.com/patoshi/)',
  /** Force WS reconnect when connected but no frames received for this long. */
  wsStaleAfterMs: Number(process.env.WS_STALE_AFTER_MS ?? 3 * 60 * 1000),
  /** If the socket opens but never delivers a message, reconnect after this grace period. */
  wsOpenGraceMs: Number(process.env.WS_OPEN_GRACE_MS ?? 90 * 1000),
  wsHealthIntervalMs: Number(process.env.WS_HEALTH_INTERVAL_MS ?? 30 * 1000),
};