// NaraVisi · backend/src/db/index.js
// Fungsi   : Antarmuka basis data (MySQL produksi / SQLite tes): all, get, run, transaction.
// Kebutuhan: semua RF (penyimpanan)
// Terkait  : schema.mysql.sql, schema.sqlite.sql, migrate.js

import { readFileSync } from 'node:fs';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertSchemaReady, migrate } from './migrate.js';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Antarmuka basis data yang dipakai seluruh service:
 *   all(sql, params)  → array baris
 *   get(sql, params)  → satu baris atau undefined
 *   run(sql, params)  → { insertId, changes }
 *   transaction(fn)   → menjalankan fn(tx) dalam satu transaksi
 * Error duplikat (UNIQUE) ditandai err.isDuplicate = true.
 * Query hanya memakai SQL yang kompatibel MySQL & SQLite (placeholder "?").
 */

function normParams(params = []) {
  return params.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v));
}

// ---------------------------------------------------------------------------
// SQLite (node:sqlite, bawaan Node.js ≥ 22.5) — uji otomatis & demo cepat
// ---------------------------------------------------------------------------
export async function createSqliteDb(filename = ':memory:', { setup = true } = {}) {
  const { DatabaseSync } = await import('node:sqlite');
  if (filename !== ':memory:') mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
  const raw = new DatabaseSync(filename);
  raw.exec('PRAGMA foreign_keys = ON;');
  // setup=false (meniru serverless): tanpa CREATE TABLE; pemanggil memeriksa versi skema saja.
  if (setup) raw.exec(readFileSync(path.join(here, 'schema.sqlite.sql'), 'utf8'));

  const wrapError = (err) => {
    if (/UNIQUE constraint failed/i.test(err?.message || '')) err.isDuplicate = true;
    return err;
  };

  const api = {
    driver: 'sqlite',
    async all(sql, params) {
      try {
        return raw.prepare(sql).all(...normParams(params));
      } catch (err) {
        throw wrapError(err);
      }
    },
    async get(sql, params) {
      try {
        return raw.prepare(sql).get(...normParams(params));
      } catch (err) {
        throw wrapError(err);
      }
    },
    async run(sql, params) {
      try {
        const res = raw.prepare(sql).run(...normParams(params));
        return { insertId: Number(res.lastInsertRowid), changes: Number(res.changes) };
      } catch (err) {
        throw wrapError(err);
      }
    },
    async close() {
      raw.close();
    },
  };

  // Satu koneksi: transaksi diantrikan agar tidak saling tumpang tindih.
  let queue = Promise.resolve();
  api.transaction = (fn) => {
    const job = queue.then(async () => {
      raw.exec('BEGIN');
      try {
        const result = await fn(api);
        raw.exec('COMMIT');
        return result;
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      }
    });
    queue = job.catch(() => {});
    return job;
  };
  if (setup) await migrate(api); // berkas SQLite lama: tambah kolom baru
  return api;
}

// ---------------------------------------------------------------------------
// MySQL 8.4 (mysql2) — basis data utama sesuai SRS 2.4
// ---------------------------------------------------------------------------
/** Opsi koneksi mysql2 bersama (pool & koneksi tunggal db:setup). TLS hanya bila DB_SSL=true. */
export function mysqlConnectionOptions(cfg, { withDatabase = true } = {}) {
  return {
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    ...(withDatabase ? { database: cfg.database } : {}),
    ...(cfg.ssl ? { ssl: cfg.ssl } : {}),
    // MySQL online gratis (TiDB Serverless/Aiven) bisa lambat menjawab koneksi pertama & memutus koneksi menganggur.
    connectTimeout: 20000,
    enableKeepAlive: true,
    dateStrings: true, // DATE/DATETIME dikembalikan sebagai string, sama seperti SQLite
    timezone: 'Z',
    decimalNumbers: true,
    charset: 'utf8mb4',
  };
}

