import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { matchMempoolTx } from '../src/matcher.js';
import { SqliteHitStore } from '../src/db.js';
import type { WatchedOutpoint } from '../src/types.js';
import { kindForRow, outpointId } from '../src/watched.js';

describe('mempool hit pipeline', () => {
  it('persists a matching mempool tx and ignores a non-match', async () => {
    const row: WatchedOutpoint = {
      h: 2,
      v: 0,
      tx: '1111111111111111111111111111111111111111111111111111111111111111',
      sats: 50,
      b: true,
      u: true,
      conflict: false,
      addr: null,
      state: 'unspent',
    };
    const watched = new Map([[outpointId(row), row]]);
    const dbPath = path.join(os.tmpdir(), `patoshi-pipeline-${Date.now()}.sqlite`);
    const store = new SqliteHitStore(dbPath);

    const goodTx = {
      txid: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      vin: [{ txid: row.tx, vout: row.v }],
    };
    const badTx = {
      txid: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      vin: [{ txid: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc', vout: 1 }],
    };

    for (const tx of [goodTx, badTx]) {
      const matches = matchMempoolTx(tx, watched);
      for (const match of matches) {
        await store.insertMempoolHit({
          outpoint: match.outpoint,
          coinbase_txid: match.row.tx,
          vout: match.row.v,
          block_height: match.row.h,
          spender_txid: tx.txid,
          kind: kindForRow(match.row),
          sats: match.row.sats,
          addr: match.row.addr,
          first_seen_at: new Date().toISOString(),
        });
      }
    }

    const hits = await store.listHits();
    assert.equal(hits.length, 1);
    assert.equal(hits[0].spender_txid, goodTx.txid);
    assert.equal(hits[0].kind, 'trusted');
    await store.close();
    fs.unlinkSync(dbPath);
  });
});