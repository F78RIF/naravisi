# Deploy NaraVisi Gratis (tanpa kartu kredit)

Panduan ini untuk **pemilik proyek**, langkah demi langkah. Semua akun dibuat dan diisi **sendiri**. Jalur utama dan
cadangannya tidak meminta kartu kredit (dicek 30 November 2026; syarat layanan gratis sering berubah, lihat bagian 16).
Perintah `git push` dijalankan sendiri.

Urutan utama: **TiDB → Back4app Containers → Midtrans → extension → Edge Add-ons → GitHub Releases.**
Daftar centang ringkas ada di `docs/CHECKLIST_DEPLOY.md`.

## 0. Gambaran

```
Pengguna (Edge / Chrome + extension NaraVisi)
        │ HTTPS
        ▼
Back4app Containers (Free: 256 MB RAM, 0.25 CPU) ─ satu kontainer Docker (/Dockerfile di akar repo)
  ├─ backend Node.js   : PORT=8080 (https://NAMA.b4a.run)   ← satu-satunya yang terbuka
  └─ ai-service Python : 127.0.0.1:8000 (hanya di dalam kontainer) → Google Gemini (+ cadangan cloud opsional)
        │ TLS (DB_SSL=true), port 4000
        ▼
MySQL online gratis: TiDB Cloud Starter  ← akun, riwayat teks, kuota, transaksi (disk server TIDAK dipakai)

Cadangan demo di kelas: laptop (MySQL lokal + ai-service + backend) ─ ngrok domain tetap ─ internet
```

| Jalur | Server | Syarat | Kapan dipakai |
|---|---|---|---|
| **Utama** | Back4app Containers Free (`*.b4a.run`) | akun gratis, **tanpa kartu** | selalu |
| Cadangan | Azure for Students → Azure Container Apps (`*.azurecontainerapps.io`) | **email kampus**, tanpa kartu, kredit US$100 | bila Back4app menolak/memblokir akun atau kehabisan jatah bulanan (bagian 12) |
| Cadangan demo | laptop + ngrok | laptop menyala | saat demo di kelas (bagian 15) |
| Tidak dipakai | Render Free (`render.yaml`) | **meminta kartu** saat mendaftar/membuat layanan | hanya bila Anda punya kartu (bagian 13) |
| Tidak dipakai | Hugging Face Spaces Docker | akun **PRO** (berbayar) | hanya bila sudah punya PRO (bagian 14) |

Image Docker-nya **satu** untuk semua jalur: `deploy/huggingface/Dockerfile` (salinan identiknya di `/Dockerfile`
akar repo supaya Back4app bisa membangun dengan Root = `/`; kesamaannya dicek `backend/test/render.test.js`).

## 1. Siapkan bahan (sekali)

Simpan semua nilai di pengelola sandi (Bitwarden/KeePassXC). **Jangan** taruh di repo, chat, atau screenshot.

| Bahan | Cara mendapatkan |
|---|---|
| `GEMINI_API_KEY` | <https://aistudio.google.com/apikey> → Create API key |
| `GEMINI_MODEL` | nama model Flash/Flash-Lite gratis di AI Studio (uji proyek ini memakai `gemini-3.5-flash`) |
| `MIDTRANS_SERVER_KEY` | <https://dashboard.sandbox.midtrans.com> → Settings → Access Keys → **Server Key Sandbox** (`SB-Mid-server-…`) |
| `JWT_SECRET` | PowerShell: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | email Admin Anda + sandi baru ≥ 12 karakter |
| Kunci extension `.pem` | `npm run extension:kunci -- "E:\kunci-naravisi\naravisi-extension.pem"` (di **luar** repo; cadangkan) |

## 2. Database MySQL online: TiDB Cloud Starter

1. Buka <https://tidbcloud.com> → **Sign up** (bisa dengan akun Google/GitHub). Paket gratis tidak meminta kartu.
2. **Create Cluster** → pilih **Starter** (gratis) → region **Singapore (ap-southeast-1)** → nama `naravisi` →
   **Create**. Biarkan *spending limit* 0 supaya tidak pernah ditagih.
3. Setelah cluster aktif: tombol **Connect** → *Connection Type* **Public** → *Connect With* **General**.
   - **Generate Password** → salin sandinya sekarang (hanya tampil sekali).
   - Catat **HOST** (mis. `gateway01.ap-southeast-1.prod.aws.tidbcloud.com`), **PORT** `4000`, **USERNAME**
     (berawalan, mis. `xxxxxxxx.root`).
4. **SQL Editor** (menu kiri) → jalankan `CREATE DATABASE IF NOT EXISTS naravisi;`. Server juga mencoba membuatnya
   sendiri bila belum ada.
5. TLS: TiDB Cloud **mewajibkan** TLS. Sertifikatnya ditandatangani CA publik yang sudah dikenal Node.js, jadi cukup
   `DB_SSL=true` (bawaan image), dan `DB_SSL_CA` **tidak perlu** diisi.

Tabel, paket Premium, dan akun Admin dibuat **otomatis** saat server pertama kali menyala (`DB_AUTO_SETUP`, bawaan
aktif). Data lama tidak pernah dihapus, dan tabel yang sudah ada tidak disentuh.

**Alternatif Aiven:** halaman Aiven menyatakan paket MySQL gratis untuk layanan **baru** sudah dihentikan. Bila konsol
Aiven Anda masih menawarkan MySQL *Free*, unduh `ca.pem`, lalu tambahkan variabel `DB_SSL_CA` berisi berkas itu (boleh
satu baris dengan `\n`, atau base64-nya).

## 3. Server: Back4app Containers (jalur utama)

Back4app Containers Free: **256 MB RAM, 0.25 CPU**, alamat `https://NAMA.b4a.run`, tanpa kartu kredit. Jatah gratis
direset tiap awal bulan; bila terlampaui, Back4app memberi tahu lalu **memblokir** kontainer gratis sampai bulan
berikutnya (pakai cadangan bagian 12/15).

