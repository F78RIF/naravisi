// NaraVisi · extension/shared/config.js
// Fungsi   : Konfigurasi & sesi bersama: alamat API, token, pengaturan TTS, apiFetch.
// Kebutuhan: RF-02, RF-05, RF-19, PF-05, PF-06, PF-07, PF-08, PF-09, RNF-06, RNF-09
// Terkait  : background.js, popup/popup.js, pages/*.js, shared/auth-forms.js

// Situs yang tidak pernah diproses mode otomatis (bisa diedit di Pengaturan). Entri tanpa titik
// ("gopay") cocok dengan bagian nama domain mana pun, mis. gopay.co.id.
export const DEFAULT_AUTO_EXCLUDE = Object.freeze([
  'klikbca.com', 'bri.co.id', 'bankmandiri.co.id', 'bni.co.id', 'dana.id', 'ovo.id', 'gopay',
  'mail.google.com', 'outlook.live.com', 'web.whatsapp.com',
]);

export const DEFAULTS = Object.freeze({
  apiBase: 'http://localhost:3000/api/v1',
  announceImages: true, // umumkan jumlah gambar saat halaman dibuka (disimpan lokal, tidak ke server)
  greetOnStartup: true, // sapaan singkat saat Chrome dibuka
  autoDescribe: false, // "Baca berurutan": kirim gambar tanpa alt bermakna, satu per satu → wajib persetujuan
  autoMax: 3, // maks. gambar per halaman (1–AUTO_MAX_PER_PAGE)
  describeOnFocus: false, // deskripsikan gambar yang mendapat fokus Tab → wajib persetujuan
  autoExclude: DEFAULT_AUTO_EXCLUDE,
  quickLocal: true, // [PF-05] "Deskripsi kilat tanpa AI": perkiraan isi dari detektor lokal + cadangan saat AI gagal
  sebutWarna: true, // [PF-08] Warna dominan — "Sebutkan warna" (bagian dari lapis lokal)
  bacaTulisan: true, // [PF-06] Teks di gambar (OCR) — "Baca tulisan di gambar (offline)"
  bacaQr: true, // [PF-07] Kode QR & barcode — "Baca kode QR"
  sebutOrientasi: false, // [PF-09] Orientasi — "Sebutkan orientasi" (bawaan nonaktif agar ringkas)
  perintahSuara: false, // [PF-12] Perintah suara ("deteksi") sebagai alternatif Alt+Shift+K (wajib izin mikrofon)
});

// [PF-10] Florence-2 offline / [PF-12] Whisper — model offline yang bobotnya diunduh saat berjalan (Transformers.js).
// Paket toko (paket_extension.py --toko) menulis `false` di sini dan TIDAK membawa Transformers.js maupun pengunduh
// model: Chrome Web Store menolak 1.2.1–1.2.3 sebagai "kode yang dihosting dari jarak jauh" (Blue Argon).
export const FITUR_MODEL_OFFLINE = true;

export const AUTO_RESERVE = 2; // mode otomatis berhenti bila sisa kuota ≤ 2 (disisakan untuk pilihan manual)
export const AUTO_DAILY_MAX = 30; // batas deskripsi otomatis per hari, apa pun kuotanya
export const AUTO_MAX_PER_PAGE = 10; // batas atas pilihan "jumlah gambar per halaman"

// Batas gambar yang dikirim: 2,8 MB → base64 ±3,7 MB, body JSON < 4 MB (batas Vercel 4,5 MB; server menolak > 4 MB,
// gambar > 3 MB). Gambar lebih besar dikecilkan otomatis (shared/kompres-gambar.js).
export const MAX_IMAGE_BYTES = 2_800_000;

export const DEFAULT_TTS = Object.freeze({
  bahasa_deskripsi: 'id',
  pintasan_keyboard: 'Alt+Shift+K',
  kecepatan_suara: 1,
  nada_suara: 1,
  jenis_suara: null,
  fitur_premium: false,
});

export async function getSettings() {
  const stored = await chrome.storage.sync.get(DEFAULTS);
  return { ...DEFAULTS, ...stored };
}

