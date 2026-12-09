// NaraVisi · extension/background.js
// Fungsi   : Service worker (Manifest V3): menyuntik panel, mengambil & mengecilkan gambar, memanggil REST API, pemandu suara chrome.tts.
// Kebutuhan: RF-06, RF-09, RF-10, RF-20, PF-01, PF-02, PF-05, PF-06, PF-07, PF-08, PF-09, PF-10, PF-11, RNF-09, RNF-12
// Terkait  : content/content.js, offscreen/offscreen.js, offscreen/deteksi-objek.js, shared/config.js, shared/guide.js, backend/src/http/routes.js

import {
  ApiError, apiFetch, AUTO_DAILY_MAX, AUTO_MAX_PER_PAGE, AUTO_RESERVE, FITUR_MODEL_OFFLINE, getSession, getSettings, getTts, MAX_IMAGE_BYTES, refreshProfile, serverHeaders,
  setSession, setWakeNotifier, WAKE,
} from './shared/config.js';
import { layakDilewati } from './shared/deteksi.js';
import { kalimatBenda, kalimatSederhanaLengkap, layakDilewatiLengkap } from './shared/lapis-lokal.js';
import { imageCountText, spokenShortcut } from './shared/guide.js';
import { tautanAman } from './shared/qr.js';
import { kompresKeBatas } from './shared/kompres-gambar.js';
import { bacaPersetujuan, teksDibacakan } from './shared/persetujuan.js';
import { punyaIzinSitus } from './shared/izin-situs.js';
import { getPerintahSuara, PERINTAH_SUARA_KEY, setPerintahSuara, uraiPerintahSuara } from './shared/perintah-suara.js';

const CONTENT_FILE = 'content/content.js';
// Dikirim apa adanya bila kecil. GIF/BMP/AVIF/SVG selalu diubah ke JPEG (server Vercel/Gemini: JPEG, PNG, WebP).
const DIRECT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const REENCODE_ABOVE_BYTES = 1.5 * 1024 * 1024;

class NvError extends Error {
  constructor(code, message, { spoken = false, sisa, sederhana, pembuka } = {}) {
    super(message);
    this.code = code;
    this.spoken = spoken; // sudah dibacakan oleh chrome.tts → panel tidak perlu membacakan ulang
    if (sisa !== undefined) this.sisa = sisa; // sisa kuota saat mode baca berurutan berhenti
    if (sederhana) this.sederhana = sederhana; // PF-05: deskripsi sederhana tanpa AI sebagai cadangan
    if (pembuka) this.pembuka = pembuka; // PF-13: kalimat pembuka sebelum hasil di perangkat (mis. AI penuh)
  }
}

// ---------------------------------------------------------------------------
// Pemandu suara (chrome.tts) — satu kalimat per kejadian, kalimat baru memotong yang lama
// ---------------------------------------------------------------------------
const spokenLog = []; // dipakai uji otomatis
let chromeTtsAktif = false;
let contentTtsAktif = false;
let chromeTtsTimer = null;
let contentTtsTimer = null;

function ttsSedangBicara() {
  return chromeTtsAktif || contentTtsAktif;
}

async function offscreenAda() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)],
  });
  return contexts.length > 0;
}

async function kirimJedaSuara() {
  if (!(await offscreenAda())) return;
  chrome.runtime.sendMessage({ target: 'offscreen', type: 'NV_SUARA_JEDA', jeda: ttsSedangBicara() }).catch(() => {});
}

// [PF-01] Pemandu suara — membacakan satu kalimat pemandu lewat chrome.tts
export async function speakGuide(text) {
  spokenLog.push({ text, at: Date.now() });
  if (spokenLog.length > 50) spokenLog.shift();
  chromeTtsAktif = true;
  clearTimeout(chromeTtsTimer);
  chromeTtsTimer = setTimeout(() => {
    chromeTtsAktif = false;
    void kirimJedaSuara();
  }, Math.max(4000, String(text || '').length * 140));
  void kirimJedaSuara();

  const selesaiChromeTts = () => {
    clearTimeout(chromeTtsTimer);
    chromeTtsAktif = false;
    void kirimJedaSuara();
  };

  const tts = await getTts();
  chrome.tts.speak(
    text,
    {
      lang: 'id-ID',
      rate: Number(tts.kecepatan_suara) || 1,
      enqueue: false,
      onEvent: (ev) => {
        if (['end', 'interrupted', 'cancelled', 'error'].includes(ev?.type)) selesaiChromeTts();
      },
    },
    () => {
      if (chrome.runtime.lastError) selesaiChromeTts(); // perangkat tanpa mesin suara: abaikan, teks tetap ada di aria-live
    },
  );
}

// Server online sedang tidur (Render / Hugging Face Spaces): pesan "Server sedang dinyalakan" dibacakan pemandu suara.
setWakeNotifier((text) => speakGuide(text));

/** Belum/tidak lagi masuk: bacakan alasannya lalu buka tab masuk. */
async function sendToLogin(message) {
  await speakGuide(message);
  await openPage('masuk');
  return message;
}

// [PF-01] Pemandu suara — saat dipasang: buka tab Selamat datang & bacakan pemberitahuan data (persetujuan)
// Pembaruan dari versi tanpa persetujuan (≤ 1.2.1): pemberitahuan yang sama dibuka SEKALI; sebelum memilih, gambar
// tidak dikirim ke server (hanya fitur di perangkat).
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  const pasang = reason === chrome.runtime.OnInstalledReason.INSTALL;
  if (!pasang && (reason !== chrome.runtime.OnInstalledReason.UPDATE || (await bacaPersetujuan()))) return;
  // Popup sulit ditemukan pembaca layar; tab biasa langsung mendapat fokus.
  await chrome.tabs.create({ url: chrome.runtime.getURL(pasang ? PAGES.selamatDatang : PAGES.persetujuan) });
  await speakGuide(teksDibacakan());
});

// ---------------------------------------------------------------------------
// Membuka / menutup panel (UC-GBR-01)
// ---------------------------------------------------------------------------
// [RF-06] Memindai gambar — menyuntik content script lalu membuka/menutup panel
export async function togglePanel(tabId) {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: [CONTENT_FILE] });
    const res = await chrome.tabs.sendMessage(tabId, { type: 'NV_TOGGLE' });
    return { ok: true, ...res };
  } catch (err) {
    console.warn('NaraVisi: gagal membuka panel', err);
    return {
      ok: false,
      code: 'PAGE_NOT_ACCESSIBLE',
      message: 'Halaman ini tidak dapat diakses oleh NaraVisi (misalnya halaman pengaturan browser atau Chrome Web Store).',
    };
  }
}

async function toggleActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return { ok: false, message: 'Tidak ada tab aktif.' };
  return togglePanel(tab.id);
}

// [RF-06] Memindai gambar — Alt+Shift+K masuk ke sini; halaman chrome:// ditolak dengan pesan suara
export async function handleScanCommand(tab) {
  if (!(await getSession())?.token) {
    const izin = await bacaPersetujuan();
    if (!izin) {
      // Belum memilih: pemberitahuan data dibuka lebih dulu (wajib sebelum apa pun dikirim).
      await speakGuide('Pilih dulu cara NaraVisi memakai gambar Anda. Halaman pemberitahuan dibuka.');
      await openPage('persetujuan');
      return { ok: false, code: 'CONSENT_REQUIRED' };
    }
    // Memilih "Hanya fitur di perangkat": panel tetap terbuka tanpa akun (tidak ada yang dikirim ke server).
    if (izin.status !== 'tolak') {
      await sendToLogin('Anda belum masuk. Halaman masuk dibuka.');
      return { ok: false, code: 'NOT_LOGGED_IN' };
    }
  }
  return tab?.id ? togglePanel(tab.id) : toggleActiveTab();
}

