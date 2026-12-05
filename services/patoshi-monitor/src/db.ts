import Database from 'better-sqlite3';
import pg from 'pg';
import type { HitRecord, HitStatus } from './types.js';
import { config } from './config.js';

export type InsertHitInput = {
  outpoint: string;
  coinbase_txid: string;
  vout: number;
  block_height: number;
  spender_txid: string;
  kind: string;
  sats: number | null;
  addr: string | null;
  first_seen_at: string;
};

export type HitStore = {
  insertMempoolHit(input: InsertHitInput): Promise<HitRecord | null>;
  listHits(options?: { status?: HitStatus | 'all'; limit?: number; since?: string }): Promise<HitRecord[]>;
  listMempoolHitsForConfirm(limit: number): Promise<HitRecord[]>;
  markConfirmed(
    id: number,
    confirmBlockHeight: number,
    confirmedAt: string,
  ): Promise<HitRecord | null>;
  counts(): Promise<{ mempool: number; confirmed: number }>;
  close(): Promise<void>;
};

function mapSqliteRow(row: Record<string, unknown>): HitRecord {
  return {
    id: Number(row.id),
    outpoint: String(row.outpoint),
    coinbase_txid: String(row.coinbase_txid),
    vout: Number(row.vout),
    block_height: Number(row.block_height),
    spender_txid: String(row.spender_txid),
    status: row.status as HitStatus,
    kind: row.kind as HitRecord['kind'],
    sats: row.sats == null ? null : Number(row.sats),
    addr: row.addr == null ? null : String(row.addr),
    first_seen_at: String(row.first_seen_at),
    confirmed_at: row.confirmed_at == null ? null : String(row.confirmed_at),
    confirm_block_height:
      row.confirm_block_height == null ? null : Number(row.confirm_block_height),
  };
}

export class SqliteHitStore implements HitStore {
  private db: Database.Database;