> **Pengalaman nyata 1 Desember 2026:** server Back4app Free yang dibuat pemilik proyek
> (`https://naravisi2-0njndehs.back4app`) hanya berupa **alamat sementara ±60 menit**. Karena itu Back4app dipakai
> sebagai **bukti uji cloud** (uji asap DP-17, screenshot `BUKTI_DEPLOY.md`), **bukan server tetap**. Server tetap
> untuk penguji = **ngrok dari laptop dengan jadwal uji** (bagian 15). Hasil uji Back4app itu: semua LULUS kecuali HSTS
> dan batas login gagal (DP-19/DP-20), yang sudah diperbaiki (lihat `TRUST_PROXY` di 3.1).

### 3.1 Buat aplikasi

1. Push repo ke GitHub (publik) — dijalankan sendiri.
2. <https://www.back4app.com> → **Sign up** (bisa dengan GitHub) → dasbor → **Build new app** → **Containers as a
   Service** (bukan *Backend as a Service*).
3. **Connect GitHub** → izinkan aplikasi Back4app untuk repo `naravisi` (boleh "Only select repositories").
   Pilih repo `naravisi` → **Select**.
4. Isi pengaturan aplikasi:

| Kolom | Isi |
|---|---|
| App Name | `naravisi` (menjadi bagian alamat `*.b4a.run`) |
| Branch | `main` |
| Root Directory | `/` (akar repo — di sana ada `Dockerfile`; konteks build harus akar repo) |
| Auto Deploy | aktif (setiap push ke `main` membangun ulang) |
| Port | `8080` (bila ada kolomnya; image juga meng-EXPOSE 8080) |

5. **Environment Variables** — tambahkan satu per satu (nama persis seperti di bawah):

| Nama | Isi |
|---|---|
| `PORT` | `8080` (backend membaca PORT; harus sama dengan Port aplikasi) |
| `PUBLIC_URL` | `https://NAMA.b4a.run` — alamat yang tampil di dasbor aplikasi (lihat langkah 7) |
| `NODE_ENV` | `production` |
| `ENABLE_BLIP_FALLBACK` | `false` |
| `MIDTRANS_IS_PRODUCTION` | `false` (tetap **Sandbox**) |
| `JWT_SECRET` | dari bagian 1 (≥ 32 karakter) |
| `MYSQL_HOST` | host TiDB |
| `MYSQL_PORT` | `4000` |
| `MYSQL_USER` | `xxxxxxxx.root` |
| `MYSQL_PASSWORD` | sandi TiDB |
| `MYSQL_DATABASE` | `naravisi` |
| `ADMIN_EMAIL` | email Admin |
| `ADMIN_PASSWORD` | sandi Admin ≥ 12 karakter |
| `GEMINI_API_KEY` | kunci AI Studio |
| `GEMINI_MODELS` | `gemini-3.5-flash-lite,gemini-3.1-flash-lite` (disarankan, lihat 3.5 A). `GEMINI_MODEL` lama tetap didukung bila `GEMINI_MODELS` kosong |
| `MIDTRANS_SERVER_KEY` | Server Key **Sandbox** |
| `ALLOWED_ORIGINS` | `chrome-extension://<ID ZIP>` (ID dicetak saat build, bagian 6). ID Edge ditambahkan nanti, dipisah koma |
| `AI_TIMEOUT_MS` | `45000` (disarankan: CPU 0.25 membuat jawaban Gemini lebih lama; bawaan 25000) |

6. **Create App** → tunggu build (5–15 menit; CPU 0.25 membuat `pip install`/`npm ci` lambat). Log yang diharapkan:
   `[start] ai-service berjalan…`, `[start] backend berjalan … di port 8080`, `Mode : production`,
   `Basis data : MySQL … (TLS)`, `✔ Skema MySQL dibuat otomatis` (pertama kali), dan `✔ Akun Admin … dibuat`.
7. Alamat `https://NAMA.b4a.run` tampil di dasbor aplikasi sejak aplikasi dibuat. Bila Anda belum tahu alamatnya di
   langkah 5, isi `PUBLIC_URL` sementara dengan `https://contoh.b4a.run`, lalu setelah alamat muncul ganti dengan alamat
   sebenarnya di **Settings → Environment Variables** dan **Redeploy**.

Sangat disarankan (kuota Gemini gratis kecil): `CAPTION_CHAIN=gemini,openrouter` + `OPENROUTER_API_KEY` +
`OPENROUTER_MODEL`. Cara memilihnya ada di **3.5**. Opsional: `DB_SSL_CA` (hanya Aiven), `DESCRIPTION_CACHE_SIZE`.

**`TRUST_PROXY`** (jumlah hop reverse proxy di depan backend) tidak perlu diisi: bawaan production = `1`, cocok untuk
Back4app, ngrok, dan nginx. Jangan pernah mengisi `true`, karena nilai itu membuat `X-Forwarded-For` palsu dari
klien mana pun dipercaya (ditolak saat start). Bila uji asap menulis *"Yang menahan batas per AKUN… periksa
TRUST_PROXY"* (429 baru muncul pada percobaan ke-21), berarti ada lebih dari satu proxy: isi `TRUST_PROXY=2`, Redeploy,
lalu uji lagi sampai 429 muncul pada percobaan ke-11. Login tetap aman walau pengaturan ini belum tepat, karena ada
batas kedua per akun (20 gagal / 15 menit).

HSTS (`Strict-Transport-Security: max-age=15552000; includeSubDomains`) selalu dikirim di production bila
`PUBLIC_URL` diawali `https://`, jadi tidak bergantung pada header dari proxy.

Yang **tidak perlu** diisi: `APP_ENV`, `DB_DRIVER`, `DB_SSL`, `TRUST_PROXY`, `CAPTION_PROVIDER`, `NODE_OPTIONS`,
`MALLOC_ARENA_MAX` (sudah diatur di image).