async function jalankanPerintahNavigasi(perintah) {
  if (!perintah?.aksi) return { ok: false };
  if (perintah.aksi === 'deteksi') return handleScanCommand();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (perintah.aksi === 'kembali') {
    await speakGuide('Kembali ke halaman sebelumnya.');
    if (tab?.id) {
      try {
        await chrome.tabs.goBack(tab.id);
      } catch {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => window.history.back() }).catch(() => {});
      }
    }
    return { ok: true, aksi: 'kembali' };
  }

  if (perintah.aksi === 'buka' && perintah.url) {
    await speakGuide(`Membuka ${perintah.label || perintah.tujuan || 'halaman'}.`);
    if (tab?.id) await chrome.tabs.update(tab.id, { url: perintah.url });
    else await chrome.tabs.create({ url: perintah.url });
    return { ok: true, aksi: 'buka', url: perintah.url };
  }

  if (perintah.aksi === 'cari' && perintah.url) {
    await speakGuide(`Mencari ${perintah.kueri}.`);
    if (tab?.id) await chrome.tabs.update(tab.id, { url: perintah.url });
    else await chrome.tabs.create({ url: perintah.url });
    return { ok: true, aksi: 'cari', url: perintah.url };
  }

  return { ok: false };
}

// [RF-06] Memindai gambar — pintasan keyboard (chrome.commands) → handleScanCommand
/** Pintasan Chrome (manifest "commands"): Alt+Shift+K = "scan-page" → buka/tutup panel. */
export function onCommand(command, tab) {
  if (command === 'scan-page') return handleScanCommand(tab);
  return undefined;
}

chrome.commands.onCommand.addListener(onCommand);

// ---------------------------------------------------------------------------
// Pengumuman jumlah gambar saat halaman dibuka (hanya menghitung, tidak ada yang dikirim ke server;
// deskripsi tetap hanya setelah pengguna memilih gambar, supaya kuota tidak terpakai tanpa izin).
// ---------------------------------------------------------------------------
const ANNOUNCE_DELAY_MS = 1500;
const isWebPage = (url) => /^https?:/i.test(url || ''); // bukan chrome://, bukan halaman extension
const announcing = new Set();

chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status !== 'complete' || !isWebPage(tab.url)) return;
  setTimeout(() => {
    announceImageCount(tabId).catch(() => {});
    autoDescribePage(tabId).catch(() => {});
    enableFocusDescribe(tabId).catch(() => {});
  }, ANNOUNCE_DELAY_MS);
});

// [PF-01] Pemandu suara — mengumumkan jumlah gambar saat halaman selesai dimuat
export async function announceImageCount(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (!tab.active || !isWebPage(tab.url)) return;
  const { announceImages } = await getSettings();
  if (!announceImages || !(await getSession())?.token) return;

  // Pakai pemindai yang sama dengan panel agar jumlahnya cocok.
  const [injected] = await chrome.scripting.executeScript({ target: { tabId }, files: [CONTENT_FILE] });
  const documentId = injected?.documentId;
  if (!documentId || announcing.has(documentId)) return;
  announcing.add(documentId);
  // Sekali per halaman (per dokumen), juga setelah service worker dimulai ulang.
  const { nvAnnounced = [] } = await chrome.storage.session.get('nvAnnounced');
  if (nvAnnounced.includes(documentId)) return;
  await chrome.storage.session.set({ nvAnnounced: [...nvAnnounced.slice(-99), documentId] });

  const res = await chrome.tabs.sendMessage(tabId, { type: 'NV_COUNT' }, { documentId });
  if (res?.count > 0) await speakGuide(imageCountText(res.count, await spokenShortcut()));
}

// ---------------------------------------------------------------------------
// Mode "Baca berurutan" (bawaan MATI, wajib persetujuan di Pengaturan).
// Semua syarat diperiksa di sini, bukan di halaman: http/https saja, bukan Incognito,
// bukan situs dikecualikan, sudah masuk, sisa kuota > AUTO_RESERVE, dan batas harian.
// ---------------------------------------------------------------------------
const autoLog = []; // dipakai uji otomatis

function logAuto(entry) {
  autoLog.push({ ...entry, at: Date.now() });
  if (autoLog.length > 50) autoLog.shift();
  return entry;
}

const todayWita = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Makassar' }); // kuota direset 00.00 WITA

// [PF-02] Baca berurutan — situs di daftar pengecualian tidak diproses otomatis
/** "gopay" cocok dengan bagian domain mana pun; "bri.co.id" cocok dengan domain itu & subdomainnya. */
export function isExcluded(url, list) {
  let host;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return true;
  }
  return (list ?? []).some((raw) => {
    const entry = String(raw).trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/:].*$/, '');
    if (!entry) return false;
    if (!entry.includes('.')) return host.split('.').includes(entry);
    return host === entry || host.endsWith(`.${entry}`);
  });
}

/** null = boleh; selain itu alasan penolakan. */
async function autoBlockedReason(tab, settings) {
  if (!tab || !isWebPage(tab.url)) return 'not-web';
  if (tab.incognito) return 'incognito';
  if (isExcluded(tab.url, settings.autoExclude)) return 'excluded';
  if (!(await getSession())?.token) return 'not-logged-in';
  return null;
}

const quotaLow = (kuota) => Boolean(kuota && kuota.batas != null && kuota.sisa <= AUTO_RESERVE);

async function autoDailyCount() {
  const { nvAutoDaily } = await chrome.storage.local.get('nvAutoDaily');
  return nvAutoDaily?.date === todayWita() ? nvAutoDaily.count : 0;
}

async function countAutoUse() {
  await chrome.storage.local.set({ nvAutoDaily: { date: todayWita(), count: (await autoDailyCount()) + 1 } });
}

/**
 * Alasan berhenti karena kuota diumumkan sekali per hari, tidak di setiap halaman. Dengan `page`, pengumuman
 * masuk ke live region halaman (aria-live polite, tidak menyela NVDA); tanpa itu dibacakan chrome.tts.
 */
async function noticeReserve(sisa, page) {
  const { nvAutoReserveNotice } = await chrome.storage.local.get('nvAutoReserveNotice');
  if (nvAutoReserveNotice === todayWita()) return;
  await chrome.storage.local.set({ nvAutoReserveNotice: todayWita() });
  const text = `Baca berurutan berhenti: sisa kuota hari ini ${sisa}, disisakan untuk pilihan Anda.`;
  if (page) await chrome.tabs.sendMessage(page.tabId, { type: 'NV_LIVE', text }, { documentId: page.documentId });
  else await speakGuide(text);
}

// [PF-02] Baca berurutan — cek http/https, Incognito, pengecualian & sisa kuota sebelum permintaan otomatis
/** Dipanggil untuk setiap NV_DESCRIBE bertanda auto; melempar NvError bila tidak boleh. */
async function autoGate(auto, sender, session) {
  const settings = await getSettings();
  const enabled = auto === 'focus' ? settings.describeOnFocus : settings.autoDescribe;
  if (!enabled) throw new NvError('AUTO_OFF', 'Mode otomatis tidak aktif.');
  if (await autoBlockedReason(sender?.tab, settings)) throw new NvError('AUTO_NOT_ALLOWED', 'Halaman ini tidak diproses otomatis.');
  let kuota = session?.user?.kuota;
  // Kuota tersimpan bisa basi (mis. sudah lewat 00.00 WITA): pastikan ke server sebelum menolak.
  if (quotaLow(kuota)) kuota = (await refreshProfile().catch(() => null))?.kuota ?? kuota;
  if (quotaLow(kuota)) {
    // Baca berurutan mengumumkan alasannya lewat aria-live di halaman (tidak menyela NVDA); mode fokus lewat suara.
    if (auto === 'focus') await noticeReserve(kuota.sisa);
    throw new NvError('AUTO_RESERVE', `Sisa kuota ${kuota.sisa} disisakan untuk pilihan Anda.`, { spoken: auto === 'focus', sisa: kuota.sisa });
  }
  if ((await autoDailyCount()) >= AUTO_DAILY_MAX) throw new NvError('AUTO_DAILY_LIMIT', 'Batas harian mode otomatis tercapai.');
}

