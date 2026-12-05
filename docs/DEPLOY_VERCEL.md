# Deploy Server NaraVisi ke Vercel + TiDB Cloud Starter

Server NaraVisi berjalan **24 jam** di **Vercel (paket Hobby, gratis)** dengan basis data **TiDB Cloud Starter**
(MySQL, port 4000, wajib TLS). ngrok dari laptop tetap menjadi **cadangan** (lihat `docs/DEPLOY_GRATIS.md`).

> Panduan ini berisi langkah di dasbor yang **dikerjakan sendiri oleh pemilik proyek**. Nilai rahasia (kunci,
> sandi, token) **tidak pernah** ditulis di repo, di extension, atau di dokumen ini; yang tercantum hanya **NAMA**
> variabelnya.

## 1. Arsitektur

```
Extension (Chrome)  ──HTTPS──►  https://<proyek>.vercel.app
                                 ├─ /admin/*         → berkas statis backend/public/admin (header keamanan dari vercel.json)
                                 └─ semua rute lain  → Vercel Function backend/api/index.js (Express, src/app.js)
                                                         ├─ TiDB Cloud Starter (MySQL, TLS, pool 3 koneksi/instance)
                                                         ├─ Gemini API  → cadangan OpenRouter → cadangan Hugging Face
                                                         └─ Midtrans Sandbox (webhook /api/v1/payments/notification)
```

**Keputusan: rantai AI dipanggil langsung dari Node (`AI_MODE=direct`), bukan fungsi Python.**

| Pertimbangan | Fungsi Python (FastAPI) di Vercel | Langsung dari Node (dipilih) |
|---|---|---|
| Ukuran | torch + transformers (BLIP) jauh melebihi batas ukuran fungsi | Tanpa dependensi baru (`fetch` bawaan Node) |
| Waktu | Dua cold start (Node + Python) + satu lompatan HTTP internal | Satu cold start, tanpa lompatan internal |
| State | Status "istirahat" provider hanya di memori proses Python | Disimpan di tabel `istirahat_provider`, berlaku untuk semua instance |
| Basis data | Python tidak memakai DB | Satu pool bersama untuk API, cache, dan status provider |

Rantai sama dengan layanan Python (`ai-service/app/service.py`): satu mata rantai per model Gemini, lalu OpenRouter,
lalu Hugging Face. Prompt dan cara menyusun kalimat diporting apa adanya (`backend/src/services/ai/prompts.js`); tes
`backend/test/aiDirect.test.js` memastikan `SYSTEM_INSTRUCTION` dan prompt pengguna **sama persis** dengan versi
Python. **BLIP dimatikan** di Vercel (model lokal terlalu besar). Layanan Python tetap dipakai untuk server lokal/ngrok
(`AI_MODE=service`).

**State serverless.** Setiap instance fungsi bisa berbeda dan bisa dimatikan kapan saja, jadi semua state yang dulu
di memori dipindah ke basis data (skema versi 3):

| State | Tabel | Isi |
|---|---|---|
| Batas login gagal (per akun & per IP) | `batas_login` | hash SHA-256 kunci, jumlah, waktu reset (email/IP asli tidak disimpan) |
| Istirahat provider AI (kuota 429) | `istirahat_provider` | `gemini:<model>`, sampai kapan, alasan |
| Cache deskripsi | `cache_deskripsi` | hash gambar + bahasa → teks hasil AI (byte gambar **tidak** disimpan) |
| Kuota harian | `kuota_harian` (sudah di DB sejak awal) | — |

**Batas ukuran.** Vercel menolak body > 4,5 MB. Server menolak body > 4 MB dengan `413 IMAGE_TOO_LARGE` dan pesan
jelas ("Perbarui extension…"); gambar maksimal 3 MB. Extension 1.2.2 mengecilkan gambar otomatis (≤ 2,8 MB, sisi
≤ 1280 px, JPEG) dan mengubah GIF/BMP/AVIF/SVG menjadi JPEG sebelum dikirim.

**Migrasi.** Fungsi **tidak** membuat atau mengubah tabel saat cold start (hanya membaca versi skema). Tabel dibuat
**sekali** dari komputer pemilik proyek dengan `npm run db:migrate`. Bila belum, setiap permintaan dijawab
`503 DB_BELUM_DIMIGRASI`.

## 2. Siapkan TiDB Cloud Starter

1. Buka **tidbcloud.com** → masuk → **Create Cluster** → pilih **Starter** (gratis) → region terdekat (mis. Singapura).
2. Di cluster → **Connect** → *Connection Type*: **Public** → *Connect With*: **General**.
3. Klik **Generate Password** dan simpan di pengelola sandi (hanya tampil sekali).
4. Catat **Host**, **Port** (4000), **User** (berawalan prefiks, mis. `xxxx.root`). Nama database: `naravisi`
   (dibuat otomatis oleh `db:migrate`).
5. TiDB Cloud memakai sertifikat publik tepercaya, jadi `DB_SSL_CA` **dikosongkan**; cukup `DB_SSL=true`.