### 3.2 Cek

1. Buka `https://NAMA.b4a.run/api/v1/health` → harus muncul `"status":"ok"` dan `"ai":{"ok":true,…}`.
2. Buka `https://NAMA.b4a.run/` → harus muncul "Server NaraVisi berjalan".
3. Dasbor aplikasi → **Metrics** (memori): idle dan saat dipakai harus di bawah 256 MB (target < 230 MB).
   Pengukuran lokal dengan pengaturan image: idle 154 MB, puncak 167 MB
   (`docs/testing/LAMPIRAN/pemeriksaan-back4app/`).
4. (Laptop) `node scripts/uji-asap-server.mjs --url https://NAMA.b4a.run --out docs/testing/LAMPIRAN/uji-online/uji-asap.txt`
   → waktu bangun, HTTPS, header keamanan, CORS, `/health` tanpa rahasia, daftar, login, 1 deskripsi (1 kuota Gemini),
   batas login gagal, hapus akun uji. Semua harus LULUS. Tambahkan `--tanpa-deskripsi` untuk menghemat kuota Gemini.

### 3.3 Hemat memori (256 MB)

Sudah diatur di image, tidak perlu diisi:

| Pengaturan | Fungsi |
|---|---|
| `NODE_OPTIONS="--max-old-space-size=128"` | heap V8 backend ±128 MB, GC bekerja sebelum RAM kontainer habis |
| `uvicorn --workers 1` (`start.sh`) | hanya satu proses Python |
| `MALLOC_ARENA_MAX=2` | glibc tidak membuat banyak arena malloc per thread |
| `ENABLE_BLIP_FALLBACK=false` | torch/BLIP tidak dipasang (BLIP butuh ±2 GB RAM) |
| impor malas `google-genai` | pustaka Gemini baru dimuat saat deskripsi pertama |

Bila Gemini gagal (mis. kuota gratis habis, 429), **tidak ada cadangan BLIP di server**. Server melompat ke penyedia
cloud berikutnya di `CAPTION_CHAIN` (bagian 3.5). Bila semua penyedia cloud penuh, server menjawab `AI_BUSY` dan
**mengembalikan kuota pengguna**. Extension lalu membacakan "Layanan AI sedang penuh. Saya bacakan hasil pengenalan di
perangkat Anda.", diikuti "Deskripsi sederhana (tanpa AI)" dari pengenalan lokal (benda, warna, teks OCR, kode QR).
Hasil lokal ini tidak masuk riwayat. (Bila pengguna mematikan "Deskripsi kilat tanpa AI" di Pengaturan, pengenalan
lokal tidak dijalankan dan yang dibacakan hanya pesan galatnya.)

### 3.4 Server tidur & bangun

Halaman harga Back4app tidak menyebut kontainer gratis ditidurkan; perilakunya saat sepi **belum diuji** (DP-03).
Extension sudah siap bila server sedang dinyalakan (setelah sepi, build ulang, atau restart). Semua domain hosting
yang bisa tidur ada di **satu daftar** `DOMAIN_SERVER_TIDUR` di `extension/shared/config.js`
(`b4a.run`, `onrender.com`, `hf.space`, `azurecontainerapps.io`); menambah penyedia baru cukup satu baris.

- Untuk alamat di daftar itu, jawaban bukan JSON atau 502/503/504 dianggap tanda "server sedang dinyalakan".
  Extension membacakan **"Server sedang dinyalakan, tunggu sebentar"** satu kali, memeriksa `/api/v1/health` dengan
  jeda bertahap (2, 3, 5, 8, lalu 10 detik), lalu mengulang permintaan. Batasnya ±90 detik. Setelah itu muncul pesan
  "belum menyala setelah 90 detik… periksa alamat API di Pengaturan".
- Sebelum mengirim gambar (`POST /descriptions`), bila kontak terakhir dengan server lebih dari 10 menit lalu,
  extension memanggil `/api/v1/health` dulu supaya server sudah bangun sebelum gambar dikirim.
- Alamat lain (domain sendiri, Wi-Fi kampus dengan halaman login) yang menjawab HTML tetap mendapat pesan
  "…menjawab, tetapi bukan server NaraVisi" (B-03).

### 3.5 Tahan kuota Gemini habis (429)

Kuota Gemini gratis kecil (mis. ±5 permintaan/menit dan ±20/hari per model; angka pastinya tergantung model dan akun).
Perilaku server sejak v1.2.1:

| Keadaan | Yang terjadi |
|---|---|
| Gemini menjawab 429 / `RESOURCE_EXHAUSTED` | **Model itu saja** yang diistirahatkan (kuota gratis dihitung per model); model berikutnya di `GEMINI_MODELS` langsung dicoba, baru OpenRouter. Model itu diistirahatkan selama `retryDelay` dari Google, atau ±60 dtk untuk batas per menit, atau sampai tengah malam waktu Pasifik (±15.00/16.00 WITA) bila kuota **harian** yang habis. Permintaan itu langsung diteruskan ke penyedia berikutnya. Selama istirahat, Gemini tidak dipanggil sama sekali. |
| Gemini 504 / *timeout* | Dianggap "Google lambat", **bukan** kuota habis: tidak diistirahatkan dan tidak diulang. Permintaan langsung diteruskan ke penyedia berikutnya. |
| OpenRouter 429/402 | Diistirahatkan sesuai header `Retry-After` / `X-RateLimit-Reset` (bawaan 60 dtk). |
| Semua penyedia cloud gagal/penuh | `AI_BUSY` (503). Kuota harian pengguna **dikembalikan**, lalu extension membacakan hasil pengenalan di perangkat. |
| Gambar yang sama dikirim lagi (hash SHA-256 + bahasa) | Dijawab dari **cache** di memori tanpa memanggil AI (bawaan 300 gambar selama 24 jam). Yang disimpan hanya hash dan teks; byte gambar tidak disimpan. Kuota harian pengguna tetap dihitung. Cache hilang saat kontainer restart. |

