# Matriks Keterlacakan NaraVisi

Pembaruan: 29 November 2026 · Acuan: SRS & SDD **v1.3** (`docs/srs-sdd/`) · Versi aplikasi 1.1.0.

Setiap kebutuhan ditelusuri dari SRS → use case → kode (berkas & fungsi utama) → kasus uji **black box**
(`docs/testing/BLACKBOX_NaraVisi.md`, ID `BB-…`) → fungsi yang dianalisis **white box**
(`docs/testing/WHITEBOX_NaraVisi.md`, F1–F7) → status. Lokasi baris lengkap ada di `docs/PETA_KODE.md`; penanda di kode
berbentuk `[RF-xx]` / `[PF-xx]` dan diperiksa `cd backend && npm run cek:penanda`.

Singkatan berkas: `ext/` = `extension/`, `ct` = `extension/content/content.js`, `bg` = `extension/background.js`,
`svc/` = `backend/src/services/`, `ai/` = `ai-service/app/`.

Status: **✅** semua kasus otomatis lulus (29 Nov 2026) · **⏳** ada kasus [UJI MANUAL] yang belum dijalankan ·
**❌** belum diimplementasikan.

White box: F1 `login` · F2 `decodeImagePayload` · F3 `increment`/`reserve` · F4 `handleNotification` ·
F5 `deleteUser` + `assertNotLastAdmin` · F6 `CaptionRouter.describe` · F7 `urutkanBaris`.

## 1. Kebutuhan fungsional SRS (RF-01..RF-30)

