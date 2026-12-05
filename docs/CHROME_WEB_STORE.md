# Mengirim NaraVisi 1.2.5 ke Chrome Web Store

Panduan untuk **pemilik proyek**. Semua langkah di Chrome Web Store Developer Dashboard dikerjakan sendiri dengan akun
Google Anda; tidak ada yang dikerjakan otomatis. Item toko: ID **`hnkmbjadckjfebebneacogbgeldiffkn`** (ID ZIP GitHub
Release: `lmiclmfijkhmammedbldehbpbbfmhhme`).

## 1. Penolakan 1.2.1 dan perbaikannya

| | |
|---|---|
| Tanggal | 5 Desember 2026 |
| Versi | 1.2.1 |
| Alasan | Kode yang di-host jarak jauh pada item Manifest V3 |
| Penyebab (dibuktikan audit) | Bundel pihak ketiga di `extension/vendor/` memuat **4 alamat kode di cdn.jsdelivr.net**: worker & inti WASM Tesseract.js dan data bahasanya, serta file `.mjs`/`.wasm` ONNX Runtime di Transformers.js. Alamat itu bawaan pustaka (dipakai bila jalur lokal tidak diisi), jadi peninjau menganggap extension *dapat* memuat kode dari luar paket. |
| Perbaikan | (1) Semua pustaka diarahkan ke berkas lokal: ORT `wasmPaths` → `vendor/transformers/`, Tesseract `workerPath`/`corePath`/`langPath` → `vendor/tesseract*`, MediaPipe `FilesetResolver` → `vendor/mediapipe`. (2) Alamat CDN **dihapus dari bundel** oleh `scripts/tambal-vendor.mjs` (otomatis setelah `npm run vendor`, gagal bila pola berubah). (3) `npm run audit:remote-code` memeriksa setiap URL dan konstruksi dinamis; dijalankan otomatis pada setiap build dan **membatalkan build** bila ada kode jarak jauh. (4) Uji e2e `e2e/tanpa-cdn.mjs`: OCR, deteksi benda, dan Florence-2 berjalan dengan semua CDN diblokir; log jaringan Chromium membuktikan 0 permintaan CDN. |
| Bukti | `docs/testing/LAMPIRAN/audit-remote-code-1.2.2.md` |

### Penolakan 1.2.3 (Blue Argon) dan perbaikannya di 1.2.4

| | |
|---|---|
| Tanggal | 5 Desember 2026 |
| Versi | 1.2.3 (1.2.2 juga tidak lolos) |
| Alasan | Kebijakan Konten — "Menyertakan kode yang dihosting dari jarak jauh dalam item Manifes V3" |
| Penyebab (paling mungkin) | Audit 1.2.3 sudah bersih dari CDN kode. Yang tersisa: **Transformers.js + ONNX Runtime** yang mengunduh **model Florence-2 dari huggingface.co** saat berjalan (PF-10). Walau yang diunduh hanya bobot model (DATA), pustaka ML + unduhan model dari luar paket dinilai peninjau sebagai kode jarak jauh. |
| Perbaikan | Paket toko (`--toko`) **tanpa model offline sama sekali**: tanpa `vendor/transformers/`, tanpa `offscreen/florence.js`, `offscreen/model-offline.js`, `shared/paket-model.js`, `pages/pengaturan-model.js`, dan `FITUR_MODEL_OFFLINE = false` (`shared/config.js`). Modul model dimuat dinamis hanya bila tanda itu `true`. Audit `--toko` GAGAL bila masih ada Transformers.js, berkas model, atau sebutan `huggingface.co`/`hf.co`. ZIP GitHub Releases (`--key`) tetap lengkap dengan Florence-2. Paket toko 16,3 → 9,8 MB. |
| Uji | 126/126 tes unit, 142/142 skenario e2e, `e2e/tanpa-cdn.mjs --zip dist/naravisi-extension-1.2.4-edge.zip --tanpa-florence` 4/4 (OCR & deteksi benda jalan dengan semua host diblokir, 0 permintaan jaringan dari extension). |

## 2. Membuat paket toko

```powershell
npm install
npm run build:extension -- --api https://<proyek>.vercel.app --toko
```

Hasil: `dist/naravisi-extension-1.2.5-edge.zip` (satu paket `--toko` untuk Chrome Web Store dan Edge Add-ons; nama persis dicetak saat build). Build mencetak
`Audit   : kode jarak jauh BERSIH (scripts/audit-remote-code.mjs)`; bila tidak BERSIH, ZIP dihapus dan build gagal.
Pemeriksaan ulang kapan saja: `npm run audit:remote-code -- --toko`.

