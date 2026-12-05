// NaraVisi · backend/src/db/migrate.js
// Fungsi   : Migrasi skema berversi yang aman: dijalankan otomatis setiap start, hanya MENAMBAH (tidak menghapus data),
//            mencatat versi di tabel skema_versi, dan menolak start bila basis data lebih baru dari aplikasi.
// Kebutuhan: RF-10, RF-20 (kolom baru), deploy production (migrasi otomatis saat start), deploy Vercel (v3: status
//            bersama di DB; serverless TIDAK bermigrasi saat cold start — `npm run db:migrate` sekali)
// Terkait  : db/index.js, schema.*.sql, scripts/setup-db.js, scripts/migrate-db.js

/** Versi skema yang dibutuhkan kode ini. Naikkan bersama entri baru di MIGRATIONS (jangan ubah entri lama). */
export const SCHEMA_VERSION = 3;

/**
 * Kolom yang ditambahkan setelah v1.1. Skema baru (schema.*.sql) sudah memuatnya; daftar ini untuk basis data lama.
 * Hanya kolom yang boleh NULL, sehingga data lama tetap sah.
 */
export const ADDED_COLUMNS = [
  // Tahap 1 (ADR-22): jenis gambar dari Gemini & provider yang benar-benar dipakai.
  { table: 'riwayat_deskripsi', column: 'jenis_gambar', mysql: 'VARCHAR(30) NULL', sqlite: 'TEXT NULL' },
  { table: 'riwayat_deskripsi', column: 'provider', mysql: 'VARCHAR(30) NULL', sqlite: 'TEXT NULL' },
  // Tahap 3 (RF-20): kategori alasan laporan yang dipilih pengguna.
  { table: 'laporan_deskripsi', column: 'kategori', mysql: 'VARCHAR(30) NULL', sqlite: 'TEXT NULL' },
];

async function existingColumns(db, table) {
  if (db.driver === 'sqlite') {
    return (await db.all(`PRAGMA table_info(${table})`)).map((r) => r.name);
  }
  const rows = await db.all(
    'SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
    [table],
  );
  return rows.map((r) => r.name);
}

