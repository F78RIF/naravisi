// NaraVisi · extension/pages/beranda.js
// Fungsi   : Halaman Tab Baru (Beranda Suara) — sambutan TTS otomatis, status perintah suara, pencarian cepat, dan tautan aksesibel.
// Kebutuhan: PF-12
// Terkait  : beranda.html, shared/perintah-suara.js, shared/guide.js, background.js

import { speakGuide } from '../shared/guide.js';
import {
  aktifkanPerintahSuara,
  getPerintahSuara,
  PERINTAH_SUARA_KEY,
  setPerintahSuara,
  TEKS_BERANDA_SAMBUTAN,
  TEKS_SUARA_MATI,
} from '../shared/perintah-suara.js';
import { $, say, shell } from './common.js';

shell('beranda', 'Beranda Suara');

const statusEl = $('status-suara');
const toggleBtn = $('toggle-suara');
const formCari = $('form-cari');
const inputCari = $('input-cari');

function perbaruiTampilan(aktif) {
  statusEl.textContent = aktif
    ? 'Perintah suara aktif. Ucapkan "buka [situs]", "cari [topik]", "kembali", atau "deteksi".'
    : 'Perintah suara belum aktif. Tekan tombol di bawah untuk mengaktifkan dan memberi izin mikrofon.';
  toggleBtn.textContent = aktif ? 'Matikan Perintah Suara' : 'Aktifkan Perintah Suara';
  toggleBtn.setAttribute('aria-pressed', String(aktif));
}

toggleBtn.addEventListener('click', async () => {
  const sedangAktif = await getPerintahSuara();
  if (sedangAktif) {
    await setPerintahSuara(false);
    perbaruiTampilan(false);
    say(TEKS_SUARA_MATI, 'ok');
    speakGuide(TEKS_SUARA_MATI);
    return;
  }
  const res = await aktifkanPerintahSuara();
  if (!res.ok) {
    perbaruiTampilan(false);
    say(res.pesan, 'error');
    speakGuide(res.pesan);
    return;
  }
  perbaruiTampilan(true);
  say(res.pesan, 'ok');
  speakGuide(res.pesan);
});

formCari.addEventListener('submit', (e) => {
  e.preventDefault();
  const q = inputCari.value.trim();
  if (!q) {
    say('Masukkan kata kunci pencarian terlebih dahulu.', 'error');
    inputCari.focus();
    return;
  }
  speakGuide(`Mencari ${q}.`);
  window.location.href = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[PERINTAH_SUARA_KEY]) {
    perbaruiTampilan(Boolean(changes[PERINTAH_SUARA_KEY].newValue));
  }
});

(async () => {
  const aktif = await getPerintahSuara();
  perbaruiTampilan(aktif);
  speakGuide(TEKS_BERANDA_SAMBUTAN);
})();
