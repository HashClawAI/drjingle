import { config } from './config.js';

export type EsploraTxStatus = {
  confirmed: boolean;
  block_height?: number;
  block_time?: number;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchTxStatus(txid: string): Promise<EsploraTxStatus | null> {
  const url = `${config.esploraBaseUrl.replace(/\/$/, '')}/tx/${txid}`;
  const res = await fetch(url, {
    headers: { 'user-agent': config.esploraUserAgent, accept: 'application/json' },
  });
  if (res.status === 404) return { confirmed: false };
  if (!res.ok) throw new Error(`Esplora ${res.status} for ${txid}`);
  const body = (await res.json()) as { status?: EsploraTxStatus };
  return body.status ?? { confirmed: false };
}

export async function mapWithRateLimit<T, R>(
  items: T[],
  minDelayMs: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = [];
  for (const item of items) {
    const started = Date.now();
    out.push(await fn(item));
    const elapsed = Date.now() - started;
    if (elapsed < minDelayMs) await sleep(minDelayMs - elapsed);
  }
  return out;
}