| RF | Kebutuhan | Use case | Kode (berkas : fungsi) | Black box | White box | Status |
|---|---|---|---|---|---|---|
| RF-01 | Registrasi akun | UC-AKUN-01 | `ext/shared/auth-forms.js` : `mountAuthForms` → `svc/accountService.js` : `register`, `createUser`; `backend/src/lib/validate.js` : `email`, `password` | BB-01-01..07 | – | ✅ |
| RF-02 | Lihat profil | UC-AKUN-02 | `ext/pages/profil.js` : `load` → `svc/accountService.js` : `profile` | BB-02-01..03 | – | ✅ |
| RF-03 | Ubah profil | UC-AKUN-03 | `ext/pages/profil.js` : `editCard` → `svc/accountService.js` : `updateProfile` | BB-03-01..05 | – | ✅ |
| RF-04 | Hapus akun | UC-AKUN-04 | `ext/pages/profil.js` : `dangerCard` → `svc/accountService.js` : `deleteAccount` | BB-04-01..02 | – | ✅ |
| RF-05 | Login | UC-AKUN-05 | `ext/shared/auth-forms.js` → `svc/accountService.js` : `login`; `backend/src/lib/rateLimit.js` : `createFailureLimiter` | BB-05-01..06 | **F1** (V(G)=6) | ✅ |
| RF-06 | Memindai gambar | UC-GBR-01 | `bg` : `handleScanCommand`, `togglePanel`; `ct` : `scanImages`, `inspect`, `isNoise` | BB-06-01..05 | – | ✅ |
| RF-07 | Menampilkan gambar terdeteksi | UC-GBR-02 | `ct` : `renderList`, `readingOrder`, `cssReordered`, `markImages` | BB-07-01..03 | – | ✅ |
| RF-08 | Memilih gambar | UC-GBR-03 | `ct` : `select`, `onKeyDown` | BB-08-01..02 | – | ⏳ (BB-08-02 NVDA) |
| RF-09 | Mengirim gambar ke AI (kuota) | UC-GBR-04 | `bg` : `requestDescription`, `normalizedImage`, `fetchImageBlob`, `normalizeBlob`; `svc/descriptionService.js` : `describe`; `backend/src/lib/image.js` : `decodeImagePayload`; `svc/quotaService.js` : `reserve`, `increment` | BB-09-01..11 | **F2** (V(G)=15), **F3** (V(G)=5) | ✅ |
| RF-10 | Menerima & menyimpan deskripsi | UC-GBR-05 | `svc/descriptionService.js` : `describe`; `svc/aiClient.js` : `caption`; `ai/service.py` : `CaptionRouter.describe`; `ai/gemini.py` | BB-10-01..06 | **F6** (V(G)=9) | ⏳ (BB-10-06 model asli) |
| RF-11 | Menampilkan deskripsi teks | UC-GBR-06 | `ct` : `showResult`, `describeCurrent`, `applyAlt` | BB-11-01..02 | – | ✅ |
| RF-12 | Membacakan + kontrol suara | UC-GBR-07 | `ct` : `speak`, `togglePause`, `stopSpeech`, `play` | BB-12-01..02 | – | ⏳ (BB-12-02 suara nyata) |
| RF-13 | Menyimpan riwayat | UC-RWY-01 | `svc/historyService.js` : `save` (dari `describe`) | BB-13-01..02 | – | ✅ |
| RF-14 | Daftar riwayat (Gratis 7 hari) | UC-RWY-02 | `ext/pages/riwayat.js` : `load` → `svc/historyService.js` : `list`, `cutoff` | BB-14-01..05 | – | ✅ |
| RF-15 | Detail riwayat + putar ulang | UC-RWY-03 | `ext/pages/riwayat.js` : `loadDetail` → `svc/historyService.js` : `get`, `findVisible` | BB-15-01..02 | – | ✅ |
| RF-16 | Hapus riwayat | UC-RWY-04 | `ext/pages/riwayat.js` : `remove`, `removeAll` → `svc/historyService.js` : `remove`, `removeAll` | BB-16-01..03 | – | ✅ |
| RF-17 | Halaman pengaturan | UC-AKS-01 | `ext/pages/pengaturan.js` : `render` → `svc/settingsService.js` : `get`, `ensureRow` | BB-17-01..02 | – | ✅ |
| RF-18 | Ubah bahasa & pintasan | UC-AKS-02 | `ext/pages/pengaturan.js`; `ext/shared/guide.js` : `currentShortcut`; `svc/settingsService.js` : `update`, `normalizeShortcut` | BB-18-01..03 | – | ✅ |
| RF-19 | Kecepatan, nada, jenis suara | UC-AKS-03 | `ext/pages/pengaturan.js` (`voicesFor`, `populateVoices`, `syncLocalTts`); `ext/pages/common.js` (`muatDaftarSuara`, `cocokkanSuara`); `ct` (`muatDaftarSuara`, `cocokkanSuara`, `speak`); `bg` (`pilihSuaraChromeTts`); `svc/settingsService.js` : `update` | BB-19-01..04, BB-SUA-01..02 | – | ✅ |
| RF-20 | Melaporkan deskripsi | UC-LAP-01 | `ct` : `openReport`, `onReportSubmit`; `svc/reportService.js` : `create` | BB-20-01..04 | – | ✅ |
| RF-21 | Admin: daftar laporan | UC-LAP-02 | `backend/public/admin/admin.js` : `loadReports` → `svc/reportService.js` : `list` | BB-21-01..02 | – | ✅ |
| RF-22 | Admin: ubah status laporan | UC-LAP-03 | `admin.js` : `openReview` → `svc/reportService.js` : `updateStatus` | BB-22-01..02 | – | ✅ |
| RF-23 | Daftar paket Premium | UC-PRM-01 | `ext/pages/premium.js` : `load` → `svc/paymentService.js` : `listPlans` | BB-23-01..02 | – | ✅ |
| RF-24 | Memilih paket | UC-PRM-02 | `ext/pages/premium.js` : `buy` → `svc/paymentService.js` : `create` | BB-24-01..03 | – | ✅ |
| RF-25 | Pembayaran & aktivasi (Midtrans **Sandbox**) | UC-PRM-03 | `svc/paymentService.js` : `handleNotification`, `applyStatus`, `get`; `svc/midtransClient.js` : `verifySignature`, `getStatus`, `mapMidtransStatus` | BB-25-01..12 | **F4** (V(G)=9) | ⏳ (BB-25-11..12 Sandbox nyata) |
| RF-26 | Status & masa aktif langganan | UC-PRM-04 | `svc/subscriptionService.js` : `status`, `activate`; `svc/quotaService.js` : `summary` | BB-26-01..04 | F3 (kuota tanpa batas Premium) | ✅ |
| RF-27 | Admin: tambah pengguna | UC-ADM-01 | `admin.js` : `openUserDialog` → `svc/adminService.js` : `createUser` | BB-27-01..02 | – | ✅ |
| RF-28 | Admin: daftar pengguna | UC-ADM-02 | `admin.js` : `loadUsers` → `svc/adminService.js` : `listUsers`, `getUser` | BB-28-01..02 | – | ✅ |
| RF-29 | Admin: ubah pengguna | UC-ADM-03 | `svc/adminService.js` : `updateUser`, `assertNotLastAdmin` | BB-29-01..05 | F5 (`assertNotLastAdmin`) | ✅ |
| RF-30 | Admin: hapus pengguna | UC-ADM-04 | `admin.js` : `confirmDelete` → `svc/adminService.js` : `deleteUser`, `assertNotLastAdmin` | BB-30-01..06 | **F5** (V(G)=7) | ✅ |

## 2. Kebutuhan tambahan (PF-01..PF-13, SRS v1.3 bagian 4.3)

