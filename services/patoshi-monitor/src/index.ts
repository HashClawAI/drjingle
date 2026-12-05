import { serve } from '@hono/node-server';
import { createHitStore } from './db.js';
import { loadWatchedCatalog } from './watched.js';
import { MempoolClient } from './mempool-client.js';
import { ConfirmWorker } from './confirm-worker.js';
import { createApp, createSseHub } from './api.js';
import { config } from './config.js';

const startedAt = new Date().toISOString();

async function main(): Promise<void> {
  const store = createHitStore();
  const watched = loadWatchedCatalog(config.watchedPath);
  const sse = createSseHub();

  const mempool = new MempoolClient(watched, store, {
    onHit: (hit) => sse.broadcast('hit', hit),
  });
  const confirm = new ConfirmWorker(store, {
    onConfirmed: (hit) => sse.broadcast('confirmed', hit),
  });

  mempool.start();
  confirm.start();

  const app = createApp({ store, catalog: watched.catalog, mempool, confirm, sse, startedAt });

  console.log(
    `[patoshi-monitor] watching ${watched.catalog.watchedCount} outpoints (snapshot ${watched.catalog.snapshotSha256 ?? 'n/a'})`,
  );

  const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, () => {
    console.log(`[patoshi-monitor] listening on http://${config.host}:${config.port}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[patoshi-monitor] ${signal}, shutting down`);
    mempool.stop();
    confirm.stop();
    server.close();
    await store.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});