## 3. Jalankan migrasi & akun penguji ke TiDB (sekali, dari laptop)

Buat berkas **`backend/.env.tidb`** (sudah diabaikan git karena berpola `.env*`; **jangan** di-commit) berisi NAMA
berikut dengan nilai dari langkah 2:

```
DB_DRIVER=mysql
MYSQL_HOST=
MYSQL_PORT=4000
MYSQL_USER=
MYSQL_PASSWORD=
MYSQL_DATABASE=naravisi
DB_SSL=true
ADMIN_NAME=
ADMIN_EMAIL=
ADMIN_PASSWORD=
PENGUJI_NAMA=
PENGUJI_EMAIL=
PENGUJI_PASSWORD=
```

Lalu di PowerShell:

```powershell
cd backend
npm run db:migrate -- --env .env.tidb
npm run db:penguji -- --env .env.tidb
```

`--env <berkas>` **menggantikan** `backend/.env` (berkas `.env` lokal tidak dibaca sama sekali), jadi migrasi tidak
pernah tercampur dengan basis data lokal. Hasil yang diharapkan:

```
Variabel   : dari .env.tidb (backend/.env tidak dibaca)
Basis data : MySQL <host>:4000/naravisi (TLS)
✔ Skema versi 3 (aplikasi butuh 3).
✔ 1 paket Premium ditambahkan.
✔ Akun Admin <email> dibuat.
```

Aman dijalankan ulang (hanya menambah yang belum ada). Jalankan lagi setiap kali versi NaraVisi baru menaikkan versi
skema. Tanpa `DB_SSL=true` ke host `*.tidbcloud.com`, skrip berhenti dengan pesan "TiDB Cloud mewajibkan TLS".

## 4. Impor repo ke Vercel

1. `git push` repo ke GitHub (dikerjakan sendiri).
2. Buka **vercel.com** → **Sign Up / Log In** → **Continue with GitHub** → izinkan akses ke repo NaraVisi.
3. **Add New… → Project** → pilih repo NaraVisi → **Import**.
4. Pengaturan proyek:

   | Pengaturan | Nilai |
   |---|---|
   | **Root Directory** | `backend` (klik *Edit*, pilih folder `backend`) |
   | **Framework Preset** | **Other** |
   | Build Command | kosong (override **off**) |
   | Output Directory | dibiarkan; diatur `backend/vercel.json` (`public`) |
   | Install Command | dibiarkan; diatur `backend/vercel.json` (`npm ci --omit=dev`) |
   | Node.js Version (Settings → General) | **22.x** atau lebih baru |

5. Sebelum **Deploy**, buka **Environment Variables** (langkah 5). Bila sudah terlanjur deploy, isi variabel lalu
   **Deployments → ⋯ → Redeploy**.

`backend/vercel.json` mengatur semuanya: fungsi `api/index.js` (maks. 60 detik, menyertakan `src/db/*.sql`),
rewrite semua rute kecuali `/admin/*` ke fungsi, redirect `/admin` → `/admin/`, dan header keamanan halaman admin
(CSP, `X-Frame-Options: DENY`, `nosniff`, `no-referrer`, HSTS).

## 5. Environment Variables di Vercel (NAMA saja)

Settings → **Environment Variables** → centang **Production** (dan **Preview** bila perlu).

