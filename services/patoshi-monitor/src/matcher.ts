import type { HitKind, MempoolTx, WatchedOutpoint } from './types.js';
import { kindForRow, outpointId } from './watched.js';

export type MatchResult = {
  outpoint: string;
  row: WatchedOutpoint;
  kind: HitKind;
};

export function matchMempoolTx(
  tx: MempoolTx,
  watched: Map<string, WatchedOutpoint>,
): MatchResult[] {
  if (!tx?.txid || tx.status?.confirmed) return [];
  const hits: MatchResult[] = [];
  const seen = new Set<string>();
  for (const vin of tx.vin ?? []) {
    if (vin.txid == null || vin.vout == null) continue;
    const key = `${vin.txid}:${vin.vout}`;
    const row = watched.get(key);
    if (!row || seen.has(key)) continue;
    seen.add(key);
    hits.push({ outpoint: outpointId(row), row, kind: kindForRow(row) });
  }
  return hits;
}