# Deploy NaraVisi Gratis (tanpa kartu kredit)

Panduan langkah demi langkah untuk **pemilik proyek**. Semua akun dibuat dan diisi **sendiri**; tidak ada langkah yang
butuh kartu kredit (dicek 30 November 2026 — syarat layanan gratis sering berubah, lihat bagian 16). Perintah
`git push` ke GitHub maupun ke Space dijalankan sendiri.

Daftar centang ringkas: `docs/CHECKLIST_DEPLOY.md`.

## 0. Gambaran

```
Pengguna (Edge / Chrome + extension NaraVisi)
        │ HTTPS
        ▼
Server online gratis ─ satu kontainer Docker (deploy/huggingface/Dockerfile)
  ├─ backend Node.js   : port 7860 (Hugging Face) / PORT Render   ← satu-satunya yang terbuka
  └─ ai-service Python : 127.0.0.1:8000 (hanya di dalam kontainer) → Google Gemini (+ cadangan cloud opsional)
        │ TLS (DB_SSL=true)
        ▼
MySQL online gratis: TiDB Cloud Starter  ← akun, riwayat teks, kuota, transaksi (disk server TIDAK dipakai)

Cadangan demo di kelas: laptop (MySQL lokal + ai-service + backend) ─ ngrok domain tetap ─ internet
```

| Rencana | Server | Kapan dipakai |
|---|---|---|
| **A** | Hugging Face Spaces (SDK Docker) | utama, **bila** akun Anda masih boleh membuat Space Docker gratis (lihat peringatan di bawah) |
| **B** | Render (Free Web Service, Docker) | bila Space Docker meminta PRO / berbayar |
| **C** | laptop + ngrok | cadangan saat demo bila A/B bermasalah |

> **PERINGATAN (dicek 30 November 2026).** Beberapa laporan di forum Hugging Face (Juli–September 2026) dan sebuah
> pull request dokumentasi `huggingface_hub` menyebut bahwa akun **gratis** kini tidak bisa membuat Space **Docker**
> di hardware *CPU basic* ("…hosting Gradio and Docker Spaces on free cpu-basic requires a PRO subscription", galat 402).
> Belum ada pengumuman resmi yang saya temukan. Coba buat Space dulu (bagian 3); bila muncul pesan PRO/berbayar,
> **jangan berlangganan** — langsung pakai **Rencana B (Render)** di bagian 5. Image Docker-nya sama.

## 1. Siapkan bahan (sekali)

Simpan semua nilai di pengelola sandi (Bitwarden/KeePassXC), **bukan** di repo, chat, atau screenshot.

| Bahan | Cara mendapatkan |
|---|---|
| `GEMINI_API_KEY` | <https://aistudio.google.com/apikey> → Create API key |
| `GEMINI_MODEL` | nama model Flash/Flash-Lite gratis di AI Studio (uji proyek ini memakai `gemini-3.5-flash`) |
| `MIDTRANS_SERVER_KEY` | <https://dashboard.sandbox.midtrans.com> → Settings → Access Keys → **Server Key Sandbox** (`SB-Mid-server-…`) |
| `JWT_SECRET` | PowerShell: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | email Admin Anda + sandi baru ≥ 12 karakter |
| Kunci extension `.pem` | `npm run extension:kunci -- "E:\kunci-naravisi\naravisi-extension.pem"` (di **luar** repo; cadangkan) |

## 2. Database MySQL online: TiDB Cloud Starter

1. Buka <https://tidbcloud.com> → **Sign up** (bisa dengan akun Google/GitHub). Tidak perlu kartu untuk paket gratis.
2. **Create Cluster** → pilih **Starter** (gratis) → region terdekat, mis. **Singapore (ap-southeast-1)** → nama
   `naravisi` → **Create**. Jangan mengisi *spending limit* (biarkan 0 agar tidak pernah ditagih).
