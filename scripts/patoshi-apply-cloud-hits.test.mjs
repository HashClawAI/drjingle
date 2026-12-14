import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyHitsToRows, monitorBaseFromSearch } from './patoshi-apply-cloud-hits-lib.mjs';

const row30150 = {
  h: 30150,
  v: 0,
  b: true,
  o: true,
  u: false,
  conflict: false,
  tx: 'd81213c7579c14478b3bd1a9aff83a9e665440045f8ca542a618c4eec2a43539',
  sats: 5_000_000_000,
  state: 'unspent',
  spent_at: '',
  spend_h: '',
  spender: '',
};

describe('patoshiApplyCloudHits', () => {
  it('rebooks a confirmed divergent spend without changing b/u classification', () => {
    const hit = {
      block_height: 30150,
      vout: 0,
      status: 'confirmed',
      kind: 'divergent',
      confirmed_at: '2026-12-05T23:19:06.000Z',
      confirm_block_height: 978939,
      spender_txid: '5dddee8cd4d1994baa42bd534c636a63128ca6825ad2e9f3dad39f18bfa9119d',
    };
    const trustedRow = {
      h: 2,
      v: 0,
      b: true,
      u: true,
      conflict: false,
      state: 'unspent',
      spent_at: '',
      spend_h: '',
    };

    const out = applyHitsToRows([row30150, trustedRow], [hit]);
    const updated = out.find((r) => r.h === 30150);
    assert.equal(updated.state, 'spent');
    assert.equal(updated.spent_at, hit.confirmed_at);
    assert.equal(updated.spend_h, '978939');
    assert.equal(updated.spender, hit.spender_txid);
    assert.equal(updated.b, true);
    assert.equal(updated.u, false);
    assert.equal(out.find((r) => r.h === 2).state, 'unspent');

    const trusted = !!(updated.b && updated.u && !updated.conflict);
    assert.equal(trusted, false, '30150 must remain disputed for spendGroups(false)');
  });

  it('marks mempool hits as pending', () => {
    const out = applyHitsToRows([{ ...row30150 }], [
      { block_height: 30150, vout: 0, status: 'mempool', spender_txid: 'aa'.repeat(32) },
    ]);
    assert.equal(out[0].state, 'pending');
  });

  it('routes only the default worker on loopback through the preview proxy', () => {
    const search = '?lang=en&monitor=https%3A%2F%2Fmonitor.drjingle.com';
    assert.equal(monitorBaseFromSearch(search, '127.0.0.1'), '/patoshi-live');
    assert.equal(monitorBaseFromSearch('', 'localhost'), '/patoshi-live');
    assert.equal(monitorBaseFromSearch(search, 'drjingle.com'), 'https://monitor.drjingle.com');
    assert.equal(monitorBaseFromSearch('?monitor=http://localhost:8787', 'localhost'), 'http://localhost:8787');
  });

  it('reads monitor base from query string', () => {
    assert.equal(
      monitorBaseFromSearch('?lang=en&monitor=https://monitor.example.test'),
      'https://monitor.example.test',
    );
  });
});