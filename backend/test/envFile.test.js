// TB-07: kunci ganda di .env (dua baris ALLOWED_ORIGINS) dilaporkan saat start; nilai tidak pernah dicetak.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { kunciGanda, peringatanKunciGanda } from '../src/lib/envFile.js';

const ZIP = 'chrome-extension://lmiclmfijkhmammedbldehbpbbfmhhme';
const TOKO = 'chrome-extension://hnkmbjadckjfebebneacogbgeldiffkn';

describe('TB-07: kunci ganda di backend/.env', () => {
  it('dua baris ALLOWED_ORIGINS → dilaporkan dengan nomor baris; kunci tunggal, komentar & baris kosong diabaikan', () => {
    const teks = [
      '# komentar ALLOWED_ORIGINS=x',
      `ALLOWED_ORIGINS=${ZIP},${TOKO}`,
      '',
      'PORT=3000',
      `  ALLOWED_ORIGINS = ${ZIP}`,
    ].join('\r\n');
    assert.deepEqual(kunciGanda(teks), [{ kunci: 'ALLOWED_ORIGINS', baris: [2, 5] }]);
    assert.deepEqual(kunciGanda('A=1\nB=2\n'), []);
    assert.deepEqual(kunciGanda(String.fromCharCode(0xfeff) + 'A=1\nexport A=2'), [{ kunci: 'A', baris: [1, 2] }]);
  });

  it('cocok dengan perilaku node --env-file: baris TERAKHIR yang dipakai', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'nv-env-'));
    try {
      const f = path.join(dir, 'uji.env');
      writeFileSync(f, `ALLOWED_ORIGINS=${ZIP},${TOKO}\nALLOWED_ORIGINS=${ZIP}\n`);
      const { spawnSync } = await import('node:child_process');
      const r = spawnSync(process.execPath, [`--env-file=${f}`, '-e', 'process.stdout.write(process.env.ALLOWED_ORIGINS)'], { encoding: 'utf8' });
      assert.equal(r.stdout, ZIP, 'ID toko di baris pertama hilang (inilah TB-07)');

      const pesan = peringatanKunciGanda(f);
      assert.equal(pesan.length, 1);
      assert.match(pesan[0], /ALLOWED_ORIGINS 2 kali \(baris 1, 2\)/);
      assert.match(pesan[0], /hanya baris 2 \(terakhir\)/);
      assert.doesNotMatch(pesan[0], /chrome-extension/, 'nilai tidak dicetak');
      assert.deepEqual(peringatanKunciGanda(path.join(dir, 'tidak-ada.env')), []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