`--toko` tidak memasang field `key` (toko memberi ID sendiri). Paket: tanpa `.pem`/`.env`, tanpa berkas tes/dokumen
internal; kode NaraVisi sendiri **tidak diobfuskasi** (bundel pihak ketiga tetap seperti diterbitkan pembuatnya, hanya
alamat CDN-nya ditambal); CSP `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'` (tanpa `unsafe-eval`, tanpa
host luar); **tanpa model offline** (Florence-2/Whisper, Transformers.js — lihat penolakan 1.2.3); `<all_urls>` opsional; versi 1.2.5.

## 3. Evaluasi izin minimal

| Izin | Keputusan | Alasan |
|---|---|---|
| `<all_urls>` (host) | **1.2.5: paket toko → `optional_host_permissions`**, diminta sekali saat pengguna menekan Setuju (`shared/izin-situs.js`). ZIP Releases tetap `host_permissions`. | Izin host wajib yang luas = tinjauan mendalam (bisa berminggu-minggu). Lihat di bawah. |
| `activeTab` | Tetap | Panel dibuka di tab aktif saat pengguna menekan Alt+Shift+K/ikon. |
| `scripting` | Tetap | Menyuntik panel & pemindai gambar (content script tidak dipasang permanen di `content_scripts`). |
| `storage` | Tetap | Sesi, pengaturan, pilihan persetujuan; tidak dapat dibaca situs web. |
| `tts` | Tetap | Inti produk: semua keluaran dibacakan. |
| `offscreen` | Tetap | Pemrosesan di perangkat (MediaPipe, Tesseract, jsQR, Florence-2) butuh dokumen DOM/WebGPU; service worker tidak punya. |

**Perubahan 1.2.5 (5 Des 2026).** Agar tidak masuk tinjauan mendalam, paket `--toko` memindahkan `<all_urls>` ke
`optional_host_permissions`. Izin diminta **sekali untuk semua situs** (bukan per domain CDN) di klik **Setuju dan
lanjutkan** (tab sambutan) atau saat mengaktifkan persetujuan / Baca berurutan / deskripsi saat fokus di Pengaturan.
Ditolak → panel tetap terbuka lewat `activeTab`; gambar CDN tanpa CORS memberi pesan `SITE_ACCESS_REQUIRED` yang
mengarahkan ke tombol **Izinkan akses gambar di semua situs** (Pengaturan → Data dan privasi). Audit `--toko` GAGAL
bila masih ada izin host luas di `host_permissions`/`content_scripts`.

**Alasan lama (≤ 1.2.4) `<all_urls>` dibuat wajib.** `activeTab` hanya memberi akses ke *origin tab itu sendiri*,
sementara gambar di situs berita/marketplace hampir selalu dilayani dari domain lain (CDN). Service worker harus
mengambil byte gambar yang dipilih pengguna dari domain itu; tanpa izin host permintaannya ditolak CORS, dan menyalin
lewat kanvas di halaman juga gagal (kanvas "tainted"). Tiga fitur juga berjalan **tanpa klik ikon** (jadi tidak
mendapat `activeTab`): pengumuman jumlah gambar saat halaman dibuka, *Baca berurutan*, dan *Deskripsi saat fokus*.
Meminta izin opsional saat pemakaian pertama menampilkan dialog izin Chrome di tengah alur suara pembaca layar
(pengguna utama NaraVisi adalah tunanetra), dan setiap domain CDN baru akan memicu dialog lagi. Pengamanannya:
tidak ada `content_scripts` permanen; panel hanya disuntik saat diminta; isi halaman tidak pernah dikirim ke server;
gambar baru dikirim setelah persetujuan data **dan** pilihan pengguna; situs dapat dikecualikan dari mode otomatis.

## 4. Persetujuan data (prominent disclosure)

- Saat dipasang, tab sambutan menampilkan **dan membacakan** pemberitahuan: gambar yang dipilih dikirim ke server
  NaraVisi lalu Google Gemini (atau cadangan); apa yang disimpan server; cara menghapus riwayat/akun; alternatif
  tanpa kirim. Tombol: **Setuju dan lanjutkan** / **Hanya fitur di perangkat**. Formulir akun baru tampil setelah memilih.
- Sebelum Setuju: tidak ada gambar yang dikirim; panel tetap bisa dipakai tanpa akun dengan hasil di perangkat;
  mode otomatis tidak berjalan.
