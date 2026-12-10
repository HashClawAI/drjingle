import WebSocket from 'ws';
import { matchMempoolTx } from './matcher.js';
import type { HitStore, InsertHitInput } from './db.js';
import type { WatchedIndex } from './watched.js';
import type { HitRecord, MempoolTx } from './types.js';
import { kindForRow, outpointId } from './watched.js';
import { config } from './config.js';
import { wsFeedIsStale } from './ws-health.js';

export type MempoolRuntime = {
  connected: boolean;
  openedAt: string | null;
  lastMessageAt: string | null;
  reconnects: number;
  staleReconnects: number;
  txsScanned: number;
};

export type MempoolCallbacks = {
  onHit?: (hit: HitRecord) => void;
};

function jitteredBackoff(attempt: number): number {
  const base = Math.min(60_000, 1000 * 2 ** Math.min(attempt, 6));
  return base + Math.floor(Math.random() * 500);
}

export class MempoolClient {
  private socket: WebSocket | null = null;
  private stopped = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private healthTimer: ReturnType<typeof setInterval> | null = null;

  runtime: MempoolRuntime = {
    connected: false,
    openedAt: null,
    lastMessageAt: null,
    reconnects: 0,
    staleReconnects: 0,
    txsScanned: 0,
  };

  constructor(
    private watched: WatchedIndex,
    private store: HitStore,
    private callbacks: MempoolCallbacks = {},
  ) {}

  start(): void {
    this.stopped = false;
    this.connect();
    this.healthTimer = setInterval(() => this.checkHealth(), config.wsHealthIntervalMs);
  }

  stop(): void {
    this.stopped = true;
    if (this.healthTimer) clearInterval(this.healthTimer);
    this.healthTimer = null;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    if (this.socket) {
      this.socket.removeAllListeners();
      try {
        this.socket.close();
      } catch {
        /* ignore */
      }
      this.socket = null;
    }
    this.runtime.connected = false;
  }

  isFeedStale(nowMs = Date.now()): boolean {
    return wsFeedIsStale(
      this.runtime.connected,
      this.runtime.lastMessageAt,
      this.runtime.openedAt,
      nowMs,
      config.wsStaleAfterMs,
      config.wsOpenGraceMs,
    );
  }

  private connect(): void {
    if (this.stopped) return;
    try {
      this.socket = new WebSocket(config.mempoolWsUrl);
    } catch (err) {
      console.warn('[mempool-ws] connect failed', err);
      this.scheduleReconnect();
      return;
    }

    const socket = this.socket;
    socket.on('open', () => {
      this.reconnectAttempt = 0;
      this.runtime.connected = true;
      this.runtime.openedAt = new Date().toISOString();
      try {
        socket.send(JSON.stringify({ 'track-mempool': true }));
      } catch (err) {
        console.warn('[mempool-ws] track-mempool send failed', err);
      }
    });

    socket.on('message', (data) => {
      this.runtime.lastMessageAt = new Date().toISOString();
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data)) as Record<string, unknown>;
      } catch {
        return;
      }
      const added = msg['mempool-transactions'] as { added?: MempoolTx[] } | undefined;
      const txs = added?.added;
      if (!txs?.length) return;
      for (const tx of txs) {
        this.runtime.txsScanned += 1;
        void this.handleTx(tx);
      }
    });

    socket.on('error', (err) => {
      console.warn('[mempool-ws] error', err.message);
    });

    socket.on('close', () => {
      this.runtime.connected = false;
      this.runtime.openedAt = null;
      this.socket = null;
      if (!this.stopped) this.scheduleReconnect();
    });
  }

  private checkHealth(): void {
    if (this.stopped) return;
    if (!this.isFeedStale()) return;
    console.warn(
      '[mempool-ws] stale feed (last message %s), forcing reconnect',
      this.runtime.lastMessageAt ?? 'never',
    );
    this.runtime.staleReconnects += 1;
    this.forceReconnect();
  }

  private forceReconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      try {
        this.socket.terminate();
      } catch {
        /* ignore */
      }
      this.socket = null;
    }
    this.runtime.connected = false;
    this.runtime.openedAt = null;
    if (!this.stopped) this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.stopped) return;
    if (this.reconnectTimer) return;
    this.runtime.reconnects += 1;
    const delay = jitteredBackoff(this.reconnectAttempt++);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private async handleTx(tx: MempoolTx): Promise<void> {
    const matches = matchMempoolTx(tx, this.watched.byOutpoint);
    if (!matches.length) return;
    const now = new Date().toISOString();
    for (const match of matches) {
      const input: InsertHitInput = {
        outpoint: match.outpoint,
        coinbase_txid: match.row.tx,
        vout: match.row.v,
        block_height: match.row.h,
        spender_txid: tx.txid,
        kind: kindForRow(match.row),
        sats: match.row.sats,
        addr: match.row.addr,
        first_seen_at: now,
      };
      const saved = await this.store.insertMempoolHit(input);
      if (saved) this.callbacks.onHit?.(saved);
    }
  }
}

export { outpointId };