Status tiap penyedia **dan tiap model Gemini** terlihat di `https://NAMA.b4a.run/api/v1/health` → `ai.providers`, misalnya
`{"name":"gemini","model":"gemini-3.5-flash-lite","state":"istirahat","istirahat_detik":41}`. Nilai kunci tidak pernah ditampilkan.

**A. Pilih `GEMINI_MODELS` (beberapa model, urutan prioritas)**

Kuota Gemini gratis dihitung **per model**, jadi beberapa model berurutan melipatgandakan jatah harian. Data AI Studio
pemilik proyek (1 Desember 2026) dan uji nyata 1 permintaan per model (`docs/testing/LAMPIRAN/uji-online/uji-model-gemini-2026-12-01.txt`):

| Model (ID API) | RPM | RPD | Uji nyata (gambar infografis) | Dipakai? |
|---|---|---|---|---|
| `gemini-3.5-flash-lite` | 15 | 500 | LULUS, JSON mode, 4,2 dtk | **ya, urutan 1** |
| `gemini-3.1-flash-lite` | 15 | 500 | LULUS, JSON mode, 7,2 dtk | **ya, urutan 2** |
| `gemma-4-31b-it` | 30 | 14.400 | GAGAL: tidak menjawab dalam 60 dtk (`MODEL_TIMEOUT`); dukungan gambar **belum terbukti** | tidak (opsional, paling akhir) |
| `gemini-3.6-flash` | 5 | 20 | tidak diuji (RPD terlalu kecil) | tidak |

**Nilai yang disarankan:** `GEMINI_MODELS=gemini-3.5-flash-lite,gemini-3.1-flash-lite` (±1.000 deskripsi/hari dari
Gemini sebelum pindah ke OpenRouter). Gemma 4 boleh ditambahkan paling akhir
(`…,gemma-4-31b-it`) bila nanti terbukti cukup cepat. NaraVisi otomatis memakai **mode teks** untuk model `gemma-…`
(Gemini API tidak menyediakan JSON mode & system instruction untuk Gemma): aturan dikirim di prompt, jawaban JSON
diurai lalu divalidasi ke format NaraVisi; jawaban bukan JSON tetap dipakai dengan keyakinan "rendah". Karena satu
percobaan Gemma butuh > 60 dtk, naikkan `AI_TIMEOUT_MS` bila Gemma dipakai, atau jangan pakai Gemma sama sekali.
Model mana pun yang menolak JSON mode (galat 400) otomatis dicoba ulang sekali dalam mode teks.

Cara memeriksa sendiri:

1. Buka <https://aistudio.google.com>, login, lalu buka halaman batas pemakaian (menu **Dashboard** →
   **Usage & limits** / **Rate limit**; nama menu bisa berubah). Cari tabel yang punya kolom **RPM**, **TPM**, **RPD**.
2. Pastikan proyek yang dipilih adalah proyek kunci API Anda dan tingkatnya **Free tier**.
3. Dari model yang menerima **gambar** (keluarga *Flash* / *Flash-Lite*), pilih yang **RPD**-nya paling besar.
   Biasanya Flash-Lite punya RPD lebih besar daripada Flash. Hindari model *Pro* atau *preview*, yang RPD gratisnya kecil.
4. Salin ID model persis (tanpa awalan `models/`) ke `GEMINI_MODELS` di Back4app, dipisah koma tanpa spasi, yang RPD-nya terbesar paling depan.
5. Coba sekali di AI Studio (Chat, lampirkan gambar) untuk memastikan model itu menerima gambar.

**B. Buat API key OpenRouter gratis**

1. Daftar di <https://openrouter.ai> (Google/GitHub/email, tanpa kartu).
2. Klik avatar → **Keys** → **Create Key**, beri nama `naravisi-back4app`, biarkan *credit limit* kosong → **Create**.
   Salin kunci (`sk-or-v1-…`) saat itu juga ke pengelola sandi. Jangan ditempel di chat atau di-commit.
