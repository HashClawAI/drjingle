import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteHitStore } from '../src/db.js';

describe('confirm status update', () => {
  it('marks a mempool hit confirmed with block height', async () => {
    const dbPath = path.join(os.tmpdir(), `patoshi-test-${Date.now()}.sqlite`);
    const store = new SqliteHitStore(dbPath);
    const saved = await store.insertMempoolHit({
      outpoint: 'tx:0',
      coinbase_txid: 'tx',
      vout: 0,
      block_height: 1,
      spender_txid: 'spend',
      kind: 'trusted',
      sats: 50,
      addr: null,
      first_seen_at: new Date().toISOString(),
    });
    assert.ok(saved);
    const updated = await store.markConfirmed(saved!.id, 850_000, '2026-01-01T00:00:00.000Z');
    assert.equal(updated?.status, 'confirmed');
    assert.equal(updated?.confirm_block_height, 850_000);
    const counts = await store.counts();
    assert.equal(counts.mempool, 0);
    assert.equal(counts.confirmed, 1);
    await store.close();
    fs.unlinkSync(dbPath);
  });

  it('deduplicates identical outpoint and spender pairs', async () => {
    const dbPath = path.join(os.tmpdir(), `patoshi-test-dedup-${Date.now()}.sqlite`);
    const store = new SqliteHitStore(dbPath);
    const input = {
      outpoint: 'tx:1',
      coinbase_txid: 'tx',
      vout: 1,
      block_height: 2,
      spender_txid: 'spend2',
      kind: 'trusted',
      sats: 50,
      addr: null,
      first_seen_at: new Date().toISOString(),
    };
    const first = await store.insertMempoolHit(input);
    const second = await store.insertMempoolHit(input);
    assert.ok(first);
    assert.equal(second?.id, first?.id);
    const counts = await store.counts();
    assert.equal(counts.mempool, 1);
    await store.close();
    fs.unlinkSync(dbPath);
  });
});