function autoSummary({ described = 0, stopped, kuota }) {
  if (!described && stopped !== 'quota' && stopped !== 'daily') return null;
  const parts = [];
  if (described) parts.push(`${described} gambar sudah dideskripsikan.`);
  if (kuota && kuota.batas != null) parts.push(`Sisa kuota hari ini ${kuota.sisa}.`);
  if (stopped === 'quota') parts.push(`Baca berurutan berhenti agar ${AUTO_RESERVE} kuota tersisa untuk pilihan Anda.`);
  if (stopped === 'daily') parts.push('Batas harian baca berurutan tercapai.');
  return parts.join(' ');
}

// [PF-02] Baca berurutan — menjalankan mode Baca berurutan di tab
/**
 * Setelah halaman selesai dimuat: deskripsikan maks. N gambar tanpa alt bermakna, satu per satu dari atas ke bawah.
 * Progres & alasan berhenti diumumkan content script lewat aria-live; di sini hanya dicatat (autoLog).
 */
export async function autoDescribePage(tabId) {
  const tab = await chrome.tabs.get(tabId);
  const base = { tabId, url: tab.url };
  if (!tab.active) return null;
  const settings = await getSettings();
  if (!settings.autoDescribe) return logAuto({ ...base, result: 'off' });
  if ((await bacaPersetujuan())?.status !== 'setuju') return logAuto({ ...base, result: 'tanpa-persetujuan' });
  const blocked = await autoBlockedReason(tab, settings);
  if (blocked) return logAuto({ ...base, result: blocked });

  let user;
  try {
    user = await refreshProfile(); // kuota terbaru; tidak memakai kuota
  } catch {
    return logAuto({ ...base, result: 'error' });
  }
  const dailyLeft = AUTO_DAILY_MAX - (await autoDailyCount());
  const [injected] = await chrome.scripting.executeScript({ target: { tabId }, files: [CONTENT_FILE] });
  if (quotaLow(user.kuota)) {
    await noticeReserve(user.kuota.sisa, { tabId, documentId: injected.documentId });
    return logAuto({ ...base, result: 'quota' });
  }
  if (dailyLeft <= 0) return logAuto({ ...base, result: 'daily' });

  const max = Math.min(Math.max(1, Math.min(AUTO_MAX_PER_PAGE, Number(settings.autoMax) || 3)), dailyLeft);
  const res = await chrome.tabs.sendMessage(tabId, { type: 'NV_AUTO_START', max }, { documentId: injected.documentId });
  const summary = autoSummary(res ?? {});
  return logAuto({ ...base, result: res?.skipped || 'done', described: res?.described ?? 0, stopped: res?.stopped ?? null, polos: res?.polos ?? 0, summary });
}

// [PF-02] Baca berurutan — deskripsi otomatis saat gambar mendapat fokus
/** Pasang pendengar fokus di halaman bila "Deskripsikan saat gambar mendapat fokus" aktif. */
export async function enableFocusDescribe(tabId) {
  const tab = await chrome.tabs.get(tabId);
  const settings = await getSettings();
  if (!settings.describeOnFocus || (await autoBlockedReason(tab, settings))) return false;
  if ((await bacaPersetujuan())?.status !== 'setuju') return false; // mode fokus mengirim gambar → butuh persetujuan
  const [injected] = await chrome.scripting.executeScript({ target: { tabId }, files: [CONTENT_FILE] });
  await chrome.tabs.sendMessage(tabId, { type: 'NV_FOCUS_ENABLE' }, { documentId: injected.documentId });
  return true;
}

// ---------------------------------------------------------------------------
// Saat Chrome dibuka: sapaan singkat, sesi kedaluwarsa, atau pintasan belum diatur
// ---------------------------------------------------------------------------
chrome.runtime.onStartup.addListener(() => {
  startupGreeting().catch(() => {});
  sinkronPerintahSuara().catch(() => {});
});

// [PF-01] Pemandu suara — sapaan saat browser dibuka (status sesi & sisa kuota)
export async function startupGreeting() {
  const { greetOnStartup } = await getSettings();
  if (!greetOnStartup || !(await getSession())?.token) return null;
  let user = null;
  try {
    user = await refreshProfile();
  } catch (err) {
    if (err.status === 401) {
      await sendToLogin('Sesi NaraVisi berakhir. Halaman masuk dibuka.');
      return 'expired';
    }
  }
  const parts = ['NaraVisi aktif.'];
  if (!user) parts.push('Server NaraVisi belum terhubung.');
  else if (user.kuota?.batas != null) parts.push(`Sisa kuota hari ini ${user.kuota.sisa}.`);
  else parts.push('Kuota tanpa batas.');
  const shortcut = await spokenShortcut();
  if (!shortcut) parts.push('Pintasan NaraVisi belum diatur. Halaman pengaturan dibuka.');
  await speakGuide(parts.join(' '));
  if (!shortcut) await openPage('pintasan'); // tombol ke chrome://extensions/shortcuts
  return shortcut ? 'greeted' : 'no-shortcut';
}

// ---------------------------------------------------------------------------
// Mengambil gambar → base64 (UC-GBR-04)
// ---------------------------------------------------------------------------
function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// [RF-09] Mengirim gambar ke AI — byte gambar diunduh oleh extension, bukan server (mencegah SSRF, ADR-04)
async function fetchImageBlob(src) {
  let response;
  try {
    // credentials: include → gambar yang hanya tampil setelah login tetap bisa diambil.
    response = await fetch(src, { credentials: 'include', signal: AbortSignal.timeout(15000) });
  } catch {
    // Paket toko tanpa izin "<all_urls>": gambar dari domain lain diblokir CORS → arahkan ke Pengaturan.
    if (!(await punyaIzinSitus())) {
      throw new NvError('SITE_ACCESS_REQUIRED',
        'Gambar ini berasal dari situs lain dan akses gambar di semua situs belum diizinkan. Buka Pengaturan, bagian Data dan privasi, lalu pilih Izinkan akses gambar di semua situs.');
    }
    throw new NvError('IMAGE_FETCH_FAILED', 'Gambar tidak dapat diunduh dari halaman ini.');
  }
  if (!response.ok) {
    throw new NvError('IMAGE_FETCH_FAILED', `Gambar tidak dapat diunduh (kode ${response.status}).`);
  }
  return response.blob();
}

// ---------------------------------------------------------------------------
// Dokumen offscreen: SVG → JPEG (service worker tidak bisa menggambar SVG) dan deteksi objek lokal (PF-05)
// ---------------------------------------------------------------------------
const OFFSCREEN_URL = 'offscreen/offscreen.html';
const MAX_SVG_BYTES = 2 * 1024 * 1024;
let offscreenReady = null;

async function ensureOffscreen() {
  if (await offscreenAda()) return;
  offscreenReady ??= chrome.offscreen
    .createDocument({
      url: OFFSCREEN_URL,
      reasons: ['BLOBS', 'USER_MEDIA'],
      justification: 'Mengubah gambar SVG menjadi JPEG, mendeteksi objek secara lokal, dan mendengarkan perintah suara PF-12.',
    })
    .finally(() => { offscreenReady = null; });
  await offscreenReady;
}

