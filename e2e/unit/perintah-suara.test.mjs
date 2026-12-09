// Unit test untuk utilitas perintah suara PF-12 (shared/perintah-suara.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { cocokPerintahDeteksi } from '../../extension/shared/perintah-suara.js';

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