export async function createMysqlDb(cfg) {
  const mysql = (await import('mysql2/promise')).default;
  const pool = mysql.createPool({
    ...mysqlConnectionOptions(cfg),
    // Serverless: pool kecil (DB_POOL_SIZE, bawaan 3) dipakai ulang antar-invokasi selama instance hidup.
    connectionLimit: cfg.poolSize ?? 10,
    maxIdle: Math.min(2, cfg.poolSize ?? 10),
    idleTimeout: 60000, // tutup koneksi menganggur sebelum diputus server
  });

  const wrapError = (err) => {
    if (err?.code === 'ER_DUP_ENTRY') err.isDuplicate = true;
    return err;
  };

  const make = (conn) => ({
    driver: 'mysql',
    async all(sql, params) {
      try {
        const [rows] = await conn.query(sql, normParams(params));
        return rows;
      } catch (err) {
        throw wrapError(err);
      }
    },
    async get(sql, params) {
      const rows = await this.all(sql, params);
      return rows[0];
    },
    async run(sql, params) {
      try {
        const [res] = await conn.query(sql, normParams(params));
        return { insertId: res.insertId, changes: res.affectedRows };
      } catch (err) {
        throw wrapError(err);
      }
    },
  });

  const api = make(pool);
  api.transaction = async (fn) => {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await fn(make(conn));
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  };
  api.close = () => pool.end();
  return api;
}

/** Pernyataan SQL di schema.mysql.sql, satu per elemen, tanpa baris komentar. */
export function mysqlSchemaStatements(sql = mysqlSchemaSql()) {
  return sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Basis data MySQL kosong (deploy pertama ke MySQL online) → buat semua tabel dari schema.mysql.sql.
 * Semua pernyataan memakai CREATE TABLE IF NOT EXISTS, jadi aman dijalankan ulang dan tidak menyentuh data.
 * Mengembalikan jumlah pernyataan yang dijalankan (0 bila tabel `users` sudah ada).
 */
export async function ensureMysqlSchema(db) {
  const rows = await db.all(
    "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'",
  );
  if (rows.length) return 0;
  const statements = mysqlSchemaStatements();
  for (const sql of statements) await db.run(sql);
  return statements.length;
}

/** Database belum ada (mis. TiDB Cloud baru) → CREATE DATABASE IF NOT EXISTS lewat koneksi tanpa nama database. */
async function createMysqlDatabase(cfg) {
  const mysql = (await import('mysql2/promise')).default;
  const conn = await mysql.createConnection(mysqlConnectionOptions(cfg, { withDatabase: false }));
  try {
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${cfg.database.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally {
    await conn.end();
  }
}

export async function createDb(dbConfig) {
  if (dbConfig.driver === 'sqlite') {
    if (dbConfig.migrateOnStart !== false) return createSqliteDb(dbConfig.sqlitePath);
    // Serverless (VERCEL=1, uji lokal): sama dengan MySQL — skema tidak dibuat saat cold start.
    const db = await createSqliteDb(dbConfig.sqlitePath, { setup: false });
    try {
      await assertSchemaReady(db);
    } catch (err) {
      await db.close().catch(() => {});
      throw err;
    }
    return db;
  }
  if (dbConfig.driver === 'mysql') {
    let db = await createMysqlDb(dbConfig);
    if (dbConfig.migrateOnStart === false) {
      // Serverless (Vercel): tanpa CREATE/ALTER saat cold start. Skema dibuat sekali dengan `npm run db:migrate`.
      try {
        await assertSchemaReady(db);
      } catch (err) {
        await db.close().catch(() => {});
        throw err;
      }
      return db;
    }
    if (dbConfig.autoSetup) {
      try {
        await db.get('SELECT 1 AS ok');
      } catch (err) {
        if (err?.code !== 'ER_BAD_DB_ERROR') throw err;
        await db.close();
        await createMysqlDatabase(dbConfig);
        console.log(`✔ Database "${dbConfig.database}" dibuat.`);
        db = await createMysqlDb(dbConfig);
      }
      const made = await ensureMysqlSchema(db);
      if (made) console.log(`✔ Skema MySQL dibuat otomatis (${made} tabel).`);
    }
    const added = await migrate(db); // MySQL lama: tambah kolom baru (boleh NULL), data tetap
    if (added.length) console.log(`✔ Migrasi: kolom ${added.join(', ')} ditambahkan.`);
    return db;
  }
  throw new Error(`DB_DRIVER tidak dikenal: ${dbConfig.driver} (pilih mysql atau sqlite)`);
}

export function mysqlSchemaSql() {
  return readFileSync(path.join(here, 'schema.mysql.sql'), 'utf8');
}