async function looksLikeSvg(blob, type) {
  if (type === 'image/svg+xml') return true;
  if (type.startsWith('image/')) return false;
  // Server yang salah mengirim jenis berkas (text/xml, text/plain, kosong).
  const head = (await blob.slice(0, 512).text()).trimStart().toLowerCase();
  return head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'));
}

async function rasterizeSvg(blob) {
  if (blob.size > MAX_SVG_BYTES) throw new NvError('IMAGE_TOO_LARGE', 'Gambar vektor (SVG) terlalu besar untuk diproses.');
  await ensureOffscreen();
  const res = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'NV_RASTERIZE_SVG', svg: await blob.text() });
  if (!res?.ok) throw new NvError('IMAGE_UNSUPPORTED', 'Gambar vektor (SVG) ini tidak dapat dibaca.');
  return (await fetch(res.dataUrl)).blob();
}

// [RF-09] Mengirim gambar ke AI — GIF/BMP/AVIF/SVG/format lain → JPEG, sisi terpanjang maks. 1280 px, ≤ MAX_IMAGE_BYTES
/** Ubah format tak didukung atau gambar besar menjadi JPEG yang muat batas server (body ≤ 4 MB). */
async function normalizeBlob(blob) {
  const type = (blob.type || '').toLowerCase().split(';')[0].trim();
  if (await looksLikeSvg(blob, type)) return rasterizeSvg(blob);
  if (DIRECT_TYPES.has(type) && blob.size <= REENCODE_ABOVE_BYTES) return blob;

  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    if (DIRECT_TYPES.has(type) && blob.size <= MAX_IMAGE_BYTES) return blob;
    throw new NvError('IMAGE_UNSUPPORTED', 'Format gambar ini tidak didukung.');
  }
  try {
    return await kompresKeBatas({
      lebar: bitmap.width,
      tinggi: bitmap.height,
      maksByte: MAX_IMAGE_BYTES,
      encode: (width, height, quality) => {
        const canvas = new OffscreenCanvas(width, height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; // latar putih untuk PNG/GIF transparan
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(bitmap, 0, 0, width, height);
        return canvas.convertToBlob({ type: 'image/jpeg', quality });
      },
    });
  } finally {
    bitmap.close();
  }
}

// [RF-09] Mengirim gambar ke AI — gambar → base64 siap dikirim ke backend
/** Hasil: { base64, type } — gambar yang sama dipakai untuk AI dan deteksi objek lokal (PF-05). */
async function normalizedImage({ src, dataUrl }) {
  const source = dataUrl || src;
  if (!source) throw new NvError('IMAGE_MISSING', 'Alamat gambar kosong.');
  const blob = await normalizeBlob(await fetchImageBlob(source));
  if (blob.size > MAX_IMAGE_BYTES) {
    throw new NvError('IMAGE_TOO_LARGE', 'Ukuran gambar terlalu besar untuk diproses.');
  }
  const type = DIRECT_TYPES.has(blob.type) ? blob.type : 'image/jpeg';
  return { base64: bytesToBase64(new Uint8Array(await blob.arrayBuffer())), type };
}

// ---------------------------------------------------------------------------
// Deteksi objek lokal (PF-05): MediaPipe di dokumen offscreen — gratis, offline, tidak memakai kuota
// ---------------------------------------------------------------------------
// [PF-05] Deteksi objek lokal — mengirim gambar yang sudah dinormalisasi ke detektor di dokumen offscreen
/**
 * @param {{base64: string, type: string}} image  keluaran normalizedImage()
 * @returns {Promise<{objek: Array<{nama, jumlah, skor}>, kalimat: string, ms: number, muatMs: number}>}
 */
export async function detectObjects({ base64, type }) {
  await ensureOffscreen();
  const res = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'NV_DETECT_OBJECTS', dataUrl: `data:${type};base64,${base64}` });
  if (!res?.ok) throw new NvError('DETECT_FAILED', res?.message || 'Deteksi objek lokal gagal.');
  return res.data;
}

// [PF-05] Deteksi objek lokal — ambil + normalisasi gambar lalu deteksi (dipakai uji otomatis & pengukuran)
async function detectImage({ src, dataUrl }) {
  return detectObjects(await normalizedImage({ src, dataUrl }));
}

// [PF-07] Kode QR & barcode — membaca kode QR di dokumen offscreen (BarcodeDetector bawaan atau jsQR lokal)
/** @returns {Promise<{kode: Array<{jenis, domain?, url?, teks?, format}>, kalimat: string, mesin: string, ms: number}>} */
export async function readCodes({ base64, type }) {
  await ensureOffscreen();
  const res = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'NV_READ_CODES', dataUrl: `data:${type};base64,${base64}` });
  if (!res?.ok) throw new NvError('QR_FAILED', res?.message || 'Pembacaan kode QR gagal.');
  return res.data;
}

// [PF-07] Kode QR & barcode — ambil + normalisasi gambar lalu baca kode (dipakai uji otomatis & pengukuran)
async function readCodesImage({ src, dataUrl }) {
  return readCodes(await normalizedImage({ src, dataUrl }));
}

// [PF-06] Teks di gambar (OCR) — membaca teks di dokumen offscreen (Tesseract.js lokal, ind + eng, batas 4 detik)
/** @returns {Promise<{teks: string|null, terpotong: boolean, kalimat: string|null, kata: number, ms: number, muatMs: number}>} */
export async function readText({ base64, type }) {
  await ensureOffscreen();
  const res = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'NV_READ_TEXT', dataUrl: `data:${type};base64,${base64}` });
  if (!res?.ok) throw new NvError('OCR_FAILED', res?.message || 'Pembacaan teks di gambar gagal.');
  return res.data;
}

// [PF-06] Teks di gambar (OCR) — ambil + normalisasi gambar lalu baca teks (dipakai uji otomatis & pengukuran)
async function readTextImage({ src, dataUrl }) {
  return readText(await normalizedImage({ src, dataUrl }));
}

