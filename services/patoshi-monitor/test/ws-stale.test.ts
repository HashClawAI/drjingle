import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { wsFeedIsStale } from '../src/ws-health.js';

describe('wsFeedIsStale', () => {
  const now = Date.parse('2026-12-10T09:00:00.000Z');

  it('flags connected socket with old last message', () => {
    assert.equal(
      wsFeedIsStale(true, '2026-12-10T08:50:00.000Z', null, now, 3 * 60_000, 90_000),
      true,
    );
  });

  it('does not flag fresh messages', () => {
    assert.equal(
      wsFeedIsStale(true, '2026-12-10T08:59:00.000Z', null, now, 3 * 60_000, 90_000),
      false,
    );
  });

  it('uses open grace when no message received yet', () => {
    assert.equal(
      wsFeedIsStale(true, null, '2026-12-10T08:58:00.000Z', now, 3 * 60_000, 90_000),
      true,
    );
  });
});