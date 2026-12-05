# Mengirim NaraVisi ke Microsoft Edge Add-ons

Panduan ini untuk **pemilik proyek** (Anda). Semua langkah di Partner Center dikerjakan sendiri dengan akun Microsoft
Anda; tidak ada yang dikerjakan otomatis. Pendaftaran developer Edge Add-ons **gratis** dan tidak meminta kartu kredit
(per dokumentasi Microsoft, November 2026 — periksa lagi saat mendaftar).

Ringkas: buat paket → daftar Partner Center → isi listing (teks siap salin di bawah) → unggah → **tambahkan ID Edge ke
`ALLOWED_ORIGINS` di Vercel begitu terlihat** → kirim → tunggu review (Microsoft menyebut hingga ±7 hari kerja).

Paket yang dikirim **sama** dengan paket Chrome Web Store (`--toko`, versi 1.2.5): tanpa model offline
(Florence-2/Transformers.js) dan `<all_urls>` **opsional** (diminta saat pengguna menekan "Setuju dan lanjutkan"). Lihat
`docs/CHROME_WEB_STORE.md` untuk alasan (penolakan Chrome Web Store 1.2.1–1.2.3).

---

## 1. Membuat paket untuk toko

```powershell
npm install
npm run build:extension -- --api https://naravisi.vercel.app --toko
```

Hasil: `dist/naravisi-extension-1.2.5-edge.zip`. **Build paket toko paling akhir**: tes unit `paket-extension` menimpa berkas ini dengan alamat contoh.

- `--toko` **tidak** memasang field `"key"` di `manifest.json`: Edge Add-ons memberi ID sendiri.
- Paket diperiksa otomatis: `manifest.json` di akar ZIP, alamat API tertanam, tanpa `.pem`/`.env`, tanpa berkas tes,
  contoh, sumber ikon SVG, atau dokumen internal (lisensi pihak ketiga tetap ikut).
- **Tanpa berkas terkompresi di dalam ZIP.** Unggahan pertama 1.2.5 ditolak Partner Center: *"The uploaded package
  consists of a compressed file"* — penyebabnya `vendor/tessdata/*.traineddata.gz`. Sejak itu data bahasa OCR disimpan
  tanpa gzip (`gzip: false` di `offscreen/baca-teks.js`) dan audit gagal bila ada `.gz/.zip/.br/...` di paket.
  Unggahan kedua masih ditolak: model `vendor/models/efficientdet_lite0_int8.tflite` membawa ZIP `labels.txt` di
  ujungnya. ZIP itu kini dipotong (`scripts/salin-mediapipe.mjs`) dan disusun ulang di memori saat runtime
  (`shared/model-label.js` + `shared/label-coco.json`, hasilnya identik dengan model Google); audit juga memeriksa
  ZIP yang tertanam di berkas biner.
- Untuk ZIP GitHub Releases (dipasang manual di Chrome/Edge) pakai `--key` — lihat `docs/PASANG_EXTENSION.md`.

## 2. ID extension Edge berbeda — tambahkan ke ALLOWED_ORIGINS

| Paket | ID | Asal ID |
|---|---|---|
| ZIP Releases (`--key …pem`) | tetap, dicetak saat build | kunci `.pem` Anda |
| Edge Add-ons (`--toko`) | **`ldajlhlkmlflljoikincpiaglgelkibf`** (CRX ID; Store ID `0RDCKD0CTM6R`), diberikan Microsoft | Partner Center → extension Anda → *Extension overview* / URL listing `microsoftedge.microsoft.com/addons/detail/…/<ID>` |

Setelah ID Edge diketahui, ubah variabel **`ALLOWED_ORIGINS`** di Vercel (proyek `naravisi` → **Settings →
Environment Variables**), dipisah koma tanpa spasi, lalu **Deployments → ⋯ → Redeploy**:

```
chrome-extension://lmiclmfijkhmammedbldehbpbbfmhhme,chrome-extension://hnkmbjadckjfebebneacogbgeldiffkn,chrome-extension://ldajlhlkmlflljoikincpiaglgelkibf
```

Edge juga memakai skema `chrome-extension://`. **Penting sejak 1.2.5:** `<all_urls>` di paket toko opsional. Selama
pengguna (atau reviewer) belum mengizinkan akses semua situs, panggilan API dari service worker tunduk pada CORS, jadi
**ID Edge wajib ada di `ALLOWED_ORIGINS`**; tanpa itu login gagal ("server menolak"). Setelah izin diberikan, izin host
juga mencakup server. Tambahkan ID Edge secepatnya (idealnya sebelum menekan *Publish*).