3. Batas model gratis OpenRouter (periksa lagi di <https://openrouter.ai/docs/api-reference/limits>): sekitar
   20 permintaan/menit dan 50 permintaan/hari bila belum pernah membeli kredit.

**C. Pilih model `:free` yang menerima gambar**

1. Buka <https://openrouter.ai/models>.
2. Filter **Input Modalities → Image** dan **Prices → FREE**, atau ketik `:free` di kotak pencarian.
3. Pilih model yang ID-nya berakhiran `:free` **dan** kolom *input*-nya memuat `image`. Contoh pola nama:
   `google/gemma-…-it:free`, `meta-llama/llama-…-vision…:free`, `qwen/qwen…-vl…:free`. Daftar model gratis sering
   berubah, jadi pakai yang tersedia saat itu.
4. Salin ID model persis (termasuk `:free`) ke `OPENROUTER_MODEL`.

**D. Isi di Back4app** (**Settings → Environment Variables**, lalu **Redeploy**)

| Variabel | Nilai |
|---|---|
| `CAPTION_CHAIN` | `gemini,openrouter` (huruf kecil, dipisah koma, diawali `gemini`; jangan masukkan `blip` karena image Back4app tanpa BLIP, dan jangan `mock`) |
| `OPENROUTER_API_KEY` | `sk-or-v1-…` dari langkah B |
| `OPENROUTER_MODEL` | ID model `…:free` dari langkah C |
| `DESCRIPTION_CACHE_SIZE` | opsional; bawaan `300`, `0` = cache mati |
| `DESCRIPTION_CACHE_TTL_MINUTES` | opsional; bawaan `1440` (24 jam) |

Format `CAPTION_CHAIN`: urutan = urutan dicoba. Nama yang dikenal: `gemini`, `openrouter`, `hf`, `blip`, `mock`.
Penyedia yang kunci/modelnya kosong otomatis dilewati dan tampil sebagai `tanpa_kunci` di `/health`. Contoh:
`gemini,openrouter` (Back4app), `gemini,openrouter,hf` (bila `HF_TOKEN` + `HF_MODEL` juga diisi),
`gemini,openrouter,blip` (laptop dengan BLIP). Nama yang salah ketik (mis. `open-router`) membuat server menolak start
dan menulis pesan jelas di log.

Cek setelah redeploy: `/api/v1/health` → `ai.providers` memuat `gemini` dan `openrouter` dengan `state` `ready`.

## 4. Opsi: ping selama masa uji pengguna

Bila DP-03 menunjukkan server tidur saat sepi, selama **masa uji pengguna saja** pasang layanan ping gratis yang
memanggil `https://NAMA.b4a.run/api/v1/health` **setiap 10 menit**:

- **cron-job.org** → *Create cronjob* → URL di atas → *Every 10 minutes* (bisa dibatasi 07.00–22.00 WITA).
- **UptimeRobot** → *New monitor* → HTTP(s) → URL yang sama → interval 10 menit (sekaligus memberi tahu bila server mati).

`/api/v1/health` ringan: **tidak** memanggil Gemini dan **tidak** menyentuh TiDB. Namun kontainer yang selalu bangun
memakai jatah bulanan lebih banyak; bila Back4app memblokir karena jatah habis, matikan ping dan pakai cadangan.
Matikan ping setelah masa uji selesai. (Hitungan 750 jam/bulan pada versi panduan sebelumnya hanya berlaku untuk
Render, bagian 13.)

## 5. URL notifikasi Midtrans Sandbox

<https://dashboard.sandbox.midtrans.com> → **Settings** → **Payment** (*Configuration*) → **Payment Notification URL**:
`https://NAMA.b4a.run/api/v1/payments/notification` → **Update**. Finish/Unfinish/Error redirect boleh diisi
`https://NAMA.b4a.run/pay/finish`. Tetap **Sandbox**: jangan mengisi kunci Production (`MIDTRANS_IS_PRODUCTION=false`).

Bila server sedang dinyalakan saat Midtrans mengirim notifikasi, Midtrans mengulangnya. Tombol "Cek status
pembayaran" di halaman Premium juga memeriksa langsung ke Midtrans.

## 6. Build & pasang extension

```powershell
npm install
# ZIP untuk GitHub Releases (ID tetap dari kunci Anda) — ID dicetak → isi ALLOWED_ORIGINS di Back4app
npm run build:extension -- --api https://NAMA.b4a.run --key "E:\kunci-naravisi\naravisi-extension.pem"
# Paket Microsoft Edge Add-ons (tanpa kunci)
npm run build:extension -- --api https://NAMA.b4a.run --toko
```

`--api` boleh tanpa `/api/v1`, karena dilengkapi otomatis. Hasilnya ada di `dist\`. Setelah `ALLOWED_ORIGINS` diubah,
klik **Redeploy** di Back4app.

**ID extension & `ALLOWED_ORIGINS`.** Kunci `E:\kunci-naravisi\naravisi-extension.pem` dibuat 1 Desember 2026. ID ZIP
Releases yang dihasilkannya selalu **`lmiclmfijkhmammedbldehbpbbfmhhme`** (dicetak lagi setiap build; cek ulang dengan
`npm run extension:id -- "E:\kunci-naravisi\naravisi-extension.pem"`). Cadangkan berkas `.pem` itu: tanpa berkas itu
ID berubah, dan semua pengguna ZIP harus memasang ulang.

1. Back4app → aplikasi → **Settings → Environment Variables** → `ALLOWED_ORIGINS`.
2. Isi `chrome-extension://lmiclmfijkhmammedbldehbpbbfmhhme` (tanpa `/` di akhir).
3. Setelah Edge Add-ons menyetujui listing, tambahkan ID Edge dengan koma **tanpa spasi**:
   `chrome-extension://lmiclmfijkhmammedbldehbpbbfmhhme,chrome-extension://<ID Edge>`.
4. **Save** → **Redeploy**. Cek: `node scripts/uji-asap-server.mjs --url https://NAMA.b4a.run --tanpa-deskripsi`. Pasang ZIP sendiri dulu (`docs/PASANG_EXTENSION.md` Bagian A2), daftar akun, lalu coba
Alt+Shift+K.

## 7. Microsoft Edge Add-ons

Ikuti `docs/EDGE_ADDONS.md`. Isinya: pendaftaran Partner Center gratis, teks listing siap salin, alasan tiap
permission, catatan reviewer + akun penguji (`npm run db:penguji`), dan daftar screenshot. Setelah disetujui,
tambahkan **ID Edge** ke `ALLOWED_ORIGINS` di Back4app lalu **Redeploy**.

## 8. GitHub Releases

```powershell
gh release create v1.2.1 "dist/naravisi-extension-1.2.1.zip" --title "NaraVisi 1.2.1" --notes-file "docs/RILIS_v1.2.md"
```

Bisa juga lewat web: repo → **Releases** → **Draft a new release** → tag `v1.2.1` → seret ZIP → salin isi
`docs/RILIS_v1.2.md` (ganti `NAMA` dengan alamat server dan isi tautan kuesioner) → **Publish**. Jangan
unggah `.pem` atau ZIP `-edge`.

## 9. GitHub Pages

Ikuti `docs/GITHUB_PAGES.md` (Settings → Pages → Source **GitHub Actions**). Halaman Kebijakan Privasi
`https://f78rif.github.io/naravisi/privasi.html` dipakai di listing Edge Add-ons.

## 10. Uji dari HP dengan data seluler

Matikan Wi-Fi HP, lalu buka `https://NAMA.b4a.run/api/v1/health` dan `https://NAMA.b4a.run/`. Keduanya harus terbuka.
Ini membuktikan server bisa dijangkau dari luar jaringan rumah/kampus. Simpan screenshot-nya (DP-11).

## 11. Rekrut penguji & kumpulkan bukti

1. (Opsional) nyalakan ping (bagian 4) selama masa uji.
2. Ambil screenshot Dashboard Admin → **Ringkasan pemakaian** (sebelum).
3. Bagikan tautan Edge Add-ons / ZIP + `docs/PASANG_EXTENSION.md` ke ≥ 5 teman.
4. Jalankan `docs/testing/UJI_PENGGUNA.md` (skenario, Google Form dari kuesioner, tabel rekap).
5. Ambil screenshot Ringkasan pemakaian (sesudah), lalu ekspor jawaban Form. Matikan ping.
6. Isi kolom **[BELUM DIUJI]** di `docs/testing/BLACKBOX_NaraVisi.md` bagian 6 (DP-01..DP-16), lalu buat ulang .docx:
   `python -I scripts/md_ke_docx.py docs/testing/BLACKBOX_NaraVisi.md docs/testing/BLACKBOX_NaraVisi.docx --landscape`.

## 12. Cadangan: Azure for Students (tanpa kartu, email kampus)

Azure for Students memberi **kredit US$100** tanpa kartu kredit; status mahasiswa diverifikasi lewat **email kampus**
(`…@…ac.id`). Satu akun per orang; masa berlaku kredit tertulis berbeda di halaman Microsoft (periksa di portal).
Bila kredit habis, layanan dihentikan — **tidak** ada tagihan otomatis.

Jalur yang disarankan: **Azure Container Apps** (paket *Consumption*, bisa skala ke 0 saat sepi sehingga hemat
kredit; alamat `*.azurecontainerapps.io` sudah ada di daftar "server bisa tidur" extension).

1. <https://azure.microsoft.com/free/students> → **Start free** → masuk dengan email kampus → verifikasi.
2. Pasang Azure CLI (`winget install -e --id Microsoft.AzureCLI`) → `az login` → pilih langganan *Azure for Students*.
3. Dari akar repo (ganti nilai bertanda `<…>`; rahasia diketik di terminal Anda sendiri, jangan disimpan di berkas repo):

```powershell
az extension add --name containerapp --upgrade
az group create --name naravisi-rg --location southeastasia
az containerapp up --name naravisi --resource-group naravisi-rg --location southeastasia `
  --source . --ingress external --target-port 8080 `
  --env-vars PORT=8080 NODE_ENV=production ENABLE_BLIP_FALLBACK=false MIDTRANS_IS_PRODUCTION=false AI_TIMEOUT_MS=45000
```

   `--source .` membangun `/Dockerfile` di Azure (memakai Azure Container Registry Basic yang dipotong dari kredit).
4. Portal Azure → Container App `naravisi` → **Settings → Secrets / Environment variables**: isi variabel yang sama
   dengan tabel bagian 3.1 (rahasia sebagai *Secret*), `PUBLIC_URL` = alamat *Application Url*. **Scale**: min 0, max 1
   replika; **Container**: 0.5 vCPU / 1 GiB cukup.
5. Lanjutkan bagian 3.2 dan 5–11 dengan alamat `https://naravisi.<…>.azurecontainerapps.io`.

Alternatif di langganan yang sama: **App Service** (Web App for Containers, Linux). Semua langkah Azure di atas
**[BELUM DIUJI]**.

## 13. Render Free (butuh kartu — tidak dipakai)

`render.yaml` (Blueprint) tetap ada dan sudah teruji formatnya (`backend/test/render.test.js`), tetapi Render kini
meminta **kartu kredit** saat membuat layanan. Bila suatu saat Anda punya kartu: **New → Blueprint** → repo `naravisi`
→ isi variabel `sync: false` sesuai tabel bagian 3.1 (`PORT` dan `PUBLIC_URL` diisi Render sendiri lewat
`RENDER_EXTERNAL_URL`). Render Free tidur setelah 15 menit tanpa trafik dan memberi 750 jam instans/bulan per
workspace; ping 24 jam memakai ±720–744 jam, jadi hanya cukup untuk satu layanan gratis.

## 14. Hugging Face Spaces (butuh PRO — tidak dipakai)

Sejak pertengahan 2026, akun **gratis** tidak bisa lagi membuat Space **Docker** di *CPU basic* (galat 402
"…requires a PRO subscription"). Image yang sama tetap berjalan di Space (port 7860, `PUBLIC_URL` otomatis dari
`SPACE_HOST`) bila Anda sudah punya PRO:

```powershell
npm run hf:siapkan                      # menyusun dist\hf-space\ (Dockerfile, README Space, backend, ai-service)
cd dist\hf-space
git init -b main                        # sekali saja
git remote add space https://huggingface.co/spaces/NAMA-AKUN/naravisi     # sekali saja
git add -A
git commit -m "Server NaraVisi 1.2.0"
git pull space main --allow-unrelated-histories --no-edit   # pertama kali
git push space main
```

## 15. Server tetap untuk penguji: ngrok dari laptop (dengan jadwal uji)

Karena Back4app Free hanya memberi alamat sementara (sekitar 60 menit, bagian 3), server yang dipakai penguji adalah laptop
pemilik proyek yang dibuka ke internet lewat **ngrok** (domain statis gratis, HTTPS dari ngrok). Laptop harus menyala,
jadi umumkan **jadwal uji** ke penguji, mis. di catatan rilis dan Google Form:

| Hari | Jam (WITA) | Catatan |
|---|---|---|
| Senin–Jumat | 19.00–22.00 | contoh; sesuaikan, tulis juga di `docs/RILIS_v1.2.md` |
| Sabtu | 09.00–12.00 | contoh |

Di luar jadwal, extension membacakan "Tidak dapat terhubung ke server NaraVisi" dan tetap memberi hasil pengenalan di
perangkat.

**Domain ngrok proyek ini:** `https://lapped-observant-quirk.ngrok-free.dev` (akhiran `.ngrok-free.dev`). Domain ini
**tidak** ditulis di kode. Skrip membacanya dari variabel lingkungan Windows `NGROK_DOMAIN`.

1. `winget install --id ngrok.ngrok` → daftar di <https://dashboard.ngrok.com> (gratis) → salin **Authtoken** →
   `ngrok config add-authtoken <TOKEN>`. Token disimpan di konfigurasi ngrok, bukan di repo.
2. Dashboard ngrok → **Domains** → klaim **satu domain statis gratis** (akun baru mendapat akhiran `.ngrok-free.dev`).
3. Simpan domain itu sekali, lalu **buka PowerShell baru**:
   `setx NGROK_DOMAIN lapped-observant-quirk.ngrok-free.dev`
4. Siapkan `backend\.env` (MySQL lokal Laragon, `APP_ENV=production`, kunci lengkap) dan `ai-service\.env` seperti
   README bagian "Menjalankan di laptop". Di `backend\.env`, `ALLOWED_ORIGINS` berisi ID extension
   (`chrome-extension://lmiclmfijkhmammedbldehbpbbfmhhme`, ditambah ID Edge bila sudah ada). `PUBLIC_URL` dan
   `TRUST_PROXY` **tidak perlu** diisi di `.env`: skrip mengisinya untuk proses backend
   (`PUBLIC_URL=https://<NGROK_DOMAIN>`, `TRUST_PROXY=1` karena ngrok = satu reverse proxy). `PUBLIC_URL` https
   membuat backend production selalu mengirim HSTS. Pembatas login membaca IP pengguna dari `X-Forwarded-For` yang
   ditambahkan ngrok.
5. Periksa tanpa menyalakan apa pun:
   `powershell -ExecutionPolicy Bypass -File scripts\start-online-ngrok.ps1 -Cek`
   → menampilkan domain, `PUBLIC_URL`, `TRUST_PROXY`, alamat API. Domain yang bukan ngrok (mis.
   `…ngrok-free.dev.jahat.example`) ditolak.
6. Jalankan: `powershell -ExecutionPolicy Bypass -File scripts\start-online-ngrok.ps1`
   (atau `-Domain <domain>` untuk sekali pakai). Skrip menyalakan MySQL → AI → backend → ngrok, lalu memeriksa
   `/api/v1/health` lewat alamat publik.
7. Bukti: `node scripts/uji-asap-server.mjs --url https://lapped-observant-quirk.ngrok-free.dev --tanpa-deskripsi --out docs/testing/LAMPIRAN/uji-online/uji-asap-ngrok-<tanggal>.txt`
   (DP-21 HSTS, DP-22 rate limit 429 pada percobaan ke-11).
8. Extension: build ZIP dengan alamat ini
   (`npm run build:extension -- --api https://lapped-observant-quirk.ngrok-free.dev --key "E:\kunci-naravisi\naravisi-extension.pem"`)
   atau Pengaturan extension → Koneksi server → tempel alamatnya → Simpan alamat.
9. Selesai jadwal uji: `powershell -ExecutionPolicy Bypass -File scripts\stop-online-ngrok.ps1`.

**Halaman peringatan ngrok.** ngrok gratis menjawab permintaan dari browser dengan halaman peringatan HTML, kecuali
ada header `ngrok-skip-browser-warning`. Extension mengirim header itu otomatis untuk **semua** domain ngrok. Daftarnya
satu konstanta `DOMAIN_NGROK` di `extension/shared/config.js`: `ngrok-free.app`, `ngrok-free.dev`, `ngrok.app`,
`ngrok.dev`, `ngrok.io`. Hanya subdomain asli yang dikenali; `ngrok-free.dev.jahat.example` atau `contoh.ngrok-free.devv`
tidak. Daftar yang sama ada di `$DomainNgrok` pada skrip PowerShell, dan tes unit memastikan keduanya sama. CORS
backend sudah mengizinkan header itu.

## 16. Kalau error

| Gejala | Penyebab paling mungkin | Yang dilakukan |
|---|---|---|
| Back4app: build gagal "Dockerfile not found" | Root Directory bukan `/` | Settings → Root Directory = `/` → Redeploy |
| Back4app: build sangat lama / *timeout* | CPU 0.25 saat `pip install`/`npm ci` | Redeploy sekali lagi (lapisan cache dipakai ulang) |
| Back4app: deploy "unhealthy" / port tidak menjawab | `PORT` tidak diisi atau tidak sama dengan Port aplikasi | isi `PORT=8080` dan Port aplikasi 8080 → Redeploy |
| Log: `NaraVisi tidak dapat dijalankan (APP_ENV=production)` + daftar | variabel belum lengkap (sering: `PUBLIC_URL`) | isi variabel yang disebut di daftar itu → Redeploy |
| Log: `ER_ACCESS_DENIED_ERROR` | user/sandi TiDB salah (user harus berawalan, mis. `xxxx.root`) | Generate Password ulang di TiDB, perbarui `MYSQL_PASSWORD` |
| Log: `self-signed certificate` / `unable to get local issuer` | penyedia memakai CA sendiri (Aiven) | isi `DB_SSL_CA` dengan isi `ca.pem` |
| Log: `Connections using insecure transport are prohibited` | TLS mati | pastikan `DB_SSL` tidak diisi `false` |
| Log: `ETIMEDOUT` ke host DB | host/port salah, atau kuota TiDB bulan ini habis | cek Connect di TiDB; lihat *Usage* |
| Kontainer restart berulang, Metrics memori menyentuh 256 MB (OOM) | BLIP diaktifkan, atau beban tidak wajar | pastikan `ENABLE_BLIP_FALLBACK=false`; jangan menaikkan `NODE_OPTIONS` |
| `/health` → `"ai":{"ok":false}` | kunci/model Gemini salah atau ai-service mati | Logs: cari `ai-service berhenti` / galat Gemini; perbaiki variabel |
| Deskripsi sering "terlalu lama menjawab" (`AI_TIMEOUT`) | Gemini lambat, CPU 0.25 | naikkan `AI_TIMEOUT_MS` (mis. 45000–60000) → Redeploy |
| Extension: "Layanan AI sedang penuh…" lalu deskripsi sederhana | kuota Gemini (dan OpenRouter) habis; `/health` → `state: istirahat` | tunggu `istirahat_detik`; isi OpenRouter (3.5); kuota harian pulih ±15.00/16.00 WITA |
| Uji asap: `Strict-Transport-Security: TIDAK ADA` | `PUBLIC_URL` bukan `https://…`, atau server belum memakai versi 1 Des 2026 | isi `PUBLIC_URL` dengan alamat https sebenarnya → Redeploy |
| Uji asap: login salah selalu 401, 429 baru pada percobaan ke-21 | IP klien tidak terbaca (proxy lebih dari 1 hop) | `TRUST_PROXY=2` → Redeploy (bagian 3.1) |
| `/health` → `openrouter` `tanpa_kunci` | `OPENROUTER_API_KEY` atau `OPENROUTER_MODEL` kosong | isi keduanya (3.5) → Redeploy |
| Kontainer berhenti berulang, log `backend berhenti (kode 1)` | backend gagal start (konfigurasi/DB), pengawas mematikan semua | baca baris galat tepat di atasnya |
| Extension: "Server sedang dinyalakan…" lalu "belum menyala setelah 90 detik" | build ulang / start lama / kontainer diblokir (jatah habis) | tunggu 1–2 menit lalu tekan Enter lagi; cek dasbor Back4app |
| Extension: "…menjawab, tetapi bukan server NaraVisi" | alamat API salah (bukan `b4a.run`), atau halaman login Wi-Fi | periksa alamat di Pengaturan |
| Extension: "Tidak dapat terhubung…" | internet putus / alamat salah | buka `/api/v1/health` di browser yang sama |
| Pembayaran: status tetap Gratis | Notification URL belum diisi | bagian 5; tombol "Cek status pembayaran" tetap memeriksa langsung ke Midtrans |
| Dashboard Admin: "Email atau kata sandi salah" | Admin dibuat dengan sandi lama (akun yang sudah ada tidak ditimpa) | pakai sandi saat pertama dibuat, atau ubah lewat Admin lain |
| Back4app memblokir kontainer gratis | jatah bulanan terlampaui | tunggu awal bulan, atau pindah ke Azure (bagian 12) / ngrok (bagian 15) |

## 17. Ringkasan rahasia & keamanan

- Rahasia hanya ada di Environment Variables Back4app (atau Secrets Azure) dan di pengelola sandi. Tidak ada `.env`
  di image, dan `render.yaml` tidak berisi nilai rahasia.
- ai-service hanya mendengarkan 127.0.0.1 di dalam kontainer; yang terbuka hanya backend.
- Kontainer berjalan sebagai pengguna non-root uid 1000.
- Koneksi ke TiDB terenkripsi TLS ≥ 1.2 dengan pemeriksaan sertifikat.
- Pembayaran tetap **Midtrans Sandbox**.

## 18. Batasan layanan gratis (dicek 30 November 2026 — periksa lagi sebelum dipakai)

| Layanan | Batasan yang perlu diketahui | Sumber |
|---|---|---|
| Back4app Containers Free | 0.25 CPU, 256 MB RAM, alamat `*.b4a.run`, tanpa kartu; jatah direset tiap bulan, lewat jatah → kontainer gratis diblokir; perilaku tidur saat sepi tidak disebut di halaman harga | [back4app.com/pricing/container-as-a-service](https://back4app.com/pricing/container-as-a-service), [docs-containers](https://back4app.com/docs-containers) |
| Azure for Students | kredit US$100 tanpa kartu, verifikasi email kampus, satu akun per orang; masa berlaku kredit tertulis berbeda di halaman Microsoft | [azure.microsoft.com/free/students](https://azure.microsoft.com/en-us/free/students) |
| TiDB Cloud Starter | hingga 5 cluster gratis/organisasi; tiap cluster 5 GiB row storage + 50 juta Request Unit/bulan; lewat kuota → dibatasi sampai bulan berikutnya; wajib TLS, port 4000 | [docs.pingcap.com — limitations](https://docs.pingcap.com/tidbcloud/serverless-limitations/) |
| Render Free | **meminta kartu**; tidur setelah 15 menit; 750 jam instans/bulan per workspace; 512 MB RAM | [render.com/docs/free](https://render.com/docs/free) |
| Hugging Face Spaces | Docker di CPU basic gratis kini butuh **PRO** untuk Space baru (laporan komunitas) | [forum HF](https://discuss.huggingface.co/t/docker-sdk-now-marked-as-paid-when-creating-a-new-space/177580) |
| Aiven Free MySQL | MySQL gratis untuk layanan baru dinyatakan dihentikan | [aiven.io/free-mysql-database-retired](https://aiven.io/free-mysql-database-retired) |
| ngrok Free | 1 domain statis gratis; halaman peringatan untuk browser (dilewati dengan header); laptop harus menyala | [ngrok — free plan limits](https://ngrok.com/docs/pricing-limits/free-plan-limits.md) |
| Microsoft Edge Add-ons | pendaftaran developer gratis; Kebijakan Privasi wajib bila mengumpulkan data pribadi; review beberapa hari | [learn.microsoft.com — publish](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/publish/publish-extension) |
| Google AI Studio (Gemini) gratis | batas permintaan per menit/hari; data tingkat gratis dapat dipakai Google untuk meningkatkan produk | <https://ai.google.dev/gemini-api/docs/rate-limits> |
| OpenRouter model `:free` | batas per menit & per hari kecil; daftar model gratis sering berubah | <https://openrouter.ai/docs/api-reference/limits> |
| Midtrans Sandbox | hanya simulasi; tidak ada uang sungguhan | <https://docs.midtrans.com> |
