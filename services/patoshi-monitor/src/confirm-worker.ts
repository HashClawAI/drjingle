import type { HitStore } from './db.js';
import { fetchTxStatus, mapWithRateLimit } from './esplora.js';
import { config } from './config.js';
import type { HitRecord } from './types.js';

export type ConfirmRuntime = {
  lastRunAt: string | null;
  lastChecked: number;
  running: boolean;
};

export type ConfirmCallbacks = {
  onConfirmed?: (hit: HitRecord) => void;
};

export class ConfirmWorker {
  private timer: ReturnType<typeof setInterval> | null = null;
  runtime: ConfirmRuntime = { lastRunAt: null, lastChecked: 0, running: false };

  constructor(
    private store: HitStore,
    private callbacks: ConfirmCallbacks = {},
  ) {}

  start(): void {
    void this.runOnce();
    this.timer = setInterval(() => void this.runOnce(), config.confirmIntervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async runOnce(): Promise<number> {
    if (this.runtime.running) return 0;
    this.runtime.running = true;
    let updated = 0;
    try {
      const pending = await this.store.listMempoolHitsForConfirm(config.confirmBatchSize);
      await mapWithRateLimit(pending, config.confirmMinDelayMs, async (hit) => {
        try {
          const status = await fetchTxStatus(hit.spender_txid);
          if (!status?.confirmed) return;
          const blockHeight = status.block_height ?? 0;
          const confirmedAt = status.block_time
            ? new Date(status.block_time * 1000).toISOString()
            : new Date().toISOString();
          const row = await this.store.markConfirmed(hit.id, blockHeight, confirmedAt);
          if (row) {
            updated += 1;
            this.callbacks.onConfirmed?.(row);
          }
        } catch (err) {
          console.warn('[confirm]', hit.spender_txid, err);
        }
      });
      this.runtime.lastRunAt = new Date().toISOString();
      this.runtime.lastChecked = pending.length;
    } finally {
      this.runtime.running = false;
    }
    return updated;
  }
}