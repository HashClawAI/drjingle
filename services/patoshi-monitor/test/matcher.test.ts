import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { matchMempoolTx } from '../src/matcher.js';
import type { WatchedOutpoint } from '../src/types.js';

const watchedRow: WatchedOutpoint = {
  h: 1,
  v: 0,
  tx: '0e3e2357e806b6cdb1f70b54c3a3a17b6714ee1f0e68bebb44a74b1efd512098',
  sats: 5_000_000_000,
  b: false,
  o: true,
  u: true,
  conflict: false,
  addr: '12c6DSiU4Rq3P4ZxziKxzrL5LmMBrzjrJX',
  state: 'unspent',
};

describe('matchMempoolTx', () => {
  const watched = new Map([[`${watchedRow.tx}:${watchedRow.v}`, watchedRow]]);

  it('records a hit when a mempool tx spends a watched outpoint', () => {
    const hits = matchMempoolTx(
      {
        txid: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        vin: [{ txid: watchedRow.tx, vout: watchedRow.v }],
        status: { confirmed: false },
      },
      watched,
    );
    assert.equal(hits.length, 1);
    assert.equal(hits[0].outpoint, `${watchedRow.tx}:${watchedRow.v}`);
    assert.equal(hits[0].kind, 'divergent');
  });

  it('ignores unrelated mempool txs', () => {
    const hits = matchMempoolTx(
      {
        txid: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        vin: [{ txid: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc', vout: 0 }],
      },
      watched,
    );
    assert.equal(hits.length, 0);
  });

  it('ignores confirmed txs', () => {
    const hits = matchMempoolTx(
      {
        txid: 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
        vin: [{ txid: watchedRow.tx, vout: watchedRow.v }],
        status: { confirmed: true },
      },
      watched,
    );
    assert.equal(hits.length, 0);
  });
});