## 3. Mendaftar Partner Center

1. Buka <https://partner.microsoft.com/dashboard/microsoftedge/overview> → masuk dengan akun Microsoft.
2. Isi formulir *Edge Developer Account Registration* (nama tampilan publisher, email kontak), setujui perjanjian.
3. Setelah aktif: **Create new extension** → unggah `naravisi-extension-1.2.5-edge.zip`.

## 4. Teks listing (siap salin)

**Nama** (dari manifest): `NaraVisi`

**Kategori:** Accessibility · **Bahasa listing:** Indonesia (utama) + English

### Deskripsi pendek — Indonesia (≤ 132 karakter)

```
Deskripsi gambar dengan AI yang dibacakan suara untuk pengguna tunanetra. Tekan Alt+Shift+K, pilih gambar, dengarkan.
```

### Short description — English (≤ 132 characters)

```
AI image descriptions read aloud for blind and low-vision users. Press Alt+Shift+K, pick an image, listen.
```

### Deskripsi panjang — Indonesia

```
NaraVisi membantu pengguna tunanetra dan low vision "melihat" gambar di halaman web lewat suara.

Cara pakai:
• Tekan Alt+Shift+K di halaman mana pun. NaraVisi menemukan gambar dan menampilkannya dalam daftar yang bisa dijelajahi dengan panah atas/bawah.
• Tekan Enter pada gambar. Deskripsi dari AI dibacakan dengan suara dan ditampilkan sebagai teks.
• Spasi = jeda/lanjut, R = ulang, S = berhenti, L = laporkan deskripsi yang keliru, Esc = tutup.

Fitur:
• Dirancang untuk keyboard dan pembaca layar (NVDA, Narator): label lengkap, pengumuman status, kontras tinggi, lolos audit WCAG 2.2 AA otomatis.
• Saat Anda menekan "Setuju dan lanjutkan", browser menanyakan izin akses ke semua situs (untuk mengambil gambar yang Anda pilih, yang sering berasal dari domain lain). Isi halaman tidak dikirim ke server.
• Deskripsi kilat di perangkat Anda sendiri: benda, warna, tulisan (OCR), dan kode QR dibaca lokal tanpa mengirim gambar.
• Bila server atau AI tidak tersedia, NaraVisi tetap membacakan "Deskripsi sederhana (tanpa AI)".
• Riwayat deskripsi, pengaturan kecepatan/nada/suara, bahasa Indonesia atau Inggris.
• Akun Gratis: 10 deskripsi per hari. Premium Bulanan tersedia; pembayaran masih mode uji Midtrans Sandbox (tidak ada uang sungguhan).

Privasi: gambar hanya dikirim ke server bila Anda memilihnya. File gambar tidak disimpan. Riwayat dan akun bisa dihapus kapan saja.

NaraVisi adalah proyek mata kuliah Implementasi dan Pengujian Perangkat Lunak.
```

### Long description — English

```
NaraVisi helps blind and low-vision users understand images on web pages through speech.

How to use:
• Press Alt+Shift+K on any page. NaraVisi finds the images and lists them; move with the Up/Down arrow keys.
• Press Enter on an image. An AI description is read aloud and shown as text.
• Space = pause/resume, R = repeat, S = stop, L = report a wrong description, Esc = close.

Features:
• Built for keyboard and screen reader users (NVDA, Narrator): full labels, status announcements, high contrast, automated WCAG 2.2 AA audits.
• When you click "Setuju dan lanjutkan", the browser asks for access to all sites (to fetch the image you pick, which is often hosted on another domain). Page content is never sent to the server.
• Instant on-device hints: objects, colours, text (OCR) and QR codes are read locally without sending the image.
• If the server or AI is unavailable, NaraVisi still reads a "simple description (no AI)".
• Description history, speech rate/pitch/voice settings, Indonesian or English descriptions.
• Free account: 10 descriptions per day. A monthly Premium plan exists; payments run in Midtrans Sandbox test mode (no real money).

Privacy: an image is sent to the server only when you choose it. Image files are not stored. You can delete your history and account at any time.

NaraVisi is a university software implementation and testing project.
```

> Jangan menyebut nama browser lain (mis. "Chrome") di listing Edge.

## 5. Alasan setiap permission (kolom *justification* / catatan reviewer)

