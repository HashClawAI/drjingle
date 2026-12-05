import fs from 'node:fs';
import type { HitKind, WatchedCatalog, WatchedOutpoint } from './types.js';

export type WatchedIndex = {
  catalog: WatchedCatalog;
  byOutpoint: Map<string, WatchedOutpoint>;
};

export function loadWatchedCatalog(filePath: string): WatchedIndex {
  const raw = fs.readFileSync(filePath, 'utf8');
  const catalog = JSON.parse(raw) as WatchedCatalog;
  const byOutpoint = new Map<string, WatchedOutpoint>();
  for (const row of catalog.watched) {
    byOutpoint.set(`${row.tx}:${row.v}`, row);
  }
  return { catalog, byOutpoint };
}

export function kindForRow(row: WatchedOutpoint): HitKind {
  return row.b && row.u && !row.conflict ? 'trusted' : 'divergent';
}

export function outpointId(row: WatchedOutpoint): string {
  return `${row.tx}:${row.v}`;
}