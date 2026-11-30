// Bug B-01: loadConfig(env) membaca variabel angka (PORT, MYSQL_PORT, AI_TIMEOUT_MS, kuota, dll.) dari process.env,
// bukan dari objek env yang diberikan. Akibatnya konfigurasi yang diuji/diberikan (mis. MYSQL_PORT=4000 untuk TiDB Cloud)
// diam-diam diganti nilai bawaan atau nilai proses.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig } from '../src/config.js';

describe('B-01: loadConfig memakai objek env yang diberikan untuk semua angka', () => {
  it('nilai angka diambil dari env argumen, bukan process.env', () => {
    const before = process.env.MYSQL_PORT;
    process.env.MYSQL_PORT = '3307'; // nilai proses tidak boleh dipakai
    try {
      const config = loadConfig({
        NODE_ENV: 'test', PORT: '7860', MYSQL_PORT: '4000', AI_TIMEOUT_MS: '40000', MAX_IMAGE_BYTES: '1048576',
        JWT_EXPIRES_DAYS: '3', FREE_DAILY_QUOTA: '5', FREE_HISTORY_DAYS: '2',
      });
      assert.equal(config.port, 7860);
      assert.equal(config.db.port, 4000);
      assert.equal(config.aiTimeoutMs, 40000);
      assert.equal(config.maxImageBytes, 1048576);
      assert.equal(config.jwtExpiresDays, 3);
      assert.equal(config.freeDailyQuota, 5);
      assert.equal(config.freeHistoryDays, 2);
    } finally {
      if (before === undefined) delete process.env.MYSQL_PORT;
      else process.env.MYSQL_PORT = before;
    }
  });

  it('angka tidak sah di env argumen tetap ditolak dengan nama variabelnya', () => {
    assert.throws(() => loadConfig({ NODE_ENV: 'test', MYSQL_PORT: 'abc' }), /MYSQL_PORT harus bilangan bulat positif/);
  });
});
