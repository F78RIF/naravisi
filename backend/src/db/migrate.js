// NaraVisi · backend/src/db/migrate.js
// Fungsi   : Migrasi skema berversi yang aman: dijalankan otomatis setiap start, hanya MENAMBAH (tidak menghapus data),
//            mencatat versi di tabel skema_versi, dan menolak start bila basis data lebih baru dari aplikasi.
// Kebutuhan: RF-10, RF-20 (kolom baru), deploy production (migrasi otomatis saat start)
// Terkait  : db/index.js, schema.*.sql, scripts/setup-db.js

/** Versi skema yang dibutuhkan kode ini. Naikkan bersama entri baru di MIGRATIONS (jangan ubah entri lama). */
export const SCHEMA_VERSION = 2;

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

/** Urutan migrasi. Setiap `up` harus idempoten dan hanya menambah. */
export const MIGRATIONS = [
  { versi: 1, nama: 'skema dasar v1.1 (schema.*.sql)', up: async () => [] },
  { versi: 2, nama: 'kolom riwayat_deskripsi.jenis_gambar, provider dan laporan_deskripsi.kategori', up: addColumns },
];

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
 * Menjalankan migrasi yang belum diterapkan, berurutan. Mengembalikan daftar "tabel.kolom" yang baru ditambahkan.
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