| Nama | Wajib | Keterangan |
|---|---|---|
| `APP_ENV` | ya | `production` |
| `JWT_SECRET` | ya | ≥ 32 karakter acak (buat dengan `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) |
| `ALLOWED_ORIGINS` | ya | `chrome-extension://lmiclmfijkhmammedbldehbpbbfmhhme,chrome-extension://hnkmbjadckjfebebneacogbgeldiffkn` (ZIP & Chrome Web Store) |
| `PUBLIC_URL` | tidak | Kosong = domain produksi Vercel otomatis (`VERCEL_PROJECT_PRODUCTION_URL`). Isi bila memakai domain sendiri. |
| `DB_DRIVER` | ya | `mysql` |
| `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE` | ya | sama dengan `.env.tidb` |
| `DB_SSL` | ya | `true` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | ya | sama dengan `.env.tidb` (akun dibuat oleh `db:migrate`) |
| `MIDTRANS_SERVER_KEY` | ya | Server Key **Sandbox** |
| `MIDTRANS_IS_PRODUCTION` | ya | `false` (tetap Sandbox) |
| `GEMINI_API_KEY` | ya | kunci Google AI Studio |
| `GEMINI_MODELS` | ya | model Flash/Flash-Lite gratis, dipisah koma (sama dengan `ai-service/.env`) |
| `CAPTION_CHAIN` | tidak | bawaan `gemini,openrouter,hf`; harus diawali `gemini` |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | tidak | cadangan kedua (dilewati bila kosong) |
| `HF_TOKEN`, `HF_MODEL` | tidak | cadangan ketiga (dilewati bila kosong) |
| `AI_TIMEOUT_MS` | tidak | bawaan 25000 (harus < batas fungsi 60 dtk) |
| `TRUST_PROXY` | tidak | kosong = 1 (benar untuk Vercel: proxy Vercel menimpa `X-Forwarded-For` dengan IP asli) |

**Jangan** mengisi `AI_SERVICE_URL` di Vercel (mode otomatis menjadi `direct` bila `VERCEL=1` dan variabel itu kosong).
`VERCEL`, `VERCEL_PROJECT_PRODUCTION_URL` diisi Vercel sendiri. Nilai salah/kosong → fungsi menjawab
`503 KONFIGURASI_BELUM_LENGKAP`; rinciannya (nama variabel, tanpa nilai) ada di **Logs** proyek.

## 6. Domain & webhook Midtrans

- Alamat server: **`https://<proyek>.vercel.app`** (Settings → Domains; nama bisa diubah di sana). HTTPS & sertifikat
  otomatis.
- Midtrans Sandbox: **dashboard.sandbox.midtrans.com → Settings → Payment → Notification URL**:
  `https://<proyek>.vercel.app/api/v1/payments/notification`
- Finish/Unfinish/Error Redirect URL: `https://<proyek>.vercel.app/pay/finish`

## 7. Periksa `/health` & uji asap

Buka `https://<proyek>.vercel.app/api/v1/health` — harus `200` dengan `"status":"ok"`, `"ai":{"ok":true,"mode":"direct",
"blip":false,…}` dan `"cache":{"penyimpanan":"db",…}`. Tidak ada kunci atau sandi di jawaban ini.

Lalu dari laptop (memakai 1 kuota Gemini; tambah `--tanpa-deskripsi` untuk menghemat):

```powershell
node scripts/uji-asap-server.mjs --url https://<proyek>.vercel.app --out docs/testing/LAMPIRAN/uji-asap-vercel.txt
```

Yang diperiksa: platform Vercel (header `x-vercel-id`), mode AI, HTTPS & HSTS, header keamanan, CORS menolak origin
asing **dan** menerima kedua ID extension, body > 4 MB → `413 IMAGE_TOO_LARGE`, `/admin/` dengan CSP &
`X-Frame-Options`, daftar → masuk → 1 deskripsi → batas login gagal (429 pada percobaan ke-11 = IP klien terbaca
benar) → hapus akun sementara. Log disensor otomatis.

## 8. Build extension untuk server Vercel

```powershell
npm run build:extension -- --api https://<proyek>.vercel.app --toko
npm run build:extension -- --api https://<proyek>.vercel.app --key "E:\kunci-naravisi\naravisi-extension.pem"
```

Yang pertama untuk Chrome Web Store (tanpa `key`, diaudit `audit:remote-code` otomatis), yang kedua ZIP GitHub
Release (ID tetap `lmiclmfijkhmammedbldehbpbbfmhhme`).

## 9. Uji lokal tanpa login Vercel

`vercel dev` membutuhkan login Vercel. Sebagai gantinya, `npm run vercel:lokal` menjalankan **handler yang sama**
(`api/index.js`) di balik peniru platform yang membaca `backend/vercel.json` (redirect, statis + header, rewrite,
batas body 4,5 MB, header proxy `x-forwarded-*`, `VERCEL=1`). `--gemini-tiruan` memakai Gemini tiruan lokal (tanpa
kunci, tanpa kuota, gambar tidak keluar dari laptop).

```powershell
cd backend
npm run db:migrate -- --env .env.vercel-lokal        # berkas berisi DB_DRIVER=sqlite, SQLITE_PATH, JWT_SECRET, ALLOWED_ORIGINS
npm run vercel:lokal -- --env .env.vercel-lokal --port 3005 --gemini-tiruan
node ../scripts/uji-asap-server.mjs --url http://127.0.0.1:3005
```

Tes otomatis yang sama: `backend/test/vercel.test.js` (dua instance fungsi berbagi satu basis data: batas login
gagal & cache deskripsi berlaku lintas instance; skema tidak dibuat saat cold start; 413 untuk body besar).

## 10. Masalah umum

| Gejala | Penyebab & solusi |
|---|---|
| `503 DB_BELUM_DIMIGRASI` | Jalankan `npm run db:migrate -- --env .env.tidb` (langkah 3). |
| `503 KONFIGURASI_BELUM_LENGKAP` | Lihat **Logs** proyek: daftar NAMA variabel yang kosong/salah. Isi lalu Redeploy. |
| Extension: "server menolak" / CORS | `ALLOWED_ORIGINS` belum memuat ID extension yang dipakai (lihat `chrome://extensions`). |
| `AI_BUSY` terus-menerus | Kuota gratis Gemini habis (per model, reset tengah malam waktu Pasifik). Tambah model di `GEMINI_MODELS` atau isi cadangan OpenRouter. |
| `ETIMEDOUT`/`ECONNREFUSED` ke TiDB | Host/port salah, atau cluster Starter sedang dijeda. Port harus 4000, `DB_SSL=true`. |
| Server lambat di permintaan pertama | Cold start fungsi (± 1–3 detik). Wajar; permintaan berikutnya cepat. |
