import WebSocket from 'ws';
import { matchMempoolTx } from './matcher.js';
import type { HitStore, InsertHitInput } from './db.js';
import type { WatchedIndex } from './watched.js';
import type { HitRecord, MempoolTx } from './types.js';
import { kindForRow, outpointId } from './watched.js';
import { config } from './config.js';

export type MempoolRuntime = {
  connected: boolean;
  lastMessageAt: string | null;
  reconnects: number;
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

  runtime: MempoolRuntime = {
    connected: false,
    lastMessageAt: null,
    reconnects: 0,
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
  }

  stop(): void {
    this.stopped = true;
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
      this.socket = null;
      if (!this.stopped) this.scheduleReconnect();
    });
  }

  private scheduleReconnect(): void {
    if (this.stopped) return;
    this.runtime.reconnects += 1;
    const delay = jitteredBackoff(this.reconnectAttempt++);
    this.reconnectTimer = setTimeout(() => this.connect(), delay);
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