// [PF-06] Teks di gambar (OCR) — memanaskan Tesseract di latar saat panel dibuka (bila pengaturannya aktif)
async function warmOcr() {
  try {
    await ensureOffscreen();
    return (await chrome.runtime.sendMessage({ target: 'offscreen', type: 'NV_WARM_OCR' }))?.ok === true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Cadangan AI di perangkat (PF-11 Chrome Built-in AI, PF-10 Florence-2) — dipakai setelah semua AI server gagal
// ---------------------------------------------------------------------------
async function offscreenKirim(pesan) {
  await ensureOffscreen();
  return chrome.runtime.sendMessage({ target: 'offscreen', ...pesan });
}

// [PF-11] Chrome Built-in AI — status untuk Pengaturan ("AI bawaan Chrome: tersedia/tidak tersedia")
export async function statusAiBawaan() {
  const fake = globalThis.naraVisi?.fakeDeviceAi?.aiBawaan;
  if (fake) return fake.status ?? { tersedia: Boolean(fake.hasil), alasan: fake.hasil ? 'siap' : 'tiruan' };
  try {
    return (await offscreenKirim({ type: 'NV_AI_BAWAAN_STATUS' }))?.data ?? { tersedia: false, alasan: 'galat' };
  } catch {
    return { tersedia: false, alasan: 'galat' };
  }
}

// [PF-11] Chrome Built-in AI — deskripsi offline; tidak tersedia / gagal / > batas waktu → null (lewati diam-diam)
async function deskripsiAiBawaan(image, konteks) {
  const fake = globalThis.naraVisi?.fakeDeviceAi?.aiBawaan;
  if (fake) {
    fake.calls = (fake.calls ?? 0) + 1;
    return new Promise((resolve) => setTimeout(resolve, fake.delayMs ?? 0, fake.hasil ?? null));
  }
  const res = await tanpaGalatLama(offscreenKirim({ type: 'NV_AI_BAWAAN_DESKRIPSI', dataUrl: `data:${image.type};base64,${image.base64}`, konteks }), 25000);
  return res?.ok && res.data?.teks ? res.data : null;
}

/** Seperti tanpaGalat, dengan batas waktu sendiri (model di perangkat bisa butuh belasan detik). */
function tanpaGalatLama(promise, ms) {
  let timer;
  const habis = new Promise((resolve) => { timer = setTimeout(resolve, ms, null); });
  return Promise.race([promise.catch(() => null), habis]).finally(() => clearTimeout(timer));
}

// [PF-10] Florence-2 offline — status paket model di chrome.storage.local (izin, mengunduh/siap/gagal, persen)
const MODEL_KEY = 'modelOffline';
async function statusModel(paket) {
  const all = (await chrome.storage.local.get(MODEL_KEY))[MODEL_KEY] ?? {};
  return all[paket] ?? { izin: false, status: 'mati', persen: 0 };
}
async function simpanStatusModel(paket, patch) {
  const all = (await chrome.storage.local.get(MODEL_KEY))[MODEL_KEY] ?? {};
  all[paket] = { ...(all[paket] ?? { izin: false, status: 'mati', persen: 0 }), ...patch };
  await chrome.storage.local.set({ [MODEL_KEY]: all });
  return all[paket];
}

// [PF-10] Florence-2 offline — aksi dari Pengaturan: unduh (HANYA setelah konfirmasi yang dibacakan), hapus, status
async function modelOffline({ aksi, paket }) {
  if (!FITUR_MODEL_OFFLINE) throw new NvError('MESSAGE_REJECTED', 'Model offline tidak tersedia di versi ini.');
  if (!['florence', 'whisper'].includes(paket)) throw new NvError('MESSAGE_REJECTED', 'Paket model tidak dikenal.');
  if (aksi === 'status') {
    const res = await offscreenKirim({ type: 'NV_MODEL_STATUS', paket }).catch(() => null);
    return { ok: true, data: { ...(await statusModel(paket)), cache: res?.data ?? null } };
  }
  if (aksi === 'hapus') {
    await offscreenKirim({ type: 'NV_MODEL_HAPUS', paket }).catch(() => null);
    return { ok: true, data: await simpanStatusModel(paket, { izin: false, status: 'mati', persen: 0 }) };
  }
  if (aksi !== 'unduh') throw new NvError('MESSAGE_REJECTED', 'Pesan tidak dikenal.');
  await simpanStatusModel(paket, { izin: true, status: 'mengunduh', persen: 0 });
  const fake = globalThis.naraVisi?.fakeModelUnduh; // uji otomatis: tanpa unduhan sungguhan
  const res = fake ? await fake(paket) : await offscreenKirim({ type: 'NV_MODEL_UNDUH', paket }).catch((err) => ({ ok: false, message: String(err) }));
  if (!res?.ok) {
    await simpanStatusModel(paket, { status: 'gagal', pesan: String(res?.message || '').slice(0, 200) });
    await speakGuide('Unduhan model offline gagal. Periksa koneksi internet lalu coba lagi.');
    return { ok: false, code: 'MODEL_UNDUH_GAGAL', message: 'Unduhan model offline gagal.' };
  }
  await simpanStatusModel(paket, { status: 'siap', persen: 100, perangkat: res.data?.perangkat ?? null });
  await speakGuide(paket === 'florence' ? 'Model deskripsi offline siap dipakai.' : 'Model perintah suara offline siap dipakai.');
  return { ok: true, data: await statusModel(paket) };
}

// [PF-12] Perintah suara ("deteksi") — sinkronisasi pendengar di offscreen dengan status di chrome.storage.local & model Whisper
export async function sinkronPerintahSuara() {
  const aktif = await getPerintahSuara();
  if (!aktif) {
    if (await offscreenAda()) {
      await chrome.runtime.sendMessage({ target: 'offscreen', type: 'NV_SUARA_BERHENTI' }).catch(() => {});
    }
    return { aktif: false };
  }
  const whisperSiap = FITUR_MODEL_OFFLINE && (await statusModel('whisper')).status === 'siap';
  const res = await offscreenKirim({ type: 'NV_SUARA_MULAI', pakaiWhisper: whisperSiap }).catch((err) => ({ ok: false, message: String(err) }));
  if (ttsSedangBicara()) await kirimJedaSuara();
  return { aktif: Boolean(res?.ok), mode: res?.data?.mode ?? null };
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes[PERINTAH_SUARA_KEY] || changes.modelOffline)) {
    sinkronPerintahSuara().catch(() => {});
  }
});

// Pastikan pendengar suara tetap hidup saat membuka tab baru atau berpindah tab tanpa perlu klik ulang.
chrome.tabs.onActivated.addListener(() => {
  getPerintahSuara().then((aktif) => {
    if (aktif) return sinkronPerintahSuara();
    return null;
  }).catch(() => {});
});
chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.status !== 'complete') return;
  getPerintahSuara().then((aktif) => {
    if (aktif) return sinkronPerintahSuara();
    return null;
  }).catch(() => {});
});

// [PF-10] Florence-2 offline — cadangan kedua (setelah AI bawaan Chrome); hanya bila model sudah diunduh
async function deskripsiFlorence(image) {
  const fake = globalThis.naraVisi?.fakeDeviceAi?.florence;
  if (fake) {
    fake.calls = (fake.calls ?? 0) + 1;
    return new Promise((resolve) => setTimeout(resolve, fake.delayMs ?? 0, fake.hasil ?? null));
  }
  if (!FITUR_MODEL_OFFLINE || (await statusModel('florence')).status !== 'siap') return null;
  const res = await tanpaGalatLama(offscreenKirim({ type: 'NV_FLORENCE_DESKRIPSI', dataUrl: `data:${image.type};base64,${image.base64}` }), 65000);
  return res?.ok && res.data?.teks ? res.data : null;
}

// [PF-11] Chrome Built-in AI — urutan cadangan di perangkat setelah AI server gagal (sebelum lapis lokal)
/** @returns {Promise<{sumber: string, teks: string} | null>} */
async function cadanganPerangkat(image, konteks, lang) {
  if (lang !== 'id') return null; // instruksi & penerjemah di perangkat hanya untuk bahasa Indonesia
  const ai = await deskripsiAiBawaan(image, konteks);
  if (ai?.teks) return { sumber: 'Deskripsi dari AI bawaan Chrome (offline)', teks: ai.teks };
  const fl = await deskripsiFlorence(image);
  if (fl?.teks) return { sumber: 'Deskripsi offline (Florence-2)', teks: fl.teks };
  return null;
}

// [PF-07] Kode QR & barcode — tautan hasil pindaian disimpan di sini; panel hanya memegang token acak.
// Halaman web tidak bisa menyuruh NaraVisi membuka alamat sembarang: hanya tautan yang benar-benar terbaca dari QR,
// untuk tab yang sama, ≤ 10 menit, dan hanya http/https. Membuka tab baru hanya setelah konfirmasi di panel.
const QR_TOKEN_TTL_MS = 10 * 60 * 1000;
const qrTautan = new Map(); // token → { url, domain, tabId, kedaluwarsa }

