// NaraVisi · extension/pages/pengaturan-model.js
// Fungsi   : Kontrol "Deskripsi offline lengkap (Florence-2)" di halaman Pengaturan: unduh model (hanya setelah
//            konfirmasi yang dibacakan), status, dan hapus. Dimuat dinamis oleh pengaturan.js HANYA bila
//            FITUR_MODEL_OFFLINE = true; paket toko (paket_extension.py --toko) tidak membawa berkas ini.
// Kebutuhan: PF-10
// Terkait  : pages/pengaturan.js, shared/paket-model.js, background.js (NV_MODEL_OFFLINE)

import { el, say } from './common.js';
import { ukuranPaketMb } from '../shared/paket-model.js';

// [PF-10] Florence-2 offline — "Deskripsi offline lengkap": unduh hanya setelah konfirmasi yang dibacakan (berisi ukuran)
const UKURAN_FLORENCE_MB = ukuranPaketMb('florence');
const TEKS_UNDUH_FLORENCE = `Model deskripsi offline Florence-2 beserta penerjemahnya, sekitar ${UKURAN_FLORENCE_MB} megabita, akan diunduh dari huggingface.co dan disimpan di komputer ini. Unduhan bisa memakan waktu beberapa menit dan memakai kuota internet. Gambar tetap tidak dikirim ke mana pun. Lanjutkan?`;

function teksStatusModel(st) {
  if (!st || !st.izin || st.status === 'mati') return 'Model offline: belum diunduh.';
  if (st.status === 'mengunduh') return `Model offline: mengunduh… ${st.persen ?? 0}%`;
  if (st.status === 'siap') return `Model offline: siap${st.perangkat ? ` (${st.perangkat === 'webgpu' ? 'WebGPU' : 'WASM'})` : ''}.`;
  return 'Model offline: unduhan gagal. Coba lagi.';
}

/** @param {{askConsent: (text: string, title: string, yesLabel: string) => Promise<boolean>}} deps */
export async function florenceControls({ askConsent }) {
  const res = await chrome.runtime.sendMessage({ type: 'NV_MODEL_OFFLINE', aksi: 'status', paket: 'florence' }).catch(() => null);
  const st = res?.data;
  const input = el('input', { id: 'florence', type: 'checkbox', checked: Boolean(st?.izin), 'aria-describedby': 'florence-hint' });
  const status = el('p', { id: 'status-florence', role: 'status' }, teksStatusModel(st));
  const hapus = el('button', { type: 'button', id: 'hapus-florence' }, 'Hapus model offline');
  hapus.hidden = !st?.izin;
  const node = el('div', { class: 'stack' },
    el('label', { for: 'florence', class: 'check' }, input, 'Deskripsi offline lengkap (Florence-2)'),
    el('p', { class: 'hint', id: 'florence-hint' }, `Deskripsi gambar dan tulisannya tanpa internet, dipakai setelah AI bawaan Chrome. Perlu mengunduh model sekitar ${UKURAN_FLORENCE_MB} MB sekali saja; tidak diunduh sebelum Anda setuju.`),
    status, hapus);
  input.addEventListener('change', async () => {
    if (!input.checked) {
      input.checked = true; // mematikan = menghapus model; pakai tombol agar tidak terhapus tanpa sengaja
      hapus.focus();
      return say('Untuk mematikan, tekan "Hapus model offline".');
    }
    input.checked = false;
    const agreed = await askConsent(TEKS_UNDUH_FLORENCE, 'Unduh model deskripsi offline?', 'Ya, unduh');
    input.focus();
    if (!agreed) return say('Model offline tidak diunduh.');
    input.checked = true;
    hapus.hidden = false;
    say('Mengunduh model offline…');
    const r = await chrome.runtime.sendMessage({ type: 'NV_MODEL_OFFLINE', aksi: 'unduh', paket: 'florence' }).catch(() => null);
    say(r?.ok ? 'Model deskripsi offline siap dipakai.' : 'Unduhan model offline gagal.', r?.ok ? 'ok' : 'error');
    return undefined;
  });
  hapus.addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'NV_MODEL_OFFLINE', aksi: 'hapus', paket: 'florence' }).catch(() => null);
    input.checked = false;
    hapus.hidden = true;
    input.focus();
    say('Model offline dihapus dari komputer ini.', 'ok');
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.modelOffline) status.textContent = teksStatusModel(changes.modelOffline.newValue?.florence);
  });
  return [node];
}