| Permission | Alasan |
|---|---|
| `<all_urls>` (host, **opsional**) | Diminta sekali saat pengguna menekan "Setuju dan lanjutkan". Gambar di halaman yang dibaca pengguna sering berasal dari domain/CDN lain; extension harus mengambil byte gambar **yang dipilih pengguna** dari domain itu untuk dideskripsikan. Juga untuk mengumumkan jumlah gambar saat halaman dibuka dan fitur *Baca berurutan* (bawaan mati, perlu persetujuan). Isi halaman tidak dikirim ke server. |
| `activeTab` | Menyuntik panel NaraVisi ke tab aktif saat pengguna menekan Alt+Shift+K. |
| `scripting` | Memasang panel (content script) dan pemindai gambar ke halaman. |
| `storage` | Menyimpan sesi login (token) dan pengaturan suara di penyimpanan extension (tidak dapat dibaca situs web). |
| `tts` | Membacakan deskripsi dan pesan pemandu dengan mesin suara browser. |
| `offscreen` | Dokumen tersembunyi untuk pemrosesan lokal (deteksi benda, OCR, QR, konversi SVG) tanpa mengirim gambar. |
| `commands` (manifest) | Pintasan Alt+Shift+K (pindai) dan Alt+Shift+V (menu). |

Remote code: **tidak ada**. Semua pustaka (MediaPipe, Tesseract, jsQR) ada di dalam paket. Paket toko tidak membawa
Transformers.js/Florence-2 dan tidak mengunduh model apa pun saat berjalan.

## 6. Praktik privasi (isian Partner Center)

| Pertanyaan | Jawaban |
|---|---|
| Mengumpulkan data pribadi? | **Ya**: nama & email akun; gambar yang dipilih pengguna (diteruskan ke penyedia AI, tidak disimpan); teks deskripsi, alamat gambar & halaman di riwayat; status pembayaran (tanpa data kartu). |
| Dijual/dipakai untuk iklan? | Tidak. |
| Dibagikan ke pihak ketiga? | Hanya untuk fungsi inti: Google Gemini API (gambar terpilih + teks alt/keterangan/judul halaman, tanpa identitas akun), OpenRouter bila diaktifkan, Midtrans Sandbox (pembayaran uji: nama, email, pesanan); hosting Vercel (server) dan TiDB Cloud (basis data, TLS). |
| Enkripsi saat dikirim | Ya, HTTPS; database lewat TLS. |
| Pengguna bisa menghapus data | Ya: hapus riwayat & hapus akun di halaman Profil. |
| URL Kebijakan Privasi | **https://f78rif.github.io/naravisi/privasi.html** (aktifkan GitHub Pages dulu: `docs/GITHUB_PAGES.md`) |

## 7. Catatan untuk reviewer (salin ke *Notes for certification*)

```
NaraVisi is an accessibility extension that describes images aloud for blind users.

Test account (Free plan, 10 descriptions/day):
  Email:    <PENGUJI_EMAIL>
  Password: <PENGUJI_PASSWORD>

How to test:
1. After installing, a "Selamat datang di NaraVisi" tab opens. Click "Setuju dan lanjutkan", then click Allow in the
   browser's permission dialog (access to all sites). Then sign in with the account above.
2. Open any news site with photos (e.g. https://www.antaranews.com).
3. Press Alt+Shift+K. A panel lists the images found. Use the Down arrow, then Enter.
4. A description is shown and read aloud. Space pauses, R repeats, S stops, Esc closes.

Notes:
- The server (https://naravisi.vercel.app) is online 24/7. Status: https://naravisi.vercel.app/api/v1/health
- No code or model is downloaded at runtime; all JavaScript and WebAssembly is inside the package.
- The UI language is Indonesian.
- Premium payment uses Midtrans SANDBOX (test mode). No real payment is possible or required.
- <all_urls> is OPTIONAL. It is requested once on consent and is needed to fetch the image the user selects, which
  usually lives on a different domain/CDN. If declined, the panel still works on the active tab (activeTab).
```

Membuat akun penguji di database online (sandi **tidak** ditulis di repo atau dokumen; simpan di pengelola sandi):

```powershell
cd backend
$env:DB_DRIVER='mysql'; $env:DB_SSL='true'
$env:MYSQL_HOST='<host TiDB>'; $env:MYSQL_PORT='4000'; $env:MYSQL_USER='<user>'; $env:MYSQL_PASSWORD='<sandi DB>'; $env:MYSQL_DATABASE='naravisi'
$env:PENGUJI_EMAIL='penguji@contoh.id'; $env:PENGUJI_PASSWORD='<sandi kuat minimal 12 karakter>'
npm run db:penguji
```

