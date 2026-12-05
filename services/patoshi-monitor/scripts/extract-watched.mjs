#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const htmlPath = path.join(root, 'public/patoshi/monitor.html');
const outPath = path.join(root, 'services/patoshi-monitor/data/watched-outpoints.json');

const html = fs.readFileSync(htmlPath, 'utf8');
const match = html.match(/id="data-app-reviewed-snapshot">([^<]+)</);
if (!match) {
  console.error('Could not find data-app-reviewed-snapshot in monitor.html');
  process.exit(1);
}

const snap = JSON.parse(match[1]);
const rows = snap.queries?.candidates?.rows ?? [];
const watched = [];

for (const r of rows) {
  if (!r.tx || !(r.h > 0) || r.state === 'spent' || r.state === 'genesis') continue;
  watched.push({
    h: r.h,
    v: r.v,
    tx: r.tx,
    sats: r.sats ?? null,
    b: !!r.b,
    o: !!r.o,
    u: !!r.u,
    conflict: !!r.conflict,
    addr: r.addr || null,
    state: r.state,
  });
}

const payload = {
  extractedAt: new Date().toISOString(),
  snapshotSha256: html.match(/data-app-snapshot-sha256" content="([^"]+)/)?.[1] ?? null,
  rowCount: rows.length,
  watchedCount: watched.length,
  meta: snap.monitorSources?.meta ?? {},
  watched,
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(payload));
console.log(`Wrote ${watched.length} watched outpoints to ${outPath}`);