// ---------------------------------------------------------------------------
// Sesi login (W8): token disimpan di chrome.storage.local milik extension,
// tidak dapat dibaca situs web, dan dihapus saat keluar atau saat server menolak.
// ---------------------------------------------------------------------------
// [RNF-09] Autentikasi token — token hanya di chrome.storage.local, tidak pernah di halaman web
export async function getSession() {
  const { nvSession } = await chrome.storage.local.get('nvSession');
  return nvSession ?? null;
}

export async function setSession(session) {
  await chrome.storage.local.set({ nvSession: session });
}

export async function clearSession() {
  await chrome.storage.local.remove(['nvSession', 'nvTts']);
}

// [RF-19] Ubah kecepatan, nada & suara — pengaturan suara tersimpan lokal untuk panel
export async function getTts() {
  const { nvTts } = await chrome.storage.local.get('nvTts');
  return { ...DEFAULT_TTS, ...(nvTts ?? {}) };
}

export async function setTts(tts) {
  await chrome.storage.local.set({ nvTts: tts });
}

export class ApiError extends Error {
  constructor(code, message, status, details) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }

  /** Gangguan koneksi/server (bukan kesalahan isian) → layak ditawari tombol "Coba lagi". */
  get retryable() {
    return this.code === 'BACKEND_UNREACHABLE' || this.code === 'TIMEOUT' || this.status >= 500;
  }
}

/** "http://localhost:3000/api/v1" → "localhost:3000" (untuk pesan yang dibacakan). */
export function apiHost(apiBase) {
  try {
    return new URL(apiBase).host;
  } catch {
    return apiBase;
  }
}

/**
 * Alamat API dari isian Pengaturan → bentuk baku, atau null bila tidak sah.
 * Alamat server tanpa jalur (mis. https://nama.hf.space) dilengkapi /api/v1 — sebelumnya disimpan apa adanya
 * sehingga semua permintaan menjadi 404 "Endpoint tidak ditemukan" (bug B-02). Kosong → alamat bawaan.
 */
export function normalisasiApiBase(raw) {
  const value = String(raw ?? '').trim().replace(/\/+$/, '');
  if (!value) return DEFAULTS.apiBase;
  if (!/^https?:\/\/[^/]+/i.test(value)) return null;
  let u;
  try {
    u = new URL(value);
  } catch {
    return null;
  }
  if (!u.hostname || u.search || u.hash || u.username || u.password) return null;
  const jalur = u.pathname.replace(/\/+$/, '');
  return `${u.origin}${jalur || '/api/v1'}`;
}

/** Server lokal (localhost) tidak pernah "tidur": bila tidak menjawab, berarti belum dijalankan → langsung lapor. */
export function bisaTidur(apiBase) {
  try {
    return !/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(new URL(apiBase).hostname);
  } catch {
    return false;
  }
}

// Server online gratis tidur bila lama tidak dipakai; permintaan pertama membangunkannya. Render Free: tidur setelah
// 15 menit tanpa trafik, bangun ±1 menit, dan selama itu dapat menjawab dengan halaman HTML "loading" (bukan JSON).
// jedaMs = jeda bertahap antar-pemeriksaan /health (elemen terakhir dipakai berulang); idleMs = batas "lama tidak dipakai".
export const WAKE = { maxMs: 90000, jedaMs: [2000, 3000, 5000, 8000, 10000], healthTimeoutMs: 10000, cekMs: 4000, idleMs: 10 * 60 * 1000 };
export const WAKE_TEXT = 'Server sedang dinyalakan, tunggu sebentar.';

/**
 * Domain hosting gratis yang menidurkan server bila lama tidak dipakai. Untuk domain ini, jawaban bukan JSON atau
 * 502/503/504 berarti "server sedang dinyalakan" (bukan B-03). Tambah penyedia baru cukup dengan menambah satu baris.
 */
export const DOMAIN_SERVER_TIDUR = Object.freeze([
  'b4a.run', // Back4app Containers (jalur utama)
  'onrender.com', // Render Free (butuh kartu)
  'hf.space', // Hugging Face Spaces Docker (butuh PRO)
  'azurecontainerapps.io', // Azure Container Apps (cadangan Azure for Students; skala ke 0 saat sepi)
]);

