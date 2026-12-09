// NaraVisi · extension/pages/pengaturan-model.js
// Fungsi   : Kontrol model offline ("Deskripsi offline lengkap (Florence-2)" dan "Perintah suara offline (Whisper)")
//            di halaman Pengaturan: unduh model (hanya setelah konfirmasi yang dibacakan), status, dan hapus.
//            Dimuat dinamis oleh pengaturan.js HANYA bila FITUR_MODEL_OFFLINE = true; paket toko tidak membawa berkas ini.
// Kebutuhan: PF-10, PF-12
// Terkait  : pages/pengaturan.js, shared/paket-model.js, background.js (NV_MODEL_OFFLINE)

import { el, say } from './common.js';
import { ukuranPaketMb } from '../shared/paket-model.js';

const UKURAN_FLORENCE_MB = ukuranPaketMb('florence');
const UKURAN_WHISPER_MB = ukuranPaketMb('whisper');

function teksStatusModel(st, namaLabel = 'Model offline') {
  if (!st || !st.izin || st.status === 'mati') return `${namaLabel}: belum diunduh.`;
  if (st.status === 'mengunduh') return `${namaLabel}: mengunduh… ${st.persen ?? 0}%`;
  if (st.status === 'siap') return `${namaLabel}: siap${st.perangkat ? ` (${st.perangkat === 'webgpu' ? 'WebGPU' : 'WASM'})` : ''}.`;
  return `${namaLabel}: unduhan gagal. Coba lagi.`;
}

async function kontrolModelOffline({ paket, id, label, namaStatus, hint, consentText, consentTitle, readyText, askConsent }) {
  const res = await chrome.runtime.sendMessage({ type: 'NV_MODEL_OFFLINE', aksi: 'status', paket }).catch(() => null);
  const st = res?.data;
  const input = el('input', { id, type: 'checkbox', checked: Boolean(st?.izin), 'aria-describedby': `${id}-hint` });
  const status = el('p', { id: `status-${id}`, role: 'status' }, teksStatusModel(st, namaStatus));
  const hapus = el('button', { type: 'button', id: `hapus-${id}` }, `Hapus ${namaStatus.toLowerCase()}`);
  hapus.hidden = !st?.izin;

  const node = el(
    'div',
    { class: 'stack' },
    el('label', { for: id, class: 'check' }, input, label),
    el('p', { class: 'hint', id: `${id}-hint` }, hint),
    status,
    hapus,
  );

  input.addEventListener('change', async () => {
    if (!input.checked) {
      input.checked = true; // mematikan = menghapus model; pakai tombol agar tidak terhapus tanpa sengaja
      hapus.focus();
      return say(`Untuk mematikan, tekan "${hapus.textContent}".`);
    }
    input.checked = false;
    const agreed = await askConsent(consentText, consentTitle, 'Ya, unduh');
    input.focus();
    if (!agreed) return say(`${namaStatus} tidak diunduh.`);
    input.checked = true;
    hapus.hidden = false;
    say(`Mengunduh ${namaStatus.toLowerCase()}…`);
    const r = await chrome.runtime.sendMessage({ type: 'NV_MODEL_OFFLINE', aksi: 'unduh', paket }).catch(() => null);
    say(r?.ok ? readyText : `Unduhan ${namaStatus.toLowerCase()} gagal.`, r?.ok ? 'ok' : 'error');
    return undefined;
  });

  hapus.addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'NV_MODEL_OFFLINE', aksi: 'hapus', paket }).catch(() => null);
    input.checked = false;
    hapus.hidden = true;
    input.focus();
    say(`${namaStatus} dihapus dari komputer ini.`, 'ok');
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.modelOffline) {
      status.textContent = teksStatusModel(changes.modelOffline.newValue?.[paket], namaStatus);
    }
  });
  return node;
}

// [PF-10] Florence-2 offline — "Deskripsi offline lengkap": unduh hanya setelah konfirmasi yang dibacakan (berisi ukuran)
/** @param {{askConsent: (text: string, title: string, yesLabel: string) => Promise<boolean>}} deps */
export async function florenceControls({ askConsent }) {
  return [
    await kontrolModelOffline({
      paket: 'florence',
      id: 'florence',
      label: 'Deskripsi offline lengkap (Florence-2)',
      namaStatus: 'Model offline',
      hint: `Deskripsi gambar dan tulisannya tanpa internet, dipakai setelah AI bawaan Chrome. Perlu mengunduh model sekitar ${UKURAN_FLORENCE_MB} MB sekali saja; tidak diunduh sebelum Anda setuju.`,
      consentText: `Model deskripsi offline Florence-2 beserta penerjemahnya, sekitar ${UKURAN_FLORENCE_MB} megabita, akan diunduh dari huggingface.co dan disimpan di komputer ini. Unduhan bisa memakan waktu beberapa menit dan memakai kuota internet. Gambar tetap tidak dikirim ke mana pun. Lanjutkan?`,
      consentTitle: 'Unduh model deskripsi offline?',
      readyText: 'Model deskripsi offline siap dipakai.',
      askConsent,
    }),
  ];
}

// [PF-12] Whisper offline — "Perintah suara offline (Whisper tiny)": unduh hanya setelah konfirmasi yang dibacakan
/** @param {{askConsent: (text: string, title: string, yesLabel: string) => Promise<boolean>}} deps */
export async function whisperControls({ askConsent }) {
  return [
    await kontrolModelOffline({
      paket: 'whisper',
      id: 'whisper',
      label: 'Perintah suara offline (Whisper tiny)',
      namaStatus: 'Model perintah suara',
      hint: `Mengenali kata "deteksi" tanpa internet. Bila tidak diunduh, perintah suara memakai pengenalan ucapan bawaan browser. Perlu mengunduh model sekitar ${UKURAN_WHISPER_MB} MB sekali saja.`,
      consentText: `Model perintah suara offline Whisper tiny, sekitar ${UKURAN_WHISPER_MB} megabita, akan diunduh dari huggingface.co dan disimpan di komputer ini. Suara Anda tetap diproses di perangkat ini dan tidak dikirim ke mana pun. Lanjutkan?`,
      consentTitle: 'Unduh model perintah suara offline?',
      readyText: 'Model perintah suara offline siap dipakai.',
      askConsent,
    }),
  ];
}
