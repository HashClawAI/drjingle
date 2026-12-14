/** Shared logic for applying monitor.drjingle.com hits onto dashboard rows. */
export const DEFAULT_MONITOR = 'https://monitor.drjingle.com';

export function monitorBaseForHost(base, hostname) {
  return base === DEFAULT_MONITOR && ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
    ? '/patoshi-live'
    : base;
}

export function monitorBaseFromSearch(search, hostname) {
  const params = new URLSearchParams(search || '');
  return monitorBaseForHost((params.get('monitor') || DEFAULT_MONITOR).replace(/\/$/, ''), hostname);
}

export function applyHitsToRows(rows, hits) {
  if (!Array.isArray(rows) || !Array.isArray(hits) || !hits.length) return rows;
  const next = rows.map((r) => ({ ...r }));
  let changed = false;

  for (const hit of hits) {
    const height = Number(hit.block_height);
    const vout = Number(hit.vout);
    if (!Number.isFinite(height) || !Number.isFinite(vout)) continue;

    const idx = next.findIndex((r) => r.h === height && r.v === vout);
    if (idx < 0) continue;
    const row = next[idx];

    if (hit.status === 'confirmed') {
      const spentAt = hit.confirmed_at != null ? String(hit.confirmed_at) : String(row.spent_at || '');
      const spendH =
        hit.confirm_block_height != null
          ? String(hit.confirm_block_height)
          : String(row.spend_h || '');
      const spender = hit.spender_txid != null ? String(hit.spender_txid) : String(row.spender || '');
      if (
        row.state !== 'spent' ||
        String(row.spent_at || '') !== spentAt ||
        String(row.spend_h || '') !== spendH ||
        String(row.spender || '') !== spender
      ) {
        row.state = 'spent';
        row.spent_at = spentAt;
        row.spend_h = spendH;
        row.spender = spender;
        changed = true;
      }
    } else if (hit.status === 'mempool') {
      const spender = hit.spender_txid != null ? String(hit.spender_txid) : String(row.spender || '');
      if (row.state === 'unspent' || row.state === 'unknown') {
        row.state = 'pending';
        row.spender = spender;
        changed = true;
      } else if (row.state === 'pending' && spender && String(row.spender || '') !== spender) {
        row.spender = spender;
        changed = true;
      }
    }
  }

  return changed ? next : rows;
}

export async function fetchCloudHits(monitorBase, limit = 500) {
  const res = await fetch(`${monitorBase}/api/hits?limit=${limit}`, {
    mode: 'cors',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`hits HTTP ${res.status}`);
  const body = await res.json();
  return body.hits || [];
}

export function installCloudSpendSync({ react, setData, getSearch }, globalRef) {
  const g = globalRef ?? globalThis;
  const monitorBase = monitorBaseFromSearch(getSearch?.() ?? g.location?.search ?? '', g.location?.hostname);

  react.useEffect(() => {
    let stop = false;

    async function sync() {
      if (stop) return;
      try {
        const hits = await fetchCloudHits(monitorBase);
        if (!hits.length || stop) return;
        setData((prev) => {
          const rows = applyHitsToRows(prev.rows, hits);
          if (rows === prev.rows) return prev;
          return { ...prev, rows };
        });
      } catch {
        /* monitor offline */
      }
    }

    sync();
    const timer = setInterval(sync, 60_000);
    let es;
    try {
      es = new EventSource(`${monitorBase}/api/events`);
      es.addEventListener('hit', () => void sync());
      es.addEventListener('confirmed', () => void sync());
    } catch {
      /* optional SSE */
    }

    return () => {
      stop = true;
      clearInterval(timer);
      if (es) es.close();
    };
  }, [monitorBase]);
}