/** true bila host = salah satu DOMAIN_SERVER_TIDUR atau subdomainnya (port diabaikan; "b4a.run.jahat.example" tidak). */
export function isServerTidurHost(host) {
  const h = String(host || '').replace(/:\d+$/, '').toLowerCase();
  return Boolean(h) && DOMAIN_SERVER_TIDUR.some((d) => h === d || h.endsWith(`.${d}`));
}

/** Pembaca pesan "server sedang dinyalakan". Bawaan: area pesan halaman + suara (lewat service worker / chrome.tts). */
let wakeNotifier = async (text) => {
  if (typeof document !== 'undefined') {
    const box = document.getElementById('msg') ?? document.getElementById('message');
    if (box) {
      box.dataset.tone = 'info';
      box.textContent = text;
    }
    await chrome.runtime.sendMessage({ type: 'NV_SPEAK', text });
  } else {
    chrome.tts?.speak(text, { lang: 'id-ID', enqueue: false }, () => void chrome.runtime.lastError);
  }
};
export function setWakeNotifier(fn) {
  wakeNotifier = fn;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jedaKe = (i) => WAKE.jedaMs[Math.min(i, WAKE.jedaMs.length - 1)];
const bukanJson = (data) => data === null || typeof data !== 'object';

/**
 * Jawaban penyedia hosting, bukan dari NaraVisi → server sedang tidur/dinyalakan. Hanya untuk server online (bukan localhost):
 * - tidak tersambung sama sekali, atau 502/503/504 tanpa kode galat NaraVisi, atau dialihkan ke host lain;
 * - khusus Render/Hugging Face: jawaban apa pun yang BUKAN JSON (halaman HTML "loading" saat server bangun).
 * Domain lain yang menjawab HTML 2xx TIDAK dianggap tidur → pesan B-03 "bukan server NaraVisi".
 */
function tandaServerTidur(res, data, apiBase) {
  if (!bisaTidur(apiBase)) return false;
  if (!res) return true;
  const host = apiHost(apiBase);
  if ([502, 503, 504].includes(res.status) && !data?.error?.code) return true;
  if (isServerTidurHost(host) && bukanJson(data)) return true;
  if (res.redirected && res.url) {
    try {
      return new URL(res.url).host !== host;
    } catch {
      return false;
    }
  }
  return false;
}

function galatBelumMenyala(apiBase) {
  return new ApiError(
    'SERVER_STARTING',
    `Server NaraVisi (${apiHost(apiBase)}) belum menyala setelah ${Math.round(WAKE.maxMs / 1000)} detik. Coba lagi beberapa saat lagi; bila tetap gagal, periksa alamat API di Pengaturan.`,
    503,
  );
}

/**
 * Satu pemeriksaan GET /health → { sehat, tidur }: sehat = server NaraVisi menjawab {status: "ok"}; tidur = jawabannya
 * bertanda server sedang tidur/dinyalakan (tidak tersambung/habis waktu dianggap tidur).
 */
async function cekHealth(apiBase, timeoutMs) {
  let res = null;
  let data = null;
  try {
    res = await fetch(`${apiBase}/health`, {
      headers: { accept: 'application/json', ...serverHeaders(apiBase) },
      signal: AbortSignal.timeout(timeoutMs),
    });
    data = await res.json().catch(() => null);
  } catch {
    res = null;
  }
  return { sehat: Boolean(res?.ok && data?.status === 'ok'), tidur: tandaServerTidur(res, data, apiBase) };
}

// Waktu kontak terakhir dengan server NaraVisi (disimpan lokal karena service worker bisa dimatikan Chrome kapan saja).
export const KUNCI_KONTAK = 'nvApiKontak';
async function catatKontak(apiBase) {
  try {
    await chrome.storage.local.set({ [KUNCI_KONTAK]: { apiBase, at: Date.now() } });
  } catch {
    // gagal dicatat → paling buruk /health dipanggil sekali lagi
  }
}
async function lamaTidakDipakai(apiBase) {
  try {
    const { [KUNCI_KONTAK]: k } = await chrome.storage.local.get(KUNCI_KONTAK);
    return !k || k.apiBase !== apiBase || Date.now() - k.at > WAKE.idleMs;
  } catch {
    return true;
  }
}

/**
 * Membacakan pesan sekali (umumkan), lalu memeriksa GET /health dengan jeda bertahap (WAKE.jedaMs) sampai server
 * menjawab atau `batas` (bawaan: sekarang + WAKE.maxMs) terlewati → ApiError SERVER_STARTING.
 */
export async function tungguServerBangun(apiBase, { onWaking, batas = Date.now() + WAKE.maxMs, umumkan = true } = {}) {
  const notify = onWaking === undefined ? wakeNotifier : onWaking;
  if (umumkan) {
    try {
      await notify?.(WAKE_TEXT);
    } catch {
      // pesan gagal dibacakan (mis. halaman ditutup) — tetap tunggu
    }
  }
  for (let i = 0; ; i += 1) {
    const sisa = batas - Date.now();
    if ((await cekHealth(apiBase, Math.max(1, Math.min(WAKE.healthTimeoutMs, sisa)))).sehat) {
      await catatKontak(apiBase);
      return true;
    }
    const jeda = jedaKe(i);
    if (Date.now() + jeda > batas) break;
    await sleep(jeda);
  }
  throw galatBelumMenyala(apiBase);
}

// [RNF-12] Info saat AI/server mati — SATU daftar domain ngrok. Server lewat ngrok gratis menjawab browser dengan halaman
// peringatan HTML kecuali ada header ngrok-skip-browser-warning; domain ngrok baru cukup ditambah satu baris di sini.
export const DOMAIN_NGROK = Object.freeze([
  'ngrok-free.app', // domain statis gratis (lama)
  'ngrok-free.dev', // domain statis gratis (baru), mis. lapped-observant-quirk.ngrok-free.dev
  'ngrok.app', // domain berbayar
  'ngrok.dev',
  'ngrok.io', // domain lama
]);

/** true bila host = subdomain salah satu DOMAIN_NGROK (port & huruf besar diabaikan; "ngrok-free.dev.jahat.example" tidak). */
export function isNgrokHost(host) {
  const h = String(host || '').replace(/:\d+$/, '').toLowerCase();
  return Boolean(h) && DOMAIN_NGROK.some((d) => h.endsWith(`.${d}`));
}

/**
 * Header tambahan menurut alamat server. ngrok gratis menjawab permintaan dari browser dengan halaman peringatan HTML
 * kecuali ada header `ngrok-skip-browser-warning` (nilainya bebas). Server lain: tanpa header tambahan.
 */
export function serverHeaders(apiBase) {
  return isNgrokHost(apiHost(apiBase)) ? { 'ngrok-skip-browser-warning': '1' } : {};
}

// [RNF-09] Autentikasi token — setiap panggilan API membawa Authorization: Bearer <token>
// [RNF-06] Pesan error jelas — galat server → ApiError berpesan bahasa Indonesia
/**
 * Memanggil REST API NaraVisi dengan token sesi. Server online yang sedang tidur (tidak tersambung, 502/503/504 dari
 * proxy, atau halaman HTML "loading" Render/Hugging Face) → "Server sedang dinyalakan, tunggu sebentar" dibacakan SEKALI,
 * tunggu sampai /health menjawab dengan jeda bertahap, lalu permintaan diulang; semuanya maks. ±90 dtk, setelah itu
 * SERVER_STARTING. `onWaking`: pengganti pembaca pesan (null = diam).
 * `bangunkan`: untuk endpoint berat (POST /descriptions) — bila kontak terakhir > 10 menit lalu, panggil /health dulu
 * agar server dibangunkan sebelum gambar dikirim (permintaan berat yang menggantung bisa berakhir TIMEOUT).
 * Batas waktu (TIMEOUT) tidak diulang: permintaan mungkin sudah sampai server (kuota bisa terpakai dua kali).
 */
export async function apiFetch(path, { method = 'GET', body, timeoutMs = 15000, auth = true, onWaking, bangunkan = false } = {}) {
  const { apiBase } = await getSettings();
  const host = apiHost(apiBase);
  const headers = { accept: 'application/json', ...serverHeaders(apiBase) };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (auth) {
    const session = await getSession();
    if (session?.token) headers.authorization = `Bearer ${session.token}`;
  }
  const payload = body === undefined ? undefined : JSON.stringify(body);

  async function kirim() {
    let res;
    try {
      res = await fetch(`${apiBase}${path}`, { method, headers, body: payload, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      if (err?.name === 'TimeoutError') {
        throw new ApiError('TIMEOUT', `Server NaraVisi (${host}) terlalu lama menjawab. Coba lagi.`, 0);
      }
      return { res: null, data: null }; // tidak ada jawaban sama sekali
    }
    return { res, data: await res.json().catch(() => null) };
  }

  let diumumkan = false;
  if (bangunkan && bisaTidur(apiBase) && (await lamaTidakDipakai(apiBase))) {
    const cek = await cekHealth(apiBase, WAKE.cekMs);
    if (cek.sehat) await catatKontak(apiBase);
    else if (cek.tidur) {
      await tungguServerBangun(apiBase, { onWaking });
      diumumkan = true;
    } // selain itu (mis. domain lain menjawab HTML): biarkan permintaan utama yang melaporkan galatnya (B-03)
  }

  let { res, data } = await kirim();
  if (tandaServerTidur(res, data, apiBase)) {
    const batas = Date.now() + WAKE.maxMs;
    let ulang = 0;
    do {
      // /health sudah menjawab tetapi permintaan masih ditolak proxy → beri jeda sebelum mencoba lagi (tidak membanjiri).
      if (ulang > 0) await sleep(Math.max(0, Math.min(jedaKe(ulang), batas - Date.now())));
      ulang += 1;
      await tungguServerBangun(apiBase, { onWaking, batas, umumkan: !diumumkan });
      diumumkan = true;
      ({ res, data } = await kirim());
    } while (tandaServerTidur(res, data, apiBase) && Date.now() < batas);
    if (tandaServerTidur(res, data, apiBase)) throw galatBelumMenyala(apiBase);
  }
  if (res && !bukanJson(data)) await catatKontak(apiBase);
  if (!res) {
    // Tidak ada jawaban sama sekali: server belum dijalankan, port salah, atau jaringan putus.
    throw new ApiError(
      'BACKEND_UNREACHABLE',
      `Tidak dapat terhubung ke server NaraVisi: ${host} tidak menjawab. Pastikan server sudah berjalan, lalu coba lagi.`,
      0,
    );
  }

  if (!res.ok) {
    if (res.status === 401 && auth) await clearSession();
    const code = data?.error?.code;
    // Server menjawab tetapi gagal tanpa pesan yang berarti (galat internal, basis data mati, proxy, bukan JSON).
    if (res.status >= 500 && (!code || code === 'INTERNAL')) {
      throw new ApiError(
        code || 'SERVER_ERROR',
        `Server NaraVisi menjawab, tetapi sedang bermasalah (kode ${res.status}). Coba lagi sebentar lagi; bila tetap gagal, periksa log server.`,
        res.status,
      );
    }
    throw new ApiError(
      code || 'SERVER_ERROR',
      data?.error?.message || `Server NaraVisi menjawab, tetapi permintaan gagal (kode ${res.status}).`,
      res.status,
      data?.error?.details,
    );
  }
  // Bug B-03: jawaban 2xx yang bukan JSON (halaman peringatan ngrok, halaman login Wi-Fi, alamat salah) dulu
  // dikembalikan sebagai null sehingga pemanggil gagal dengan TypeError tanpa pesan yang bisa dibacakan.
  if (data === null || typeof data !== 'object') {
    throw new ApiError(
      'BAD_RESPONSE',
      `Alamat ${host} menjawab, tetapi bukan server NaraVisi. Periksa alamat API di Pengaturan, lalu coba lagi.`,
      res.status,
    );
  }
  return data;
}

// [RF-05] Login — menyimpan token & profil setelah masuk/daftar
/** Login/registrasi berhasil → simpan sesi & ambil pengaturan TTS dari server. */
export async function startSession({ token, user }) {
  await setSession({ token, user, savedAt: Date.now() });
  await refreshTts();
  return user;
}

// [RF-02] Lihat profil — memuat ulang profil & kuota dari GET /me
export async function refreshProfile() {
  const user = await apiFetch('/me');
  const session = await getSession();
  if (session) await setSession({ ...session, user });
  return user;
}

export async function refreshTts() {
  try {
    const tts = await apiFetch('/settings');
    await setTts(tts);
    return tts;
  } catch {
    return getTts();
  }
}

// [RF-05] Login — keluar: sesi lokal dihapus
export async function logout() {
  await clearSession();
}