async function addColumns(db) {
  const added = [];
  const cache = new Map();
  for (const { table, column, mysql, sqlite } of ADDED_COLUMNS) {
    if (!cache.has(table)) cache.set(table, await existingColumns(db, table));
    const cols = cache.get(table);
    if (!cols.length || cols.includes(column)) continue;
    try {
      await db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${db.driver === 'sqlite' ? sqlite : mysql}`);
      added.push(`${table}.${column}`);
    } catch (err) {
      // Proses lain baru saja menambah kolom yang sama: aman diabaikan.
      if (!/duplicate column/i.test(String(err?.message)) && err?.code !== 'ER_DUP_FIELDNAME') throw err;
    }
    cols.push(column);
  }
  return added;
}

/** Tabel status bersama (v3). Sama dengan bagian akhir schema.*.sql; CREATE … IF NOT EXISTS → idempoten. */
export const SHARED_STATE_TABLES = {
  sqlite: [
    'CREATE TABLE IF NOT EXISTS batas_login (kunci TEXT PRIMARY KEY, jumlah INTEGER NOT NULL DEFAULT 0, reset_at INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS idx_batas_login_reset ON batas_login (reset_at)',
    'CREATE TABLE IF NOT EXISTS istirahat_provider (kunci TEXT PRIMARY KEY, sampai INTEGER NOT NULL, alasan TEXT NULL)',
    'CREATE TABLE IF NOT EXISTS cache_deskripsi (kunci TEXT PRIMARY KEY, hasil TEXT NOT NULL, kedaluwarsa INTEGER NOT NULL, dipakai INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS idx_cache_dipakai ON cache_deskripsi (dipakai)',
  ],
  mysql: [
    'CREATE TABLE IF NOT EXISTS batas_login (kunci CHAR(64) NOT NULL PRIMARY KEY, jumlah INT NOT NULL DEFAULT 0, reset_at BIGINT NOT NULL, ' +
      'KEY idx_batas_login_reset (reset_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
    'CREATE TABLE IF NOT EXISTS istirahat_provider (kunci VARCHAR(150) NOT NULL PRIMARY KEY, sampai BIGINT NOT NULL, alasan VARCHAR(30) NULL) ' +
      'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
    'CREATE TABLE IF NOT EXISTS cache_deskripsi (kunci VARCHAR(80) NOT NULL PRIMARY KEY, hasil TEXT NOT NULL, kedaluwarsa BIGINT NOT NULL, ' +
      'dipakai BIGINT NOT NULL, KEY idx_cache_dipakai (dipakai)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
  ],
};

async function tableExists(db, table) {
  const rows = db.driver === 'sqlite'
    ? await db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", [table])
    : await db.all('SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [table]);
  return rows.length > 0;
}

/** Membuat tabel status bersama yang belum ada; mengembalikan nama tabel yang benar-benar baru dibuat. */
async function addSharedStateTables(db) {
  const missing = [];
  for (const t of ['batas_login', 'istirahat_provider', 'cache_deskripsi']) if (!(await tableExists(db, t))) missing.push(t);
  for (const sql of SHARED_STATE_TABLES[db.driver === 'sqlite' ? 'sqlite' : 'mysql']) await db.run(sql);
  return missing;
}

/** Urutan migrasi. Setiap `up` harus idempoten dan hanya menambah. */
export const MIGRATIONS = [
  { versi: 1, nama: 'skema dasar v1.1 (schema.*.sql)', up: async () => [] },
  { versi: 2, nama: 'kolom riwayat_deskripsi.jenis_gambar, provider dan laporan_deskripsi.kategori', up: addColumns },
  { versi: 3, nama: 'tabel status bersama serverless: batas_login, istirahat_provider, cache_deskripsi', up: addSharedStateTables },
];

/** Galat: skema basis data belum dimigrasi (serverless tidak bermigrasi sendiri). */
export class SchemaNotReadyError extends Error {
  constructor(current) {
    super(`Skema basis data versi ${current} belum sesuai aplikasi (versi ${SCHEMA_VERSION}). ` +
      'Jalankan sekali: cd backend && npm run db:migrate (dengan koneksi basis data online). Lihat docs/DEPLOY_VERCEL.md.');
    this.name = 'SchemaNotReadyError';
    this.current = current;
  }
}

/**
 * Pemeriksaan HANYA-BACA untuk serverless: tidak membuat tabel apa pun. Versi kurang → SchemaNotReadyError.
 * Satu kueri per cold start.
 */
export async function assertSchemaReady(db) {
  let current = 0;
  try {
    const row = await db.get('SELECT MAX(versi) AS v FROM skema_versi');
    current = Number(row?.v ?? 0);
  } catch {
    current = 0; // tabel skema_versi belum ada
  }
  if (current < SCHEMA_VERSION) throw new SchemaNotReadyError(current);
  if (current > SCHEMA_VERSION) {
    throw new Error(`Skema basis data versi ${current} lebih baru daripada aplikasi (versi ${SCHEMA_VERSION}). Perbarui aplikasi.`);
  }
  return current;
}

async function ensureVersionTable(db) {
  await db.run(
    db.driver === 'sqlite'
      ? 'CREATE TABLE IF NOT EXISTS skema_versi (versi INTEGER PRIMARY KEY, nama TEXT NOT NULL, diterapkan TEXT NOT NULL)'
      : 'CREATE TABLE IF NOT EXISTS skema_versi (versi INT PRIMARY KEY, nama VARCHAR(200) NOT NULL, diterapkan DATETIME NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  );
}

/** Versi skema yang tercatat di basis data (0 = belum ada catatan). */
export async function schemaVersion(db) {
  await ensureVersionTable(db);
  const row = await db.get('SELECT MAX(versi) AS v FROM skema_versi');
  return Number(row?.v ?? 0);
}

/**
 * Menjalankan migrasi yang belum diterapkan, berurutan. Mengembalikan daftar "tabel.kolom" / "tabel" yang baru ditambahkan.
 * Tabel dasar belum ada (db:setup belum dijalankan) → tidak melakukan apa-apa.
 */
export async function migrate(db) {
  if (!(await existingColumns(db, 'users')).length) return [];
  const current = await schemaVersion(db);
  if (current > SCHEMA_VERSION) {
    throw new Error(
      `Skema basis data versi ${current} lebih baru daripada aplikasi (versi ${SCHEMA_VERSION}). ` +
        'Perbarui aplikasi ke versi terbaru; jangan menurunkan versi pada basis data yang sama.',
    );
  }
  const added = [];
  for (const m of MIGRATIONS) {
    if (m.versi <= current) continue;
    added.push(...(await m.up(db)));
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await db.run(
      `${db.driver === 'sqlite' ? 'INSERT OR IGNORE' : 'INSERT IGNORE'} INTO skema_versi (versi, nama, diterapkan) VALUES (?, ?, ?)`,
      [m.versi, m.nama, now],
    );
  }
  return added;
}