Cara lain: isi di `backend/.env` (file ini tidak masuk git), lalu jalankan dari folder `backend`:

```dotenv
PENGUJI_EMAIL=naravisi.reviewer@gmail.com
PENGUJI_PASSWORD=<sandi kuat minimal 12 karakter>
# PENGUJI_NAMA=Penguji NaraVisi   (opsional)
```

```powershell
cd backend
npm run db:penguji
```

Catatan pemakaian:

- Perintah harus dijalankan dari folder `backend`, karena `npm run db:penguji` membaca `backend/.env` (`--env-file-if-exists=.env`).
- Variabel `$env:` di PowerShell **menimpa** nilai di `.env`. Bila hasilnya aneh, hapus dulu dengan
  `Remove-Item Env:PENGUJI_EMAIL, Env:PENGUJI_PASSWORD`.
- Spasi di ujung, tanda kutip pembungkus, akhir baris CRLF, dan BOM (dari Notepad/`Set-Content`) dibersihkan otomatis
  untuk email. Sandi hanya dibersihkan dari BOM/CR; spasi di dalam sandi dianggap bagian sandi.
- Pesan "GAGAL: isi PENGUJI_EMAIL dengan email yang valid (terbaca: …)" menampilkan email yang benar-benar terbaca,
  sehingga salah ketik atau salah file `.env` langsung terlihat. Sandi tidak pernah dicetak.
- Akun yang sudah ada **tidak diubah** (termasuk sandinya): sandi baru di `.env` tidak berlaku begitu saja. Untuk
  mengganti sandi akun penguji yang sudah ada, ubah `PENGUJI_PASSWORD` lalu jalankan dengan opsi eksplisit:

  ```powershell
  cd backend
  npm run db:penguji -- --reset-sandi
  ```

  Hasilnya "✔ Sandi akun penguji … diganti". Hanya sandi yang diganti (nama, riwayat, langganan tetap) dan hanya
  untuk akun berperan pengguna; email Admin ditolak. Tanda `--` wajib agar npm meneruskan opsi ke skrip. Setelah
  itu perbarui sandi di catatan untuk reviewer (Chrome Web Store / Edge Add-ons). Cara lain: fitur ubah sandi di
  extension.
- Sebelum 3 Desember 2026 skrip ini menolak setiap email berhuruf "s" (temuan TB-05 di
  `docs/testing/BLACKBOX_NaraVisi.md`); sudah diperbaiki.

Atau tanpa terminal: daftar biasa lewat popup extension dengan email penguji.

## 8. Gambar yang harus Anda siapkan

| Berkas | Ukuran | Isi |
|---|---|---|
| Logo toko (wajib) | 300 × 300 px (rasio 1:1) | `extension/icons/icon128.png` diperbesar, atau ekspor ulang `extension/icons/*.svg` |
| Small promotional tile (diminta Partner Center) | 440 × 280 px | logo + tulisan "NaraVisi — gambar jadi suara" |
| Screenshot 1 | 1280 × 800 | panel NaraVisi terbuka di situs berita, daftar gambar terlihat |
| Screenshot 2 | 1280 × 800 | deskripsi tampil setelah Enter (status "Deskripsi gambar … siap") |
| Screenshot 3 | 1280 × 800 | popup: profil + sisa kuota + tombol Pindai |
| Screenshot 4 | 1280 × 800 | halaman Pengaturan suara (kecepatan, nada, suara) |
| Screenshot 5 | 1280 × 800 | halaman Riwayat |
| Screenshot 6 (opsional) | 1280 × 800 | halaman Premium dengan tanda **Sandbox** |

Ambil dari Edge dengan zoom 100%, jendela 1280 × 800 (DevTools → *Toggle device toolbar* → ukuran khusus). Jangan
tampilkan email/nama sungguhan selain akun penguji.

## 9. Setelah disetujui

1. Salin **ID Edge** dan tautan listing.
2. Tambahkan ID ke `ALLOWED_ORIGINS` (bagian 2).
3. Pasang dari toko di laptop/HP teman (Edge Android mendukung extension terbatas — uji di desktop) dan jalankan uji
   di `docs/testing/UJI_PENGGUNA.md`.
4. Catat tanggal terbit & tautan di `docs/CHECKLIST_DEPLOY.md`.

Bila ditolak: baca alasan di Partner Center, perbaiki, naikkan `version` di `extension/manifest.json`, buat paket lagi,
kirim ulang.