export function simpanTautanQr(kode, tabId) {
  const now = Date.now();
  for (const [t, v] of qrTautan) if (v.kedaluwarsa < now) qrTautan.delete(t);
  return (kode ?? []).map((k) => {
    if (k?.jenis !== 'tautan' || !tautanAman(k.url) || tabId == null) {
      const { url: _buang, ...tanpaUrl } = k ?? {};
      return tanpaUrl;
    }
    const token = crypto.randomUUID();
    qrTautan.set(token, { url: tautanAman(k.url), domain: k.domain, tabId, kedaluwarsa: now + QR_TOKEN_TTL_MS });
    const { url: _buang, ...tanpaUrl } = k;
    return { ...tanpaUrl, token };
  });
}

// [PF-07] Kode QR & barcode — NV_QR_LINK: salin (kembalikan URL) atau buka tab baru (setelah konfirmasi di panel)
async function qrLink({ token, aksi }, sender) {
  const entri = typeof token === 'string' ? qrTautan.get(token) : null;
  if (!entri || entri.kedaluwarsa < Date.now() || entri.tabId !== sender?.tab?.id) {
    throw new NvError('QR_LINK_UNKNOWN', 'Tautan kode QR sudah tidak berlaku. Pilih gambarnya lagi.');
  }
  const url = tautanAman(entri.url);
  if (!url) throw new NvError('QR_LINK_UNSAFE', 'Tautan ini tidak aman dibuka.');
  if (aksi === 'salin') return { ok: true, data: { url, domain: entri.domain } };
  if (aksi !== 'buka') throw new NvError('MESSAGE_REJECTED', 'Pesan tidak dikenal.');
  await chrome.tabs.create({ url, openerTabId: sender.tab.id, index: (sender.tab.index ?? 0) + 1 });
  return { ok: true, data: { domain: entri.domain } };
}

// [PF-13] Cadangan AI cloud gratis — semua penyedia AI cloud penuh (AI_BUSY): pesan jelas sebelum hasil di perangkat
export const PEMBUKA_AI_PENUH = 'Layanan AI sedang penuh. Saya bacakan hasil pengenalan di perangkat Anda.';

const LOCAL_TIMEOUT_MS = 8000; // detektor macet (mis. perangkat sangat lambat) → anggap tidak ada hasil
// Galat yang boleh diganti deskripsi sederhana: server/AI gagal, kuota habis, offline. Bukan: belum masuk, gambar
// ditolak, atau AI_BLOCKED (filter keamanan; gambar sengaja tidak dideskripsikan).
const SIMPLE_FALLBACK_CODES = new Set([
  'BACKEND_UNREACHABLE', 'TIMEOUT', 'SERVER_ERROR', 'INTERNAL', 'AI_UNAVAILABLE', 'AI_TIMEOUT', 'AI_FAILED', 'AI_BUSY', 'QUOTA_EXCEEDED',
  'SERVER_STARTING', // server online belum bangun setelah ±90 dtk
  'BAD_RESPONSE', // alamat menjawab, tetapi bukan server NaraVisi
]);

// Uji otomatis dapat memasang detektor tiruan lewat globalThis.naraVisi.fakeDetector =
//   { hasil, delayMs, ocr: { hasil, delayMs }, qr: { hasil, delayMs } }  (ocr/qr tidak diisi → lapis itu tanpa hasil).
// Hanya service worker ini yang bisa mengisinya; halaman web tidak punya akses ke objek global service worker.
function tiruan(lapis) {
  const fake = globalThis.naraVisi?.fakeDetector;
  if (!fake) return undefined;
  const f = lapis === 'benda' ? fake : fake[lapis];
  if (!f) return Promise.resolve(null);
  f.calls = (f.calls ?? 0) + 1;
  return new Promise((resolve) => setTimeout(resolve, f.delayMs ?? 0, f.hasil ?? null));
}

/** Lapis lokal tidak pernah melempar galat: gagal atau terlalu lama → null. */
function tanpaGalat(promise) {
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(resolve, LOCAL_TIMEOUT_MS, null); });
  return Promise.race([promise.catch(() => null), timeout]).finally(() => clearTimeout(timer));
}

// [PF-05] Deteksi objek lokal — deteksi yang tidak pernah melempar galat: gagal atau terlalu lama → null
function localDetect(image) {
  return tiruan('benda') ?? tanpaGalat(detectObjects(image));
}

// [PF-06] Teks di gambar (OCR) — lapis tulisan: hanya hasil yang layak dibacakan (ada kalimat), selain itu null
function localOcr(image) {
  return (tiruan('ocr') ?? tanpaGalat(readText(image))).then((r) => (r?.kalimat ? r : null));
}

// [PF-07] Kode QR & barcode — lapis kode: tautan disimpan di service worker, panel hanya menerima token
function localQr(image, tabId) {
  return (tiruan('qr') ?? tanpaGalat(readCodes(image))).then((r) =>
    r?.kode?.length ? { ...r, kode: simpanTautanQr(r.kode, tabId) } : null);
}

/** Sakelar lapis lokal di Pengaturan (bawaan semuanya aktif). */
function opsiLokal(settings) {
  return {
    sebutWarna: settings.sebutWarna !== false,
    bacaTulisan: settings.bacaTulisan !== false,
    bacaQr: settings.bacaQr !== false,
    sebutOrientasi: settings.sebutOrientasi === true, // [PF-09] Orientasi — bawaan nonaktif
  };
}

// [PF-05] Deteksi objek lokal — keempat lapis berjalan PARALEL dengan AI: benda+warna, tulisan, kode QR
// Hasil dikirim ke panel berurutan (benda → tulisan → kode) begitu siap; panel yang memutuskan dibacakan atau tidak.
function runLocalLayers(image, opsi, reqId, sender) {
  const tabId = sender?.tab?.id;
  const benda = localDetect(image);
  const tulisan = opsi.bacaTulisan ? localOcr(image) : Promise.resolve(null);
  const kode = opsi.bacaQr ? localQr(image, tabId) : Promise.resolve(null);
  const kirim = (bagian, text, extra = {}) => {
    if (!text || typeof reqId !== 'string' || !reqId || reqId.length > 64 || tabId == null) return;
    const target = sender.documentId ? { documentId: sender.documentId } : { frameId: sender.frameId ?? 0 };
    chrome.tabs.sendMessage(tabId, { type: 'NV_QUICK', reqId, bagian, text, ...extra }, target).catch(() => {});
  };
  (async () => {
    kirim('benda', kalimatBenda(await benda, opsi));
    kirim('tulisan', (await tulisan)?.kalimat);
    const k = await kode;
    kirim('kode', k?.kalimat, { kode: (k?.kode ?? []).map(({ jenis, domain, token, format }) => ({ jenis, domain, token, format })) });
  })();
  return Promise.all([benda, tulisan, kode]).then(([b, t, k]) => ({ benda: b, tulisan: t, kode: k }));
}

// [PF-02] Baca berurutan — gambar hampir polos tanpa benda: periksa juga tulisan & kode QR sebelum dilewati
async function skipPlain(image, settings, sender) {
  const benda = await localDetect(image);
  if (!layakDilewati(benda)) return false; // ada benda / tidak polos / detektor gagal → tetap ke AI
  const opsi = opsiLokal(settings);
  const [tulisan, kode] = await Promise.all([
    opsi.bacaTulisan ? localOcr(image) : null,
    opsi.bacaQr ? localQr(image, sender?.tab?.id) : null,
  ]);
  return layakDilewatiLengkap({ benda, tulisan, kode });
}

