// Tes white box F9 mysqlSslFrom (backend/src/config.js): setiap jalur dasar (V(G) = 10).
// Lihat docs/testing/WHITEBOX_NaraVisi.md bagian F9.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { mysqlSslFrom } from '../src/config.js';

const PEM = '-----BEGIN CERTIFICATE-----\nTUlJQ0FURVNUU0FKQQ==\n-----END CERTIFICATE-----';
const DASAR = { minVersion: 'TLSv1.2', rejectUnauthorized: true };

describe('WB F9 mysqlSslFrom — jalur dasar (V(G) = 10)', () => {
  let dir;
  before(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'nv-wb9-'));
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  it('jalur 1: DB_SSL=false → null (node 1 benar)', () => {
    assert.equal(mysqlSslFrom({ DB_SSL: 'false' }), null);
  });

  it('jalur 2: DB_SSL tidak dikenal → galat (node 2 benar)', () => {
    assert.throws(() => mysqlSslFrom({ DB_SSL: 'ya-dong' }), /DB_SSL harus true atau false/);
  });

  it('jalur 3: TLS tanpa CA & tanpa berkas → TLS dasar (node 3 benar, node 4 salah, node 6 salah)', () => {
    assert.deepEqual(mysqlSslFrom({ DB_SSL: 'true' }), DASAR);
  });

  it('jalur 4: DB_SSL_CA berisi PEM → dipakai; DB_SSL_CA_FILE diabaikan (node 3 salah, node 7 salah)', () => {
    assert.deepEqual(mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA: PEM, DB_SSL_CA_FILE: path.join(dir, 'tidak-ada.pem') }), { ...DASAR, ca: PEM });
  });

  it('jalur 5: DB_SSL_CA_FILE ada berisi PEM → dipakai (node 4 benar, node 5 tanpa galat)', () => {
    const f = path.join(dir, 'ca.pem');
    writeFileSync(f, `${PEM}\r\n`);
    assert.equal(mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA_FILE: f }).ca, PEM);
  });

  it('jalur 6: DB_SSL_CA_FILE tidak ada → galat (node 5 catch)', () => {
    assert.throws(() => mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA_FILE: path.join(dir, 'hilang.pem') }), /DB_SSL_CA_FILE tidak dapat dibaca/);
  });

  it('jalur 7: CA base64 dari PEM → didekode (node 7 benar, node 8 benar, node 9 salah)', () => {
    assert.equal(mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA: Buffer.from(PEM).toString('base64') }).ca, PEM);
  });

  it('jalur 8: CA base64 yang BUKAN PEM → galat (node 8 benar, node 9 benar)', () => {
    assert.throws(() => mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA: Buffer.from('abc').toString('base64') }), /bukan sertifikat PEM/);
  });

  it('jalur 9: CA berkarakter non-base64 → galat (node 8 salah, node 9 benar)', () => {
    assert.throws(() => mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA: 'sertifikat?!' }), /bukan sertifikat PEM/);
  });

  it('jalur 10: berkas CA kosong → TLS dasar tanpa ca (node 4 benar, node 6 salah)', () => {
    const f = path.join(dir, 'kosong.pem');
    writeFileSync(f, '  \n');
    assert.deepEqual(mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA_FILE: f }), DASAR);
  });
});