3. Setelah aktif: tombol **Connect** → *Connection Type* **Public** → *Connect With* **General**.
   - **Generate Password** → salin sandinya sekarang (hanya tampil sekali).
   - Catat **HOST** (mis. `gateway01.ap-southeast-1.prod.aws.tidbcloud.com`), **PORT** `4000`, **USERNAME**
     (berawalan, mis. `xxxxxxxx.root`).
4. **SQL Editor** (menu kiri) → jalankan `CREATE DATABASE IF NOT EXISTS naravisi;` (server juga mencoba membuatnya
   sendiri bila belum ada).
5. TLS: TiDB Cloud **mewajibkan** TLS. Sertifikatnya ditandatangani CA publik yang sudah dikenal Node.js, jadi cukup
   `DB_SSL=true` (bawaan image) dan **`DB_SSL_CA` dikosongkan**.

Tabel, paket Premium, dan akun Admin dibuat **otomatis** saat server pertama kali menyala (`DB_AUTO_SETUP`, bawaan
aktif). Data lama tidak pernah dihapus; tabel yang sudah ada tidak disentuh.

**Alternatif Aiven:** halaman Aiven sendiri saling bertentangan — salah satunya menyatakan paket MySQL gratis untuk
layanan **baru** sudah dihentikan (*retired*). Bila konsol Aiven Anda masih menawarkan MySQL *Free*: unduh `ca.pem` dari
halaman layanan, lalu isi Secret `DB_SSL_CA` dengan isi berkas itu (boleh satu baris dengan `\n`, atau base64-nya).

## 3. Rencana A — Buat Space Hugging Face

1. Daftar di <https://huggingface.co/join> (verifikasi email). Tanpa kartu.
2. <https://huggingface.co/new-space>:
   - **Space name**: mis. `naravisi` · **License**: MIT (atau sesuai `LICENSE.txt`)
   - **SDK**: **Docker** → template **Blank**
   - **Hardware**: **CPU basic · FREE**
   - **Visibility**: **Public** (Space privat butuh login Hugging Face, jadi extension orang lain tidak bisa memanggilnya)
3. **Create Space**. Bila muncul pesan bahwa Docker/CPU basic butuh **PRO** atau pembayaran → berhenti di sini, lanjut ke
   **bagian 5 (Render)**.
4. Alamat server Anda: `https://NAMA-AKUN-naravisi.hf.space` (lihat menu ⋮ → **Embed this Space** → *Direct URL*).

## 4. Rencana A — Isi Secrets & unggah kode ke Space

### 4.1 Variables and secrets

Space → **Settings** → **Variables and secrets** → **New secret** (untuk rahasia) / **New variable** (untuk yang tidak
rahasia):

| Nama | Jenis | Isi |
|---|---|---|
| `JWT_SECRET` | Secret | dari bagian 1 |
| `MIDTRANS_SERVER_KEY` | Secret | Server Key **Sandbox** |
| `MYSQL_HOST` | Secret | host TiDB |
| `MYSQL_PORT` | Variable | `4000` |
| `MYSQL_USER` | Secret | `xxxxxxxx.root` |
| `MYSQL_PASSWORD` | Secret | sandi TiDB |
| `MYSQL_DATABASE` | Variable | `naravisi` |
| `ADMIN_EMAIL` | Secret | email Admin |
| `ADMIN_PASSWORD` | Secret | sandi Admin ≥ 12 karakter |
| `GEMINI_API_KEY` | Secret | kunci AI Studio |
| `GEMINI_MODEL` | Variable | nama model |
| `ALLOWED_ORIGINS` | Variable | `chrome-extension://<ID ZIP>` (ID dicetak saat build, bagian 8). Tambah ID Edge nanti, dipisah koma |
| `PUBLIC_URL` | (opsional) | kosongkan — otomatis `https://<SPACE_HOST>` |
| `CAPTION_CHAIN` + `OPENROUTER_API_KEY`/`OPENROUTER_MODEL` | opsional | cadangan AI cloud bila kuota Gemini habis, mis. `gemini,openrouter` |
| `DB_SSL_CA` | Secret, hanya Aiven | isi `ca.pem` |