| PF | Kebutuhan | Use case | Kode (berkas : fungsi) | Black box | White box | Status |
|---|---|---|---|---|---|---|
| PF-01 | Pemandu suara | UC-GBR-01, UC-AKUN-05 | `bg` : `speakGuide`, `announceImageCount`, `startupGreeting`; `ext/shared/guide.js` : `welcomeText`, `imageCountText` | BB-PF01-01..04 | – | ⏳ (BB-PF01-04 suara nyata) |
| PF-02 | Baca berurutan | UC-GBR-04 | `bg` : `autoDescribePage`, `autoGate`, `isExcluded`; `ct` : `autoDescribe`, `pump`; `ext/pages/pengaturan.js` : `askConsent` | BB-PF02-01..04 | – | ✅ |
| PF-03 | Deskripsi ke `alt` | UC-GBR-06 | `ct` : `applyAlt`, `isMeaningfulAlt` | BB-PF03-01 | – | ✅ |
| PF-04 | Cadangan AI Gemini → BLIP | UC-GBR-05 | `ai/service.py` : `CaptionRouter.describe`, `FallbackSlot`; `ai/main.py` : `build_service` | BB-PF04-01..04 | **F6** | ⏳ (BB-PF04-04 model asli) |
| PF-05 | Deteksi benda lokal + kilat | UC-LOK-01 | `ext/offscreen/deteksi-objek.js` : `muatDetektor`, `deteksiObjek`; `ext/shared/deteksi.js` : `gabungkanObjek`, `kalimatKilat`; `bg` : `runLocalLayers` | BB-PF05-01..04 | – | ✅ |
| PF-06 | Tulisan di gambar (OCR) | UC-LOK-01 | `ext/offscreen/baca-teks.js` : `bacaTeks`; `ext/shared/ocr.js` : `rapikanTeks`, `urutkanBaris`, `kataBermakna` | BB-PF06-01..02 | **F7** (V(G)=4) | ✅ |
| PF-07 | Kode QR & barcode | UC-LOK-01 | `ext/offscreen/kode-qr.js` : `bacaKode`; `ext/shared/qr.js` : `golongkanKode`, `tautanAman`; `bg` : `qrLink` | BB-PF07-01..02 | – | ✅ |
| PF-08 | Warna dominan | UC-LOK-01 | `ext/shared/warna.js` : `warnaDominan`, `kalimatWarna` | BB-PF08-01..02 | – | ✅ |
| PF-09 | Orientasi | UC-LOK-01 | `ext/shared/orientasi.js` : `orientasi`, `kalimatOrientasi` | BB-PF09-01 | – | ✅ |
| PF-10 | Florence-2 offline | UC-LOK-02, UC-LOK-03 | `ext/offscreen/florence.js` : `unduhFlorence`, `deskripsiFlorence`; `ext/offscreen/model-offline.js`; `ext/shared/paket-model.js` : `PAKET` | BB-PF10-01..02 | – | ⏳ (BB-PF10-02 unduhan asli) |
| PF-11 | AI bawaan Chrome | UC-LOK-02 | `ext/offscreen/ai-bawaan.js` : `statusAiBawaan`, `deskripsiAiBawaan`; `ext/shared/deskripsi-ai.js`; `bg` : `cadanganPerangkat` | BB-PF11-01..02 | – | ⏳ (BB-PF11-02 Gemini Nano asli) |
| PF-12 | Perintah suara ("deteksi") | – | `ext/shared/perintah-suara.js` : `cocokPerintahDeteksi`, `aktifkanPerintahSuara`; `ext/offscreen/perintah-suara.js` : `mulaiPerintahSuara` (Web Speech API `id-ID`), `setJedaPerintahSuara`; `bg` : `sinkronPerintahSuara`, `kirimJedaSuara`, `handleScanCommand`; `ct` : `setTts` | BB-PF12-01..03 | **F19** (V(G)=4) | ⏳ (BB-PF12-02..03 mikrofon nyata) |
| PF-13 | Rantai AI cloud gratis | UC-GBR-05 | `ai/config.py` : `parse_chain`; `ai/cloud.py` : `OpenAICompatCaptioner`; `ai/service.py` : `CaptionRouter`; `ai/main.py` : `/health` | BB-PF13-01..02 | **F6** | ✅ |

## 3. Kebutuhan non-fungsional baru di v1.3

| RNF | Kebutuhan | Bukti |
|---|---|---|
| RNF-14 | Pemrosesan lokal tanpa mengirim gambar; model besar hanya atas izin | e2e "PF-06: … tanpa CDN", "PF-10: Florence-2 — tanpa izin tidak mengunduh …"; `docs/KEBIJAKAN_PRIVASI.md` bagian 1 |
| RNF-15 | Pihak ketiga AI diungkapkan; penyedia tanpa kunci tidak dipakai; kunci tidak bocor | pytest `test_provider_tanpa_kunci_dilewati_otomatis`, `test_load_settings_rantai_dan_kunci_tidak_tercetak`, `test_kunci_disamarkan_di_pesan_galat`; `docs/KEBIJAKAN_PRIVASI.md` bagian 3 |

RNF-01..RNF-13 beserta buktinya: `docs/PENGUJIAN.md` bagian 3.

## 4. Ringkasan

| | Jumlah | ✅ | ⏳ manual | ❌ |
|---|---|---|---|---|
| RF | 30 | 26 | 4 (RF-08, RF-10, RF-12, RF-25) | 0 |
| PF | 13 | 8 | 5 (PF-01, PF-04, PF-10, PF-11, PF-12) | 0 |

Setiap RF dan PF yang sudah diimplementasikan memiliki penanda di kode dan minimal satu tes otomatis yang lulus;
tanda ⏳ hanya berarti masih ada kasus tambahan yang perlu dibuktikan manusia (`docs/testing/PANDUAN_UJI_MANUAL.md`).
