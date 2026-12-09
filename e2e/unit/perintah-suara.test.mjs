// Unit test untuk utilitas perintah suara PF-12 (shared/perintah-suara.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { cocokPerintahDeteksi, selesaikanUrlTujuan, uraiPerintahSuara } from '../../extension/shared/perintah-suara.js';

test('PF-12: cocokPerintahDeteksi mengenali kata kunci "deteksi" dalam berbagai variasi', () => {
  assert.equal(cocokPerintahDeteksi('deteksi'), true);
  assert.equal(cocokPerintahDeteksi('Deteksi!'), true);
  assert.equal(cocokPerintahDeteksi('  tolong, deteksi gambar ini  '), true);
  assert.equal(cocokPerintahDeteksi('NaraVisi DETEKSI sekarang'), true);
});

test('PF-12: cocokPerintahDeteksi menolak masukan kosong, token non-ucapan Whisper, dan kata berbeda', () => {
  assert.equal(cocokPerintahDeteksi(''), false);
  assert.equal(cocokPerintahDeteksi(null), false);
  assert.equal(cocokPerintahDeteksi('[BLANK_AUDIO]'), false);
  assert.equal(cocokPerintahDeteksi('[MUSIC] (hening)'), false);
  assert.equal(cocokPerintahDeteksi('mendeteksi objek'), false);
  assert.equal(cocokPerintahDeteksi('buka pengaturan'), false);
});

test('PF-12: uraiPerintahSuara mengenali perintah navigasi buka, cari, kembali, dan deteksi', () => {
  assert.deepEqual(uraiPerintahSuara('buka youtube'), {
    aksi: 'buka',
    tujuan: 'youtube',
    url: 'https://www.youtube.com',
    label: 'YouTube',
  });
  assert.deepEqual(uraiPerintahSuara('Tolong buka kompas.com!'), {
    aksi: 'buka',
    tujuan: 'kompas.com',
    url: 'https://kompas.com',
    label: 'kompas.com',
  });
  assert.deepEqual(uraiPerintahSuara('buka wikipedia titik org'), {
    aksi: 'buka',
    tujuan: 'wikipedia titik org',
    url: 'https://wikipedia.org',
    label: 'wikipedia.org',
  });
  assert.deepEqual(uraiPerintahSuara('cari kucing persia'), {
    aksi: 'cari',
    kueri: 'kucing persia',
    url: 'https://www.google.com/search?q=kucing%20persia',
  });
  assert.deepEqual(uraiPerintahSuara('kembali'), { aksi: 'kembali' });
  assert.deepEqual(uraiPerintahSuara('deteksi'), { aksi: 'deteksi' });
});

test('PF-12: selesaikanUrlTujuan mengembalikan pencarian Google bila bukan situs populer atau domain', () => {
  assert.deepEqual(selesaikanUrlTujuan('berita teknologi'), {
    url: 'https://www.google.com/search?q=berita%20teknologi',
    label: 'berita teknologi',
  });
});