Yang sudah diatur image (tidak perlu diisi): `APP_ENV=production`, `PORT=7860`, `DB_DRIVER=mysql`, `DB_SSL=true`,
`TRUST_PROXY=1`, `CAPTION_PROVIDER=gemini`, `MIDTRANS_IS_PRODUCTION=false`, `ENABLE_BLIP_FALLBACK=false`.

**Tentang `ENABLE_BLIP_FALLBACK=false`.** Image tidak memuat torch/BLIP (±2 GB), sehingga build lebih cepat dan Space
menyala dalam hitungan detik, bukan menit (model BLIP ±1,3 GB harus diunduh ulang setiap Space menyala karena disk Space
tidak permanen). Dampaknya: bila Gemini gagal (mis. kuota gratis habis, 429), **tidak ada cadangan BLIP di server**.
Server lalu menjawab galat AI yang jelas; extension membacakan "Deskripsi sederhana (tanpa AI)" dari pengenalan lokal di
perangkat pengguna, **tanpa** memotong kuota dan tanpa riwayat. Untuk cadangan di server, isi `CAPTION_CHAIN` dengan
penyedia cloud gratis. Mengaktifkan BLIP: ubah `ARG ENABLE_BLIP_FALLBACK=false` menjadi `true` di Dockerfile Space.

### 4.2 Unggah kode