- Pengguna 1.2.1 yang memperbarui melihat pemberitahuan yang sama sekali (event `onInstalled` UPDATE).
- Dapat diubah di **Pengaturan → Data dan privasi**. Lolos audit axe-core WCAG 2.x A/AA (uji e2e).
- Kode: `extension/shared/persetujuan.js`, `pages/selamat-datang.*`, `background.js` (`requestDescription`,
  `handleScanCommand`, `autoDescribePage`, `enableFocusDescribe`).

## 5. Isian tab "Privacy practices" (siap salin)

**Single purpose**
```
NaraVisi describes images on web pages for blind and low-vision users and reads the descriptions aloud. The user selects an image with the keyboard; NaraVisi recognizes it on the device (objects, text, QR codes, colours) and, with the user's consent, sends it to the NaraVisi server for an AI description.
```

**Permission justifications**

| Field | Teks |
|---|---|
| Host permission (`<all_urls>`) | `Images on the pages a user reads are usually served from other domains (CDNs). To describe the image the user selects, the extension must fetch that image's bytes from its domain; activeTab only covers the tab's own origin. The same access is used to count images when a page loads (announced by speech) and for the optional "read in sequence" mode. Page content is never sent to the server; an image is sent only after the user has consented and chosen it.` |
| `activeTab` | `Opens the NaraVisi panel in the current tab when the user presses Alt+Shift+K or clicks the toolbar icon.` |
| `scripting` | `Injects the NaraVisi panel and image scanner into the page on demand (no persistent content scripts).` |
| `storage` | `Stores the login session, speech settings and the user's data-consent choice locally.` |
| `tts` | `Reads image descriptions and guidance aloud; speech is the extension's main output for blind users.` |
| `offscreen` | `Runs on-device recognition (MediaPipe object detection, Tesseract OCR, QR decoding, optional Florence-2) in an offscreen document, without sending images anywhere.` |

**Remote code:** pilih **"No, I am not using Remote code"**.
```
All JavaScript and WebAssembly is included in the package (MediaPipe, Tesseract.js, Transformers.js/ONNX Runtime, jsQR). CDN fallback URLs in these libraries were removed and every path points to the package (see the build audit). The only downloads at runtime are data: Florence-2 model weights from huggingface.co, after the user explicitly agrees in Settings, and JSON from the NaraVisi API.
```

**Data usage** — centang:
- *Personally identifiable information*: nama, email (akun).
- *Authentication information*: kata sandi (dikirim saat masuk, disimpan sebagai hash), token sesi.
- *Website content*: gambar yang dipilih pengguna, teks alt/keterangan, judul halaman.
- *Web history*: alamat halaman & alamat gambar yang dideskripsikan (disimpan di Riwayat pengguna).

Lalu centang ketiga sertifikasi (tidak dijual/dialihkan ke pihak ketiga di luar kegunaan yang disetujui, tidak dipakai
untuk tujuan di luar fungsi utama, tidak dipakai untuk menilai kelayakan kredit).

**Privacy policy URL:** `https://f78rif.github.io/naravisi/privasi.html`

## 6. Teks listing (siap salin)

**Nama:** `NaraVisi` · **Kategori:** Accessibility · **Bahasa:** Indonesia (utama) + English

**Ringkasan — Indonesia (≤ 132 karakter)**
```
Deskripsi gambar dengan AI yang dibacakan suara untuk pengguna tunanetra. Tekan Alt+Shift+K, pilih gambar, dengarkan.
```

**Summary — English (≤ 132 characters)**
```
AI image descriptions read aloud for blind and low-vision users. Press Alt+Shift+K, pick an image, listen.
```

**Deskripsi — Indonesia**
```
NaraVisi membantu pengguna tunanetra dan low vision memahami gambar di halaman web lewat suara.

Cara pakai:
• Tekan Alt+Shift+K di halaman mana pun. NaraVisi menemukan gambar dan menampilkannya dalam daftar yang bisa dijelajahi dengan panah atas/bawah.
• Tekan Enter pada gambar. Deskripsi dibacakan dengan suara dan ditampilkan sebagai teks.
• Spasi = jeda/lanjut, R = ulang, S = berhenti, L = laporkan deskripsi yang keliru, Esc = tutup.

Fitur:
• Dirancang untuk keyboard dan pembaca layar (NVDA, JAWS, Narator): label lengkap, pengumuman status, kontras tinggi, lolos audit WCAG 2.2 AA otomatis.
• Pengenalan di perangkat Anda sendiri: benda, warna, tulisan (OCR), dan kode QR dibaca lokal tanpa mengirim gambar.
• Deskripsi AI lengkap (Google Gemini) setelah Anda menyetujui pengiriman gambar. Tanpa persetujuan, NaraVisi tetap memakai fitur di perangkat.
• Riwayat deskripsi, pengaturan kecepatan/nada/suara, bahasa Indonesia atau Inggris.
• Akun Gratis: 10 deskripsi per hari. Premium Bulanan tersedia dalam mode uji (Sandbox), tanpa uang sungguhan.

Privasi: gambar hanya dikirim bila Anda setuju dan memilihnya. File gambar tidak disimpan. Riwayat dan akun bisa dihapus kapan saja. Kebijakan privasi: https://f78rif.github.io/naravisi/privasi.html

NaraVisi adalah proyek mata kuliah Implementasi dan Pengujian Perangkat Lunak.
```

