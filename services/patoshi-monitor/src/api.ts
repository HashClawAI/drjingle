import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { HitStore } from './db.js';
import type { ConfirmWorker } from './confirm-worker.js';
import type { MempoolClient } from './mempool-client.js';
import type { RuntimeStatus, WatchedCatalog } from './types.js';
import { config } from './config.js';

export type SseHub = {
  clients: Set<ReadableStreamDefaultController<Uint8Array>>;
  broadcast: (event: string, data: unknown) => void;
};

export function createSseHub(): SseHub {
  const clients = new Set<ReadableStreamDefaultController<Uint8Array>>();
  const encoder = new TextEncoder();
  return {
    clients,
    broadcast(event, data) {
      const payload = encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      for (const client of clients) {
        try {
          client.enqueue(payload);
        } catch {
          clients.delete(client);
        }
      }
    },
  };
}

function serializeHit(hit: Awaited<ReturnType<HitStore['listHits']>>[number]) {
  return {
    id: hit.id,
    outpoint: hit.outpoint,
    coinbase_txid: hit.coinbase_txid,
    vout: hit.vout,
    block_height: hit.block_height,
    spender_txid: hit.spender_txid,
    status: hit.status,
    kind: hit.kind,
    sats: hit.sats,
    addr: hit.addr,
    first_seen_at: hit.first_seen_at,
    confirmed_at: hit.confirmed_at,
    confirm_block_height: hit.confirm_block_height,
    kind_label: hit.kind === 'trusted' ? 'trusted' : 'divergent',
  };
}

export function buildStatus(
  catalog: WatchedCatalog,
  mempool: MempoolClient,
  confirm: ConfirmWorker,
  counts: { mempool: number; confirmed: number },
): RuntimeStatus {
  const ws_feed_stale = mempool.isFeedStale();
  return {
    ws_connected: mempool.runtime.connected,
    ws_feed_stale,
    ws_last_message_at: mempool.runtime.lastMessageAt,
    ws_opened_at: mempool.runtime.openedAt,
    ws_reconnects: mempool.runtime.reconnects,
    ws_stale_reconnects: mempool.runtime.staleReconnects,
    txs_scanned: mempool.runtime.txsScanned,
    watched_outpoints: catalog.watchedCount,
    snapshot_sha256: catalog.snapshotSha256,
    mempool_hits: counts.mempool,
    confirmed_hits: counts.confirmed,
    last_confirm_run_at: confirm.runtime.lastRunAt,
    last_confirm_checked: confirm.runtime.lastChecked,
    started_at: process.env.STARTED_AT ?? new Date().toISOString(),
  };
}

export function createApp(deps: {
  store: HitStore;
  catalog: WatchedCatalog;
  mempool: MempoolClient;
  confirm: ConfirmWorker;
  sse: SseHub;
  startedAt: string;
}) {
  const app = new Hono();
  process.env.STARTED_AT = deps.startedAt;

  app.use(
    '*',
    cors({
      origin: (origin) => {
        if (!origin) return '*';
        return config.corsOrigins.includes(origin) ? origin : '';
      },
      allowMethods: ['GET', 'HEAD', 'OPTIONS'],
      maxAge: 86400,
    }),
  );

  app.get('/health', async (c) => c.json({ ok: true }));

  app.get('/api/status', async (c) => {
    const counts = await deps.store.counts();
    return c.json(buildStatus(deps.catalog, deps.mempool, deps.confirm, counts));
  });

  app.get('/api/hits', async (c) => {
    const status = c.req.query('status') ?? 'all';
    const limit = Math.min(500, Math.max(1, Number(c.req.query('limit') ?? 100)));
    const since = c.req.query('since') ?? undefined;
    if (!['all', 'mempool', 'confirmed'].includes(status)) {
      return c.json({ error: 'invalid status' }, 400);
    }
    const hits = await deps.store.listHits({
      status: status as 'all' | 'mempool' | 'confirmed',
      limit,
      since,
    });
    return c.json({
      hits: hits.map(serializeHit),
      count: hits.length,
    });
  });

  app.get('/api/events', (c) => {
    const encoder = new TextEncoder();
    let controllerRef: ReadableStreamDefaultController<Uint8Array> | null = null;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controllerRef = controller;
        deps.sse.clients.add(controller);
        controller.enqueue(encoder.encode(`event: hello\ndata: ${JSON.stringify({ ok: true })}\n\n`));
      },
      cancel() {
        if (controllerRef) deps.sse.clients.delete(controllerRef);
      },
    });
    const headers: Record<string, string> = {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
    };
    const origin = c.req.header('origin');
    if (origin && config.corsOrigins.includes(origin)) {
      headers['access-control-allow-origin'] = origin;
      headers.vary = 'Origin';
    }
    return new Response(stream, { headers });
  });

  return app;
}