Remote Space **terpisah** dari GitHub dan Anda tambahkan sendiri. Butuh token Hugging Face berizin **write**
(<https://huggingface.co/settings/tokens> → *Create new token* → *Write*); dipakai sebagai sandi saat `git push`.

```powershell
cd E:\NaraVisi_Final\naravisi
npm run hf:siapkan                      # menyusun dist\hf-space\ (Dockerfile, README Space, backend, ai-service)
cd dist\hf-space
git init -b main                        # sekali saja
git remote add space https://huggingface.co/spaces/NAMA-AKUN/naravisi     # sekali saja
git add -A
git commit -m "Server NaraVisi 1.2.0"
git pull space main --allow-unrelated-histories --no-edit   # pertama kali: gabung README awal buatan Space
git push space main                     # Username: NAMA-AKUN, Password: token write
```

Bila `git pull` bentrok di `README.md`: pilih versi dari `dist\hf-space` (front matter `sdk: docker`,
`app_port: 7860`), `git add README.md`, `git commit`, lalu push lagi. Pembaruan berikutnya: ulangi dari
`npm run hf:siapkan` (folder `.git` di `dist\hf-space` dipertahankan), lalu `git add -A`, `commit`, `push`.

### 4.3 Cek

1. Tab **Logs** Space: *Build* selesai, lalu *Container* menampilkan `[start] ai-service berjalan…`,
   `Mode : production`, `Basis data : MySQL … (TLS)`, `✔ Skema MySQL dibuat otomatis` (pertama kali), `✔ Akun Admin … dibuat`.
2. Buka `https://NAMA-AKUN-naravisi.hf.space/api/v1/health` → `"status":"ok"` dan `"ai":{"ok":true,…}`.
3. Buka `https://NAMA-AKUN-naravisi.hf.space/` → "Server NaraVisi berjalan".

Space gratis **tidur** bila lama tidak dipakai (forum HF menyebut ±48 jam di CPU basic) dan menyala lagi saat ada
permintaan; extension menangani ini otomatis.

## 5. Rencana B — Render (bila Space Docker butuh PRO)

Render menyatakan *Free Web Service* tidak meminta kartu kredit (dicek 30 November 2026; satu panduan pihak ketiga
menyebut sebaliknya — bila Render meminta kartu, gunakan Rencana C saat demo).

1. Pastikan repo GitHub sudah Anda push (publik).
2. <https://dashboard.render.com> → daftar dengan GitHub → **New** → **Web Service** → pilih repo `naravisi`.
3. Isi: **Language** Docker · **Branch** `main` · **Dockerfile Path** `deploy/huggingface/Dockerfile` ·
   **Docker Build Context Directory** `.` · **Instance Type** **Free** · **Health Check Path** `/api/v1/health`.
4. **Environment Variables**: sama dengan tabel 4.1 (tanpa `PORT` — Render mengisinya sendiri). `PUBLIC_URL` boleh
   kosong (otomatis dari `RENDER_EXTERNAL_URL`).
5. **Deploy Web Service** → tunggu log `Mode : production` → buka `https://NAMA.onrender.com/api/v1/health`.

Batasan Render Free: tidur setelah 15 menit tanpa permintaan (menyala lagi ±1 menit — extension menunggu otomatis),
750 jam instance per bulan per workspace, RAM 512 MB, disk tidak permanen (aman: data di TiDB).

## 6. Rencana C — Cadangan ngrok dari laptop (demo di kelas)

1. `winget install --id ngrok.ngrok` → daftar di <https://dashboard.ngrok.com> (gratis) → salin **Authtoken** →
   `ngrok config add-authtoken <TOKEN>` (token disimpan di konfigurasi ngrok, bukan di repo).
2. Dashboard ngrok → **Domains** → klaim **satu domain statis gratis** (mis. `nama-anda.ngrok-free.app`).
3. Siapkan `backend\.env` (MySQL lokal Laragon, `APP_ENV=production`, kunci lengkap, `ALLOWED_ORIGINS`) dan
   `ai-service\.env` seperti README "Menjalankan di laptop".
4. Jalankan: `powershell -ExecutionPolicy Bypass -File scripts\start-online-ngrok.ps1 -Domain nama-anda.ngrok-free.app`
   (atau set `$env:NARAVISI_NGROK_DOMAIN` sekali). Skrip menyalakan MySQL → AI → backend (`PUBLIC_URL` = domain ngrok,
   `TRUST_PROXY=1`) → ngrok, lalu memeriksa `https://nama-anda.ngrok-free.app/api/v1/health`.
5. Extension: build khusus `npm run build:extension -- --api https://nama-anda.ngrok-free.app --key …`, **atau** di
   Pengaturan → Koneksi server tempel `https://nama-anda.ngrok-free.app` → Simpan alamat (otomatis menjadi `…/api/v1`).
   Extension mengirim header `ngrok-skip-browser-warning`, jadi halaman peringatan ngrok gratis tidak mengganggu.
6. Selesai demo: `powershell -ExecutionPolicy Bypass -File scripts\stop-online-ngrok.ps1`.

Bila `ngrok http --url=…` ditolak (versi agent lama): `ngrok update`, atau ubah `--url=` menjadi `--domain=` di skrip.

## 7. URL notifikasi Midtrans Sandbox

<https://dashboard.sandbox.midtrans.com> → **Settings** → **Payment** (*Configuration*) → **Payment Notification URL**:
`https://<alamat-server>/api/v1/payments/notification` → **Update**. Finish/Unfinish/Error redirect boleh
`https://<alamat-server>/pay/finish`. Tetap **Sandbox**: jangan mengisi kunci Production.

## 8. Build & pasang extension

```powershell
npm install
# ZIP untuk GitHub Releases (ID tetap dari kunci Anda) — ID dicetak → isi ALLOWED_ORIGINS
npm run build:extension -- --api https://NAMA-AKUN-naravisi.hf.space --key "E:\kunci-naravisi\naravisi-extension.pem"
# Paket Microsoft Edge Add-ons (tanpa kunci)
npm run build:extension -- --api https://NAMA-AKUN-naravisi.hf.space --toko
```

Hasil di `dist\`. Pasang ZIP sendiri dulu (`docs/PASANG_EXTENSION.md` Bagian A2), daftar akun, coba Alt+Shift+K.

## 9. Microsoft Edge Add-ons

Ikuti `docs/EDGE_ADDONS.md` (pendaftaran Partner Center gratis, teks listing siap salin, alasan permission, catatan
reviewer + akun penguji `npm run db:penguji`, daftar screenshot). Setelah disetujui, tambahkan **ID Edge** ke
`ALLOWED_ORIGINS`.

## 10. GitHub Releases

```powershell
gh release create v1.2.0 "dist/naravisi-extension-1.2.0.zip" --title "NaraVisi 1.2.0" --notes-file "dist/RILIS-1.2.0.md"
```

Atau lewat web: repo → **Releases** → **Draft a new release** → tag `v1.2.0` → seret ZIP → **Publish**. Jangan
unggah `.pem` atau ZIP `-edge`.

## 11. GitHub Pages

Ikuti `docs/GITHUB_PAGES.md` (Settings → Pages → Source **GitHub Actions**). Halaman Kebijakan Privasi
`https://f78rif.github.io/naravisi/privasi.html` dipakai di listing Edge Add-ons.

## 12. Uji dari HP dengan data seluler

Matikan Wi-Fi HP → buka `https://<alamat-server>/api/v1/health` dan `https://<alamat-server>/` → harus terbuka. Ini
membuktikan server bisa dijangkau dari luar jaringan rumah/kampus. Simpan screenshot (DP-11).

## 13. Rekrut penguji & kumpulkan bukti

1. Ambil screenshot Dashboard Admin → **Ringkasan pemakaian** (sebelum).
2. Bagikan tautan Edge Add-ons / ZIP + `docs/PASANG_EXTENSION.md` ke ≥ 5 teman.
3. Jalankan `docs/testing/UJI_PENGGUNA.md` (skenario, Google Form dari kuesioner, tabel rekap).
4. Screenshot Ringkasan pemakaian (sesudah); ekspor jawaban Form.
5. Isi kolom **[BELUM DIUJI]** di `docs/testing/BLACKBOX_NaraVisi.md` bagian 6 (DP-01..DP-13), buat ulang .docx:
   `python -I scripts/md_ke_docx.py docs/testing/BLACKBOX_NaraVisi.md docs/testing/BLACKBOX_NaraVisi.docx --landscape`.

## 14. Kalau error

| Gejala | Penyebab paling mungkin | Yang dilakukan |
|---|---|---|
| Space: "requires a PRO subscription" / 402 | kebijakan baru HF untuk Docker di CPU basic | Rencana B (Render); jangan berlangganan |
| Log: `NaraVisi tidak dapat dijalankan (APP_ENV=production)` + daftar | Secret belum lengkap | isi variabel yang disebut di daftar itu, Space menyala ulang otomatis |
| Log: `ER_ACCESS_DENIED_ERROR` | user/sandi TiDB salah (user harus berawalan, mis. `xxxx.root`) | Generate Password ulang di TiDB, perbarui Secret |
| Log: `self-signed certificate` / `unable to get local issuer` | penyedia memakai CA sendiri (Aiven) | isi `DB_SSL_CA` dengan isi `ca.pem` |
| Log: `Connections using insecure transport are prohibited` | TLS mati | pastikan `DB_SSL` tidak diisi `false` |
| Log: `ETIMEDOUT` ke host DB | host/port salah, atau kuota TiDB bulan ini habis (dibatasi) | cek Connect di TiDB; lihat *Usage* |
| `/health` → `"ai":{"ok":false}` | kunci/model Gemini salah atau ai-service mati | Logs: cari `ai-service berhenti` / galat Gemini; perbaiki Secret |
| Container berhenti berulang, log `backend berhenti (kode 1)` | backend gagal start (konfigurasi/DB) → pengawas mematikan semua | baca baris galat tepat di atasnya |
| Extension: "Server sedang dinyalakan…" lalu "belum menyala setelah 60 detik" | build ulang / start lama | tunggu 1–2 menit, tekan Enter lagi; cek Logs |
| Extension: "…menjawab, tetapi bukan server NaraVisi" | alamat API salah, atau halaman peringatan ngrok | periksa alamat di Pengaturan; untuk ngrok pakai extension versi ini |
| Extension: "Tidak dapat terhubung…" | internet putus / alamat salah | buka `/api/v1/health` di browser yang sama |
| Pembayaran: status tetap Gratis | Notification URL belum diisi | bagian 7; tombol "Cek status pembayaran" tetap memeriksa langsung ke Midtrans |
| Dashboard Admin: "Email atau kata sandi salah" | Admin dibuat dengan sandi lama (akun yang sudah ada tidak ditimpa) | pakai sandi saat pertama dibuat, atau ubah lewat Admin lain |
| Push ke Space ditolak (`403`/`Authentication failed`) | token tanpa izin write | buat token **Write** |

## 15. Ringkasan rahasia & keamanan

- Rahasia hanya di Secrets Space/Render dan pengelola sandi; tidak ada `.env` di image (`siapkan-space.mjs` menolak
  menyalin `.env`, `.pem`, `.key`).
- ai-service hanya mendengarkan 127.0.0.1 di dalam kontainer; yang terbuka hanya backend.
- Kontainer berjalan sebagai pengguna non-root uid 1000.
- Koneksi ke TiDB terenkripsi TLS ≥ 1.2 dengan pemeriksaan sertifikat.
- Pembayaran tetap **Midtrans Sandbox**.

## 16. Batasan layanan gratis (dicek 30 November 2026 — periksa lagi sebelum dipakai)

| Layanan | Batasan yang perlu diketahui | Sumber |
|---|---|---|
| Hugging Face Spaces | Space gratis tidur bila lama tak dipakai (±48 jam, menurut forum); disk tidak permanen; **laporan komunitas: Docker di CPU basic gratis kini butuh PRO untuk Space baru** | [forum HF](https://discuss.huggingface.co/t/docker-sdk-now-marked-as-paid-when-creating-a-new-space/177580), [PR huggingface_hub #5037](https://gh.ali360.cloudns.ch/huggingface/huggingface_hub/pull/5037) |
| Render Free | tidur setelah 15 menit; ±1 menit untuk menyala; 750 jam/bulan; 512 MB RAM; disk hilang saat restart | [render.com/docs/free](https://render.com/docs/free) |
| TiDB Cloud Starter | hingga 5 cluster gratis/organisasi; tiap cluster 5 GiB row storage + 50 juta Request Unit/bulan; lewat kuota → dibatasi sampai bulan berikutnya (kecuali diberi spending limit); wajib TLS, port 4000 | [docs.pingcap.com — limitations](https://docs.pingcap.com/tidbcloud/serverless-limitations/), [FAQ](https://docs.pingcap.com/tidbcloud/serverless-faqs/) |
| Aiven Free MySQL | halaman Aiven menyatakan MySQL gratis untuk layanan baru sudah dihentikan; penyimpanan paket gratis diturunkan ke 1 GB (Mei 2025) | [aiven.io/free-mysql-database-retired](https://aiven.io/free-mysql-database-retired) |
| ngrok Free | 1 domain statis gratis; halaman peringatan untuk browser (dilewati dengan header `ngrok-skip-browser-warning`); laptop harus menyala | [ngrok — free plan limits](https://ngrok.com/docs/pricing-limits/free-plan-limits.md) |
| Microsoft Edge Add-ons | pendaftaran developer gratis; logo 300×300; Kebijakan Privasi wajib bila mengumpulkan data pribadi; review beberapa hari | [learn.microsoft.com — publish](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/publish/publish-extension), [create dev account](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/create-dev-account) |
| Google AI Studio (Gemini) gratis | batas permintaan per menit/hari; data tingkat gratis dapat dipakai Google untuk meningkatkan produk (sudah disebut di Kebijakan Privasi) | <https://ai.google.dev/gemini-api/docs/rate-limits> |
| Midtrans Sandbox | hanya simulasi; tidak ada uang sungguhan | <https://docs.midtrans.com> |