// ---------------------------------------------------------------------------
// Memanggil REST API (RF-09, RF-10, RF-11, RF-13)
// ---------------------------------------------------------------------------
/** Petunjuk halaman dari content script (kurang tepercaya): hanya teks pendek pada kunci yang dikenal. */
function pageContext(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const out = {};
  for (const key of ['alt', 'caption', 'page_title']) {
    if (typeof raw[key] === 'string' && raw[key].trim()) out[key] = raw[key].trim().slice(0, 300);
  }
  return Object.keys(out).length ? out : undefined;
}

// [RF-09] Mengirim gambar ke AI — memanggil POST /api/v1/descriptions dengan token
// [RF-10] Menerima & menyimpan deskripsi — menerima deskripsi + sisa kuota dari server
// [PF-05] Deteksi objek lokal — kilat paralel dengan AI (manual), penyaring gambar polos (Baca berurutan), cadangan saat gagal
async function requestDescription({ src, dataUrl, pageUrl, auto, context, reqId }, sender) {
  // Persetujuan data (Chrome Web Store): tanpa "Setuju", gambar TIDAK dikirim; hanya hasil di perangkat.
  if ((await bacaPersetujuan())?.status !== 'setuju') return hanyaPerangkat({ src, dataUrl, auto, context }, sender);
  const session = await getSession();
  if (auto) {
    if (!['page', 'focus'].includes(auto)) throw new NvError('MESSAGE_REJECTED', 'Pesan tidak dikenal.');
    await autoGate(auto, sender, session); // mode otomatis tidak pernah membuka tab masuk
  }
  if (!session?.token) {
    throw new NvError('NOT_LOGGED_IN', await sendToLogin('Anda belum masuk. Halaman masuk dibuka.'), { spoken: true });
  }
  const tts = await getTts();
  const image = await normalizedImage({ src, dataUrl });
  const imageBase64 = image.base64;

  const settings = await getSettings();
  let local = null; // Promise gabungan lapis lokal (manual saja)
  let opsi = null;
  if (auto === 'page') {
    // Penyaring: tanpa benda, hampir polos, tanpa tulisan & QR → tidak dikirim ke AI, kuota & batas harian tidak terpakai.
    if (await skipPlain(image, settings, sender)) throw new NvError('AUTO_SKIPPED_PLAIN', 'Gambar hampir polos tanpa benda dikenali, dilewati.');
  } else if (!auto && settings.quickLocal) {
    opsi = opsiLokal(settings);
    local = runLocalLayers(image, opsi, reqId, sender); // berjalan bersamaan dengan permintaan ke AI
  }

  let data;
  try {
    data = await apiFetch('/descriptions', {
      method: 'POST',
      timeoutMs: 30000,
      bangunkan: true, // lama tidak dipakai (> 10 menit) → /health dulu agar server online bangun sebelum gambar dikirim
      // Server tidur: dibacakan + ditulis di area pesan panel; mode otomatis diam (tidak menyela pembaca layar).
      onWaking: auto ? null : (text) => wakeNotice(text, sender),
      body: {
        image_base64: imageBase64,
        image_url: src && !src.startsWith('data:') && !src.startsWith('blob:') ? src : null,
        page_url: pageUrl,
        lang: tts.bahasa_deskripsi,
        context: pageContext(context),
      },
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && !auto) {
      throw new NvError(err.code, await sendToLogin('Sesi berakhir. Halaman masuk dibuka.'), { spoken: true });
    }
    const code = err.code || 'SERVER_ERROR';
    // Cadangan PF-05: tidak memanggil server, jadi tidak memotong kuota dan tidak masuk riwayat.
    let sederhana = null;
    if (SIMPLE_FALLBACK_CODES.has(code) && !auto) {
      // Urutan cadangan: AI di perangkat (PF-11, PF-10) → lapis lokal. Info kode QR lokal tetap ditambahkan.
      const perangkat = await cadanganPerangkat(image, pageContext(context), tts.bahasa_deskripsi);
      const lokal = local ? await local : null;
      if (perangkat) sederhana = [`${perangkat.sumber}: ${perangkat.teks}`, opsi?.bacaQr !== false ? lokal?.kode?.kalimat : null].filter(Boolean).join(' ');
      else if (lokal) sederhana = kalimatSederhanaLengkap(lokal, opsi);
    }
    const pembuka = sederhana && code === 'AI_BUSY' ? PEMBUKA_AI_PENUH : null;
    throw new NvError(code, err.message, { sederhana, pembuka });
  }
  if (auto) await countAutoUse();

  // Simpan sisa kuota terbaru ke sesi agar popup langsung akurat.
  if (data.kuota && session.user) {
    await setSession({ ...session, user: { ...session.user, kuota: data.kuota } });
  }
  return data;
}

// Pesan bila pengguna belum/tidak menyetujui pengiriman gambar.
export const PEMBUKA_TANPA_PERSETUJUAN = 'Gambar tidak dikirim ke server. Hasil pengenalan di perangkat:';
const PESAN_TANPA_PERSETUJUAN =
  'Gambar tidak dikirim ke server karena pengiriman data belum disetujui. Ubah di Pengaturan, bagian Data dan privasi.';

// [PF-05] Deteksi objek lokal — tanpa persetujuan: semua lapis di perangkat, tanpa akun, tanpa kuota, tanpa riwayat
async function hanyaPerangkat({ src, dataUrl, auto, context }, sender) {
  if (auto) throw new NvError('CONSENT_REQUIRED', 'Mode otomatis butuh persetujuan pengiriman gambar.');
  const tts = await getTts();
  const settings = await getSettings();
  const image = await normalizedImage({ src, dataUrl });
  const opsi = opsiLokal(settings);
  const lokalJalan = runLocalLayers(image, opsi, null, sender); // tanpa reqId: dibacakan SEKALI sebagai satu hasil
  const perangkat = await cadanganPerangkat(image, pageContext(context), tts.bahasa_deskripsi);
  const lokal = await lokalJalan;
  let sederhana = null;
  if (perangkat) sederhana = [`${perangkat.sumber}: ${perangkat.teks}`, opsi.bacaQr ? lokal?.kode?.kalimat : null].filter(Boolean).join(' ');
  else if (lokal) sederhana = kalimatSederhanaLengkap(lokal, opsi);
  throw new NvError('CONSENT_REQUIRED', PESAN_TANPA_PERSETUJUAN, { sederhana, pembuka: sederhana ? PEMBUKA_TANPA_PERSETUJUAN : null });
}

/** "Server sedang dinyalakan…" → suara pemandu + live region panel di tab pengirim. */
async function wakeNotice(text, sender) {
  await speakGuide(text);
  const tabId = sender?.tab?.id;
  if (tabId == null) return;
  const target = sender.documentId ? { documentId: sender.documentId } : { frameId: sender.frameId ?? 0 };
  await chrome.tabs.sendMessage(tabId, { type: 'NV_LIVE', text }, target).catch(() => {});
}

// [RF-20] Melaporkan deskripsi — mengirim laporan ke POST /api/v1/reports
async function sendReport({ riwayatId, kategori, catatan }) {
  const text = (v) => (typeof v === 'string' ? v.slice(0, 1000) : undefined);
  try {
    return await apiFetch('/reports', { method: 'POST', body: { riwayat_id: riwayatId, kategori: text(kategori), catatan: text(catatan) || undefined } });
  } catch (err) {
    throw new NvError(err.code || 'SERVER_ERROR', err.message);
  }
}

// [RNF-12] Info saat AI/server mati — memeriksa server & layanan AI untuk pesan status
async function backendHealth() {
  const { apiBase } = await getSettings();
  try {
    const res = await fetch(`${apiBase}/health`, { headers: serverHeaders(apiBase), signal: AbortSignal.timeout(4000) });
    if (!res.ok) return { ok: false, apiBase };
    return { ok: true, apiBase, ...(await res.json()) };
  } catch {
    return { ok: false, apiBase };
  }
}

// Font panel (Atkinson Hyperlegible) dikirim sebagai byte ke content script, supaya berkas font
// tidak perlu dijadikan web_accessible_resources (yang memungkinkan situs mendeteksi NaraVisi).
const FONT_WEIGHTS = [400, 700];
let fontCache = null;

function fontPayload() {
  fontCache ??= Promise.all(
    FONT_WEIGHTS.map(async (weight) => {
      const res = await fetch(chrome.runtime.getURL(`fonts/atkinson-hyperlegible-${weight}.woff2`));
      return { weight, base64: bytesToBase64(new Uint8Array(await res.arrayBuffer())) };
    }),
  ).catch((err) => {
    fontCache = null;
    throw err;
  });
  return fontCache;
}

const PAGES = {
  riwayat: 'pages/riwayat.html',
  pengaturan: 'pages/pengaturan.html',
  premium: 'pages/premium.html',
  profil: 'pages/profil.html',
  masuk: 'pages/selamat-datang.html#masuk',
  persetujuan: 'pages/selamat-datang.html#persetujuan',
  pintasan: 'pages/pengaturan.html#pintasan',
  selamatDatang: 'pages/selamat-datang.html',
};

async function openPage(name) {
  const path = PAGES[name];
  if (!path) return { ok: false };
  await chrome.tabs.create({ url: chrome.runtime.getURL(path) });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Pesan dari content script & popup
// ---------------------------------------------------------------------------
// Tipe pesan yang diterima, per jenis pengirim. Content script berjalan di dalam halaman web
// (kurang tepercaya), jadi hanya boleh memakai yang dibutuhkan panel; token tidak pernah dikirim balik.
const CONTENT_SCRIPT_TYPES = new Set(['NV_DESCRIBE', 'NV_REPORT', 'NV_GET_TTS', 'NV_OPEN_PAGE', 'NV_FONTS', 'NV_QR_LINK', 'NV_TTS_STATE']);
const EXTENSION_PAGE_TYPES = new Set([
  ...CONTENT_SCRIPT_TYPES,
  'NV_STATUS_AI_PERANGKAT',
  'NV_MODEL_OFFLINE',
  'NV_MODEL_PROGRES',
  'NV_TOGGLE_ACTIVE',
  'NV_HEALTH',
  'NV_REFRESH_PROFILE',
  'NV_SPEAK',
  'NV_SUARA_TERDETEKSI',
  'NV_SUARA_STATUS',
]);
const EXTENSION_ORIGIN = chrome.runtime.getURL('');

// [RNF-09] Autentikasi token — hanya pesan dari extension sendiri yang dilayani; token tak pernah sampai ke situs
/** 'sender' = pengirim tidak dikenal, 'type' = tipe tidak dikenal/tidak diizinkan, null = boleh. */
export function rejectReason(message, sender) {
  if (!sender || sender.id !== chrome.runtime.id) return 'sender';
  const fromExtensionPage = typeof sender.url === 'string' && sender.url.startsWith(EXTENSION_ORIGIN);
  const allowed = fromExtensionPage ? EXTENSION_PAGE_TYPES : CONTENT_SCRIPT_TYPES;
  return allowed.has(message?.type) ? null : 'type';
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const rejected = rejectReason(message, sender);
  if (rejected === 'sender') return false; // abaikan tanpa jawaban
  if (rejected === 'type') {
    sendResponse({ ok: false, code: 'MESSAGE_REJECTED', message: 'Pesan tidak dikenal.' });
    return false;
  }

  const handle = async () => {
    switch (message?.type) {
      case 'NV_DESCRIBE': {
        const data = await requestDescription(message, sender);
        if (message.auto === 'focus') await speakGuide(`Deskripsi NaraVisi: ${data.text}`);
        return { ok: true, data };
      }
      case 'NV_TOGGLE_ACTIVE':
        return toggleActiveTab();
      case 'NV_HEALTH':
        return backendHealth();
      case 'NV_REPORT':
        return { ok: true, data: await sendReport(message) };
      case 'NV_GET_TTS':
        return { ok: true, data: await getTts(), loggedIn: Boolean((await getSession())?.token) };
      case 'NV_OPEN_PAGE':
        return openPage(message.page);
      case 'NV_QR_LINK':
        return qrLink(message, sender);
      case 'NV_MODEL_OFFLINE':
        return modelOffline(message);
      case 'NV_MODEL_PROGRES':
        if (['florence', 'whisper'].includes(message.paket) && Number.isFinite(message.persen)) {
          await simpanStatusModel(message.paket, { persen: Math.max(0, Math.min(99, Math.round(message.persen))) });
        }
        return { ok: true };
      case 'NV_STATUS_AI_PERANGKAT':
        return { ok: true, data: { aiBawaan: await statusAiBawaan() } };
      case 'NV_FONTS':
        return { ok: true, data: await fontPayload() };
      case 'NV_REFRESH_PROFILE':
        return { ok: true, data: await refreshProfile() };
      case 'NV_SPEAK':
        if (typeof message.text !== 'string' || !message.text.trim()) return { ok: false };
        await speakGuide(message.text.slice(0, 500));
        return { ok: true };
      case 'NV_TTS_STATE':
        contentTtsAktif = Boolean(message.speaking);
        clearTimeout(contentTtsTimer);
        if (contentTtsAktif) {
          contentTtsTimer = setTimeout(() => {
            contentTtsAktif = false;
            void kirimJedaSuara();
          }, 30000);
        }
        await kirimJedaSuara();
        return { ok: true };
      case 'NV_SUARA_TERDETEKSI': {
        const perintah = message.perintah?.aksi ? message.perintah : uraiPerintahSuara(message.teks);
        if (!perintah || !(await getPerintahSuara()) || ttsSedangBicara()) return { ok: false, ignored: true };
        return jalankanPerintahNavigasi(perintah);
      }
      case 'NV_SUARA_STATUS':
        if (['izin_ditolak', 'tanpa_mikrofon', 'tidak_didukung'].includes(message.status)) {
          await setPerintahSuara(false);
          const pesanStatus =
            message.status === 'izin_ditolak'
              ? 'Izin mikrofon untuk perintah suara ditolak. Periksa pengaturan mikrofon browser.'
              : message.status === 'tanpa_mikrofon'
                ? 'Mikrofon tidak ditemukan untuk perintah suara.'
                : 'Pengenalan ucapan tidak didukung di browser ini.';
          await speakGuide(pesanStatus);
        }
        return { ok: true };
      default:
        return { ok: false, code: 'MESSAGE_REJECTED', message: 'Pesan tidak dikenal.' };
    }
  };

  handle()
    .then(sendResponse)
    .catch((err) =>
      sendResponse({
        ok: false,
        code: err.code || 'UNKNOWN',
        message: err.message || 'Terjadi kesalahan.',
        spoken: Boolean(err.spoken),
        sisa: err.sisa,
        sederhana: err.sederhana,
        pembuka: err.pembuka,
      }),
    );
  return true; // respons asinkron
});

// Dipakai pengujian otomatis (Playwright) untuk memicu panel tanpa shortcut.
globalThis.naraVisi = {
  togglePanel, toggleActiveTab, openPage, handleScanCommand, onCommand, announceImageCount, spokenLog, rejectReason,
  autoDescribePage, enableFocusDescribe, startupGreeting, isExcluded, autoLog, autoBlockedReason, detectObjects, detectImage,
  readCodes, readCodesImage, simpanTautanQr, qrLink, readText, readTextImage, warmOcr, statusAiBawaan, modelOffline, statusModel,
  backendHealth, WAKE, normalizedImage, sinkronPerintahSuara,
};