**Description — English**
```
NaraVisi helps blind and low-vision users understand images on web pages through speech.

How to use:
• Press Alt+Shift+K on any page. NaraVisi finds the images and lists them; move with the Up/Down arrow keys.
• Press Enter on an image. The description is read aloud and shown as text.
• Space = pause/resume, R = repeat, S = stop, L = report a wrong description, Esc = close.

Features:
• Built for keyboard and screen reader users (NVDA, JAWS, Narrator): full labels, status announcements, high contrast, automated WCAG 2.2 AA audits.
• On-device recognition: objects, colours, text (OCR) and QR codes are read locally without sending the image.
• Full AI descriptions (Google Gemini) after you consent to sending images. Without consent, NaraVisi keeps working with on-device features.
• Description history, speech rate/pitch/voice settings, Indonesian or English descriptions.
• Free account: 10 descriptions per day. A monthly Premium plan is available in test mode (Sandbox), with no real money.

Privacy: an image is sent only if you consent and choose it. Image files are not stored. You can delete your history and account at any time. Privacy policy: https://f78rif.github.io/naravisi/privasi.html

NaraVisi is a university software implementation and testing project.
```

**Catatan untuk peninjau (Test instructions)**
```
1. After installing, a welcome tab explains how images are used. Choose "Setuju dan lanjutkan" (agree) to test AI descriptions, or "Hanya fitur di perangkat" for on-device features only (no account needed).
2. Sign in with the test account below (Free plan, 10 descriptions per day).
3. Open any news page, press Alt+Shift+K, move with the arrow keys, press Enter on an image.
4. Premium payment runs in Midtrans Sandbox test mode: no real money is charged.
Test account: <isi email & sandi akun penguji di kolom ini saja, jangan di dokumen>
```

## 7. Daftar periksa sebelum submit

- [ ] `git push` selesai; Vercel menampilkan deploy terbaru **Ready**.
- [ ] `https://<proyek>.vercel.app/api/v1/health` → 200, `ai.ok: true`, `mode: direct`.
- [ ] `node scripts/uji-asap-server.mjs --url https://<proyek>.vercel.app` → "Semua langkah lulus".
- [ ] `ALLOWED_ORIGINS` di Vercel memuat `chrome-extension://hnkmbjadckjfebebneacogbgeldiffkn` dan `chrome-extension://lmiclmfijkhmammedbldehbpbbfmhhme`.
- [ ] Akun penguji ada di TiDB (`npm run db:penguji -- --env .env.tidb`) dan bisa masuk.
- [ ] Build `--toko` mencetak **Audit BERSIH**; ZIP berisi `manifest.json` versi **1.2.2** tanpa field `key`.
- [ ] Uji manual ZIP toko (Muat yang belum dibuka / unpacked): pemberitahuan data dibacakan; Setuju → masuk →
      Alt+Shift+K → Enter → deskripsi AI; Pengaturan → Data dan privasi → matikan → hanya hasil di perangkat.
- [ ] Halaman Premium menampilkan "Mode uji (Sandbox), tanpa uang sungguhan".
- [ ] `https://f78rif.github.io/naravisi/privasi.html` menampilkan versi 1.2.2 (GitHub Pages sudah terbit).
- [ ] Tab *Privacy practices* diisi sesuai bagian 5; *Remote code* = **No**.
- [ ] Tangkapan layar 1280×800 diperbarui (tab sambutan dengan pemberitahuan data, panel, pengaturan).
- [ ] Unggah paket → **Submit for review**. Bila ditolak lagi, catat alasan & kode pelanggaran di
      `docs/testing/BLACKBOX_NaraVisi.md` (temuan TB-08) sebelum mengubah apa pun.

Catatan jujur: paket memuat kode pengenalan ucapan Whisper (`offscreen/whisper.js`, PF-12 masih direncanakan) yang
**tidak dapat diakses dari antarmuka mana pun** dan tidak mengunduh apa pun kecuali dipanggil; tidak ada tombol atau
menu fitur yang belum jadi.