  constructor(filePath: string) {
    this.db = new Database(filePath);
    this.db.pragma('journal_mode = WAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS hits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        outpoint TEXT NOT NULL,
        coinbase_txid TEXT NOT NULL,
        vout INTEGER NOT NULL,
        block_height INTEGER NOT NULL,
        spender_txid TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('mempool','confirmed')),
        kind TEXT NOT NULL,
        sats INTEGER,
        addr TEXT,
        first_seen_at TEXT NOT NULL,
        confirmed_at TEXT,
        confirm_block_height INTEGER,
        UNIQUE(outpoint, spender_txid)
      );
      CREATE INDEX IF NOT EXISTS idx_hits_status_first_seen ON hits(status, first_seen_at DESC);
    `);
  }

  async insertMempoolHit(input: InsertHitInput): Promise<HitRecord | null> {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO hits (
        outpoint, coinbase_txid, vout, block_height, spender_txid, status, kind,
        sats, addr, first_seen_at
      ) VALUES (
        @outpoint, @coinbase_txid, @vout, @block_height, @spender_txid, 'mempool', @kind,
        @sats, @addr, @first_seen_at
      )
    `);
    const result = stmt.run(input);
    if (result.changes === 0) {
      const existing = this.db
        .prepare(`SELECT * FROM hits WHERE outpoint = ? AND spender_txid = ?`)
        .get(input.outpoint, input.spender_txid);
      return existing ? mapSqliteRow(existing as Record<string, unknown>) : null;
    }
    const row = this.db.prepare(`SELECT * FROM hits WHERE id = ?`).get(Number(result.lastInsertRowid));
    return row ? mapSqliteRow(row as Record<string, unknown>) : null;
  }

  async listHits(options: { status?: HitStatus | 'all'; limit?: number; since?: string } = {}): Promise<HitRecord[]> {
    const { status = 'all', limit = 100, since } = options;
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (status !== 'all') {
      clauses.push('status = ?');
      params.push(status);
    }
    if (since) {
      clauses.push('first_seen_at >= ?');
      params.push(since);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    params.push(limit);
    const rows = this.db
      .prepare(
        `SELECT * FROM hits ${where} ORDER BY first_seen_at DESC, id DESC LIMIT ?`,
      )
      .all(...params);
    return rows.map((r) => mapSqliteRow(r as Record<string, unknown>));
  }

  async listMempoolHitsForConfirm(limit: number): Promise<HitRecord[]> {
    const rows = this.db
      .prepare(
        `SELECT * FROM hits WHERE status = 'mempool' ORDER BY first_seen_at ASC LIMIT ?`,
      )
      .all(limit);
    return rows.map((r) => mapSqliteRow(r as Record<string, unknown>));
  }

  async markConfirmed(id: number, confirmBlockHeight: number, confirmedAt: string): Promise<HitRecord | null> {
    this.db
      .prepare(
        `UPDATE hits SET status = 'confirmed', confirm_block_height = ?, confirmed_at = ? WHERE id = ? AND status = 'mempool'`,
      )
      .run(confirmBlockHeight, confirmedAt, id);
    const row = this.db.prepare(`SELECT * FROM hits WHERE id = ?`).get(id);
    return row ? mapSqliteRow(row as Record<string, unknown>) : null;
  }

  async counts(): Promise<{ mempool: number; confirmed: number }> {
    const rows = this.db
      .prepare(`SELECT status, COUNT(*) AS c FROM hits GROUP BY status`)
      .all() as { status: string; c: number }[];
    let mempool = 0;
    let confirmed = 0;
    for (const row of rows) {
      if (row.status === 'mempool') mempool = Number(row.c);
      if (row.status === 'confirmed') confirmed = Number(row.c);
    }
    return { mempool, confirmed };
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

export function createSqliteHitStore(filePath: string): SqliteHitStore {
  return new SqliteHitStore(filePath);
}

class PostgresHitStore implements HitStore {
  private pool: pg.Pool;
  private ready: Promise<void>;

  constructor(databaseUrl: string) {
    this.pool = new pg.Pool({ connectionString: databaseUrl });
    this.ready = this.init();
  }

  private async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS hits (
        id SERIAL PRIMARY KEY,
        outpoint TEXT NOT NULL,
        coinbase_txid TEXT NOT NULL,
        vout INTEGER NOT NULL,
        block_height INTEGER NOT NULL,
        spender_txid TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('mempool','confirmed')),
        kind TEXT NOT NULL,
        sats BIGINT,
        addr TEXT,
        first_seen_at TIMESTAMPTZ NOT NULL,
        confirmed_at TIMESTAMPTZ,
        confirm_block_height INTEGER,
        UNIQUE(outpoint, spender_txid)
      );
      CREATE INDEX IF NOT EXISTS idx_hits_status_first_seen ON hits(status, first_seen_at DESC);
    `);
  }

  private async run<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    await this.ready;
    const client = await this.pool.connect();
    try {
      return await fn(client);
    } finally {
      client.release();
    }
  }

  async insertMempoolHit(input: InsertHitInput): Promise<HitRecord | null> {
    return this.run(async (client) => {
      const inserted = await client.query(
        `INSERT INTO hits (
          outpoint, coinbase_txid, vout, block_height, spender_txid, status, kind,
          sats, addr, first_seen_at
        ) VALUES ($1,$2,$3,$4,$5,'mempool',$6,$7,$8,$9)
        ON CONFLICT (outpoint, spender_txid) DO NOTHING
        RETURNING *`,
        [
          input.outpoint,
          input.coinbase_txid,
          input.vout,
          input.block_height,
          input.spender_txid,
          input.kind,
          input.sats,
          input.addr,
          input.first_seen_at,
        ],
      );
      if (inserted.rows[0]) return mapSqliteRow(inserted.rows[0]);
      const existing = await client.query(
        `SELECT * FROM hits WHERE outpoint = $1 AND spender_txid = $2`,
        [input.outpoint, input.spender_txid],
      );
      return existing.rows[0] ? mapSqliteRow(existing.rows[0]) : null;
    });
  }

  async listHits(options: { status?: HitStatus | 'all'; limit?: number; since?: string } = {}): Promise<HitRecord[]> {
    const { status = 'all', limit = 100, since } = options;
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (status !== 'all') {
      params.push(status);
      clauses.push(`status = $${params.length}`);
    }
    if (since) {
      params.push(since);
      clauses.push(`first_seen_at >= $${params.length}`);
    }
    params.push(limit);
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const sql = `SELECT * FROM hits ${where} ORDER BY first_seen_at DESC, id DESC LIMIT $${params.length}`;
    return this.run(async (client) => {
      const { rows } = await client.query(sql, params);
      return rows.map((r) => mapSqliteRow(r));
    });
  }

  async listMempoolHitsForConfirm(limit: number): Promise<HitRecord[]> {
    return this.run(async (client) => {
      const { rows } = await client.query(
        `SELECT * FROM hits WHERE status = 'mempool' ORDER BY first_seen_at ASC LIMIT $1`,
        [limit],
      );
      return rows.map((r) => mapSqliteRow(r));
    });
  }

  async markConfirmed(id: number, confirmBlockHeight: number, confirmedAt: string): Promise<HitRecord | null> {
    return this.run(async (client) => {
      await client.query(
        `UPDATE hits SET status = 'confirmed', confirm_block_height = $1, confirmed_at = $2
         WHERE id = $3 AND status = 'mempool'`,
        [confirmBlockHeight, confirmedAt, id],
      );
      const { rows } = await client.query(`SELECT * FROM hits WHERE id = $1`, [id]);
      return rows[0] ? mapSqliteRow(rows[0]) : null;
    });
  }

  async counts(): Promise<{ mempool: number; confirmed: number }> {
    return this.run(async (client) => {
      const { rows } = await client.query(`SELECT status, COUNT(*)::int AS c FROM hits GROUP BY status`);
      let mempool = 0;
      let confirmed = 0;
      for (const row of rows) {
        if (row.status === 'mempool') mempool = Number(row.c);
        if (row.status === 'confirmed') confirmed = Number(row.c);
      }
      return { mempool, confirmed };
    });
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export function createHitStore(): HitStore {
  if (config.databaseUrl) {
    return new PostgresHitStore(config.databaseUrl);
  }
  return new SqliteHitStore(config.sqlitePath);
}