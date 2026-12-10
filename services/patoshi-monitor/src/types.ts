export type WatchedOutpoint = {
  h: number;
  v: number;
  tx: string;
  sats: number | null;
  b: boolean;
  o: boolean;
  u: boolean;
  conflict: boolean;
  addr: string | null;
  state: string;
};

export type WatchedCatalog = {
  extractedAt: string;
  snapshotSha256: string | null;
  rowCount: number;
  watchedCount: number;
  meta: Record<string, unknown>;
  watched: WatchedOutpoint[];
};

export type HitKind = 'trusted' | 'divergent';

export type HitStatus = 'mempool' | 'confirmed';

export type HitRecord = {
  id: number;
  outpoint: string;
  coinbase_txid: string;
  vout: number;
  block_height: number;
  spender_txid: string;
  status: HitStatus;
  kind: HitKind;
  sats: number | null;
  addr: string | null;
  first_seen_at: string;
  confirmed_at: string | null;
  confirm_block_height: number | null;
};

export type MempoolVin = { txid?: string; vout?: number };

export type MempoolTx = {
  txid: string;
  vin?: MempoolVin[];
  vout?: { value?: number }[];
  status?: { confirmed?: boolean; block_height?: number };
};

export type RuntimeStatus = {
  ws_connected: boolean;
  ws_feed_stale: boolean;
  ws_last_message_at: string | null;
  ws_opened_at: string | null;
  ws_reconnects: number;
  ws_stale_reconnects: number;
  txs_scanned: number;
  watched_outpoints: number;
  snapshot_sha256: string | null;
  mempool_hits: number;
  confirmed_hits: number;
  last_confirm_run_at: string | null;
  last_confirm_checked: number;
  started_at: string;
};