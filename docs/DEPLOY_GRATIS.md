# Deploy NaraVisi Gratis (tanpa kartu kredit)

Panduan ini untuk **pemilik proyek**, langkah demi langkah. Semua akun dibuat dan diisi **sendiri**. Tidak ada langkah
yang meminta kartu kredit (dicek 30 November 2026; syarat layanan gratis sering berubah, lihat bagian 16). Perintah
`git push` dijalankan sendiri.

Urutan utama: **TiDB → Render → Midtrans → extension → Edge Add-ons → GitHub Releases.**
Daftar centang ringkas ada di `docs/CHECKLIST_DEPLOY.md`.

## 0. Gambaran

```
Pengguna (Edge / Chrome + extension NaraVisi)
        │ HTTPS
        ▼
Render Free Web Service ─ satu kontainer Docker (render.yaml → deploy/huggingface/Dockerfile)
  ├─ backend Node.js   : PORT dari Render (https://NAMA.onrender.com)   ← satu-satunya yang terbuka
  └─ ai-service Python : 127.0.0.1:8000 (hanya di dalam kontainer) → Google Gemini (+ cadangan cloud opsional)
        │ TLS (DB_SSL=true), port 4000
        ▼
MySQL online gratis: TiDB Cloud Starter  ← akun, riwayat teks, kuota, transaksi (disk server TIDAK dipakai)

Cadangan demo di kelas: laptop (MySQL lokal + ai-service + backend) ─ ngrok domain tetap ─ internet
```

| Jalur | Server | Kapan dipakai |
|---|---|---|
| **Utama** | Render Free (Docker, `render.yaml`) | selalu |
| Opsi | Hugging Face Spaces (Docker) | hanya bila Anda **sudah** punya akun PRO. Space Docker gratis kini butuh PRO (bagian 12) |
| Cadangan demo | laptop + ngrok | saat demo, bila Render bermasalah (bagian 13) |

**Mengapa bukan Hugging Face lagi?** Sejak pertengahan 2026, akun **gratis** tidak bisa lagi membuat Space **Docker** di
hardware *CPU basic*. Yang muncul adalah galat 402 "…requires a PRO subscription" (laporan forum Hugging Face
Juli–September 2026 dan PR dokumentasi `huggingface_hub` #5037). Image Docker-nya tetap sama, jadi Space tetap bisa
dipakai bila suatu saat Anda punya PRO. Jalur gratisnya sekarang Render.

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
2. **Create Cluster** → pilih **Starter** (gratis) → region **Singapore (ap-southeast-1)**, sama dengan region Render
   di `render.yaml` → nama `naravisi` → **Create**. Biarkan *spending limit* 0 supaya tidak pernah ditagih.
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

**Alternatif Aiven:** halaman Aiven saling bertentangan. Salah satunya menyatakan paket MySQL gratis untuk layanan
**baru** sudah dihentikan. Bila konsol Aiven Anda masih menawarkan MySQL *Free*, unduh `ca.pem` dari halaman layanan,
lalu tambahkan variabel `DB_SSL_CA` di Render dengan isi berkas itu (boleh satu baris dengan `\n`, atau base64-nya).

## 3. Server: Render (Blueprint `render.yaml`)

Render menyatakan *Free Web Service* tidak meminta kartu kredit (dicek 30 November 2026). Bila Render tetap meminta
kartu, pakai cadangan ngrok saat demo (bagian 13).

### 3.1 Buat layanan

1. Push repo ke GitHub (publik) — dijalankan sendiri.
2. <https://dashboard.render.com> → daftar dengan GitHub → **New** → **Blueprint** → pilih repo `naravisi` →
   Render membaca `render.yaml` di akar repo:
   - 1 web service `naravisi`, **runtime Docker**, **plan Free**, region Singapore,
   - Dockerfile `deploy/huggingface/Dockerfile`, konteks build `.` (akar repo),
   - Health Check Path `/api/v1/health`,
   - `NODE_ENV=production`, `ENABLE_BLIP_FALLBACK=false`, `MIDTRANS_IS_PRODUCTION=false` (sudah diisi).
3. Render meminta nilai untuk setiap variabel `sync: false`. Isi dari bahan bagian 1 dan 2:

| Nama | Isi |
|---|---|
| `JWT_SECRET` | dari bagian 1 (≥ 32 karakter) |
| `MYSQL_HOST` | host TiDB |
| `MYSQL_PORT` | `4000` |
| `MYSQL_USER` | `xxxxxxxx.root` |
| `MYSQL_PASSWORD` | sandi TiDB |
| `MYSQL_DATABASE` | `naravisi` |
| `ADMIN_EMAIL` | email Admin |
| `ADMIN_PASSWORD` | sandi Admin ≥ 12 karakter |
| `GEMINI_API_KEY` | kunci AI Studio |
| `GEMINI_MODEL` | nama model |
| `MIDTRANS_SERVER_KEY` | Server Key **Sandbox** |
| `ALLOWED_ORIGINS` | `chrome-extension://<ID ZIP>` (ID dicetak saat build, bagian 6). ID Edge ditambahkan nanti, dipisah koma |

4. **Apply** → tunggu build (beberapa menit) → log menampilkan `[start] PUBLIC_URL diambil dari RENDER_EXTERNAL_URL`,
   `[start] ai-service berjalan…`, `Mode : production`, `Basis data : MySQL … (TLS)`, `✔ Skema MySQL dibuat otomatis`
   (pertama kali), dan `✔ Akun Admin … dibuat`.

Opsional, ditambahkan di **Environment** layanan (tidak ada di `render.yaml`):
`CAPTION_CHAIN` + `OPENROUTER_API_KEY`/`OPENROUTER_MODEL` (cadangan AI cloud bila kuota Gemini habis, mis.
`gemini,openrouter`), `DB_SSL_CA` (hanya Aiven), `PUBLIC_URL` (hanya bila memakai domain sendiri).

Yang **tidak perlu** diisi: `PORT` (diisi Render sendiri dan dibaca backend), `PUBLIC_URL` (otomatis
`https://NAMA.onrender.com` dari `RENDER_EXTERNAL_URL`), serta `APP_ENV`, `DB_DRIVER`, `DB_SSL`, `TRUST_PROXY`,
`CAPTION_PROVIDER`, `NODE_OPTIONS`, `MALLOC_ARENA_MAX` (sudah diatur di image).

### 3.2 Cek

1. Buka `https://NAMA.onrender.com/api/v1/health` → harus muncul `"status":"ok"` dan `"ai":{"ok":true,…}`.
2. Buka `https://NAMA.onrender.com/` → harus muncul "Server NaraVisi berjalan".
3. Render → layanan → **Metrics** → *Memory*: idle dan saat dipakai harus jauh di bawah 512 MB. Pengukuran lokal:
   idle 154 MB, puncak 167 MB (`docs/testing/LAMPIRAN/pemeriksaan-render/`).

### 3.3 Tentang `ENABLE_BLIP_FALLBACK=false`

Image tidak memuat torch/BLIP, karena BLIP butuh ±2 GB RAM dan tidak muat di 512 MB. Bila Gemini gagal (mis. kuota
gratis habis, 429), **tidak ada cadangan BLIP di server**. Server lalu menjawab dengan galat AI yang jelas, dan
extension membacakan "Deskripsi sederhana (tanpa AI)" dari pengenalan lokal di perangkat pengguna, **tanpa** memotong
kuota dan tanpa masuk riwayat. Untuk cadangan di server, isi `CAPTION_CHAIN` dengan penyedia cloud gratis.

### 3.4 Server tidur & bangun (Render Free)

Render Free **menidurkan** layanan setelah 15 menit tanpa permintaan. Permintaan berikutnya membangunkannya dalam ±1
menit. Selama itu Render bisa menjawab dengan halaman HTML "loading" (bukan JSON) atau 502/503. Extension menangani
ini sendiri:

- Untuk alamat `*.onrender.com` (dan `*.hf.space`), jawaban bukan JSON atau 502/503/504 dianggap tanda "server sedang
  dinyalakan". Extension membacakan **"Server sedang dinyalakan, tunggu sebentar"** satu kali, memeriksa
  `/api/v1/health` dengan jeda bertahap (2, 3, 5, 8, lalu 10 detik), lalu mengulang permintaan. Batasnya ±90 detik.
  Setelah itu muncul pesan "belum menyala setelah 90 detik… periksa alamat API di Pengaturan".
- Sebelum mengirim gambar (`POST /descriptions`), bila kontak terakhir dengan server lebih dari 10 menit lalu,
  extension memanggil `/api/v1/health` dulu. Dengan begitu server sudah bangun sebelum gambar dikirim, dan permintaan
  berat tidak berakhir dengan "terlalu lama menjawab".
- Alamat lain (domain sendiri, Wi-Fi kampus dengan halaman login) yang menjawab HTML tetap mendapat pesan
  "…menjawab, tetapi bukan server NaraVisi" (B-03).

## 4. Opsi: jaga server tetap bangun selama masa uji pengguna

Tanpa ini, penguji pertama setelah 15 menit sepi harus menunggu ±1 menit. Selama **masa uji pengguna saja**, Anda bisa
memasang layanan ping gratis yang memanggil `https://NAMA.onrender.com/api/v1/health` **setiap 10 menit**. Jeda ini di
bawah batas 15 menit, jadi server tidak sempat tidur.

Contoh layanan (keduanya punya paket gratis; periksa syaratnya saat mendaftar karena bisa berubah):

- **cron-job.org** → *Create cronjob* → URL `https://NAMA.onrender.com/api/v1/health` → *Every 10 minutes*. Bisa juga
  dibatasi jam tertentu, mis. 07.00–22.00 WITA, lewat jadwal kustom.
- **UptimeRobot** → *New monitor* → HTTP(s) → URL yang sama → interval 10 menit (sekaligus memberi tahu bila server mati).

`/api/v1/health` itu ringan. Ia **tidak** memanggil Gemini dan **tidak** menyentuh TiDB, jadi tidak memakai kuota AI
maupun Request Unit database.

**Konsekuensinya terhadap jatah 750 jam/bulan.** Render Free memberi 750 jam instans per bulan per *workspace*, dan
jam dihitung selama layanan **bangun**.

| Pola ping | Jam bangun per bulan (30 hari) | Sisa dari 750 jam |
|---|---:|---:|
| Tanpa ping (bangun hanya saat dipakai) | jam pemakaian + 15 menit sesudahnya | besar |
| 24 jam/hari | 720 jam (31 hari: 744 jam) | 6–30 jam. **Hanya cukup untuk SATU layanan gratis** di workspace ini |
| 07.00–22.00 saja (15 jam/hari) | ±450 jam (+15 menit sebelum tidur tiap malam) | ±290 jam |

- Bila jam habis, **semua** layanan gratis di workspace itu dihentikan sampai awal bulan berikutnya. Jadi jangan
  menjalankan layanan gratis lain di workspace yang sama selama ping 24 jam aktif.
- Matikan ping setelah masa uji selesai. Extension tetap menangani server yang tidur.
- Ping tidak mengubah batas lain: RAM 512 MB, CPU kecil, dan disk tidak permanen.

## 5. URL notifikasi Midtrans Sandbox

<https://dashboard.sandbox.midtrans.com> → **Settings** → **Payment** (*Configuration*) → **Payment Notification URL**:
`https://NAMA.onrender.com/api/v1/payments/notification` → **Update**. Finish/Unfinish/Error redirect boleh diisi
`https://NAMA.onrender.com/pay/finish`. Tetap **Sandbox**: jangan mengisi kunci Production
(`render.yaml` mengunci `MIDTRANS_IS_PRODUCTION=false`).

Catatan: bila server sedang tidur saat Midtrans mengirim notifikasi, Midtrans akan mengulangnya. Tombol "Cek status
pembayaran" di halaman Premium juga memeriksa langsung ke Midtrans.

## 6. Build & pasang extension

```powershell
npm install
# ZIP untuk GitHub Releases (ID tetap dari kunci Anda) — ID dicetak → isi ALLOWED_ORIGINS di Render
npm run build:extension -- --api https://NAMA.onrender.com --key "E:\kunci-naravisi\naravisi-extension.pem"
# Paket Microsoft Edge Add-ons (tanpa kunci)
npm run build:extension -- --api https://NAMA.onrender.com --toko
```

`--api` boleh tanpa `/api/v1`, karena dilengkapi otomatis. Hasilnya ada di `dist\`. Setelah `ALLOWED_ORIGINS` diisi,
Render melakukan deploy ulang otomatis. Pasang ZIP sendiri dulu (`docs/PASANG_EXTENSION.md` Bagian A2), daftar akun,
lalu coba Alt+Shift+K.

## 7. Microsoft Edge Add-ons

Ikuti `docs/EDGE_ADDONS.md`. Isinya: pendaftaran Partner Center gratis, teks listing siap salin, alasan tiap
permission, catatan reviewer + akun penguji (`npm run db:penguji`), dan daftar screenshot. Setelah disetujui,
tambahkan **ID Edge** ke `ALLOWED_ORIGINS` di Render.

## 8. GitHub Releases

```powershell
gh release create v1.2.0 "dist/naravisi-extension-1.2.0.zip" --title "NaraVisi 1.2.0" --notes-file "dist/RILIS-1.2.0.md"
```

Bisa juga lewat web: repo → **Releases** → **Draft a new release** → tag `v1.2.0` → seret ZIP → **Publish**. Jangan
unggah `.pem` atau ZIP `-edge`.

## 9. GitHub Pages

Ikuti `docs/GITHUB_PAGES.md` (Settings → Pages → Source **GitHub Actions**). Halaman Kebijakan Privasi
`https://f78rif.github.io/naravisi/privasi.html` dipakai di listing Edge Add-ons.

## 10. Uji dari HP dengan data seluler

Matikan Wi-Fi HP, lalu buka `https://NAMA.onrender.com/api/v1/health` dan `https://NAMA.onrender.com/`. Keduanya
harus terbuka; bila server sedang tidur, tunggu ±1 menit. Ini membuktikan server bisa dijangkau dari luar jaringan
rumah/kampus. Simpan screenshot-nya (DP-11).

## 11. Rekrut penguji & kumpulkan bukti

1. (Opsional) nyalakan ping (bagian 4) selama masa uji.
2. Ambil screenshot Dashboard Admin → **Ringkasan pemakaian** (sebelum).
3. Bagikan tautan Edge Add-ons / ZIP + `docs/PASANG_EXTENSION.md` ke ≥ 5 teman.
4. Jalankan `docs/testing/UJI_PENGGUNA.md` (skenario, Google Form dari kuesioner, tabel rekap).
5. Ambil screenshot Ringkasan pemakaian (sesudah), lalu ekspor jawaban Form. Matikan ping.
6. Isi kolom **[BELUM DIUJI]** di `docs/testing/BLACKBOX_NaraVisi.md` bagian 6 (DP-01..DP-15), lalu buat ulang .docx:
   `python -I scripts/md_ke_docx.py docs/testing/BLACKBOX_NaraVisi.md docs/testing/BLACKBOX_NaraVisi.docx --landscape`.

## 12. Opsi: Hugging Face Spaces (hanya dengan akun PRO)

Image yang sama juga berjalan di Space Docker (port 7860, `PUBLIC_URL` otomatis dari `SPACE_HOST`). Akun gratis
mendapat galat 402 "requires a PRO subscription", jadi **jangan berlangganan** hanya untuk proyek ini.

Bila Anda sudah punya PRO:

1. <https://huggingface.co/new-space> → SDK **Docker** → template **Blank** → **Public**.
2. Settings → **Variables and secrets**: isi nama yang sama dengan tabel bagian 3.1 (rahasia sebagai *Secret*).
3. Unggah kode lewat remote Space terpisah. Token Hugging Face berizin **write** dipakai sebagai sandi:

```powershell
npm run hf:siapkan                      # menyusun dist\hf-space\ (Dockerfile, README Space, backend, ai-service)
cd dist\hf-space
git init -b main                        # sekali saja
git remote add space https://huggingface.co/spaces/NAMA-AKUN/naravisi     # sekali saja
git add -A
git commit -m "Server NaraVisi 1.2.0"
git pull space main --allow-unrelated-histories --no-edit   # pertama kali: gabung README awal buatan Space
git push space main
```

4. Alamatnya `https://NAMA-AKUN-naravisi.hf.space`. Extension memperlakukan `*.hf.space` sama seperti Render.

## 13. Cadangan demo: ngrok dari laptop

1. `winget install --id ngrok.ngrok` → daftar di <https://dashboard.ngrok.com> (gratis) → salin **Authtoken** →
   `ngrok config add-authtoken <TOKEN>`. Token disimpan di konfigurasi ngrok, bukan di repo.
2. Dashboard ngrok → **Domains** → klaim **satu domain statis gratis** (mis. `nama-anda.ngrok-free.app`).
3. Siapkan `backend\.env` (MySQL lokal Laragon, `APP_ENV=production`, kunci lengkap, `ALLOWED_ORIGINS`) dan
   `ai-service\.env` seperti README bagian "Menjalankan di laptop".
4. Jalankan `powershell -ExecutionPolicy Bypass -File scripts\start-online-ngrok.ps1 -Domain nama-anda.ngrok-free.app`.
   Skrip menyalakan MySQL → AI → backend → ngrok, lalu memeriksa `/api/v1/health`.
5. Di Pengaturan extension → Koneksi server, tempel `https://nama-anda.ngrok-free.app` → Simpan alamat. Extension
   mengirim header `ngrok-skip-browser-warning`, jadi halaman peringatan ngrok tidak mengganggu.
6. Setelah demo selesai: `powershell -ExecutionPolicy Bypass -File scripts\stop-online-ngrok.ps1`.

## 14. Kalau error

| Gejala | Penyebab paling mungkin | Yang dilakukan |
|---|---|---|
| Render meminta kartu kredit | kebijakan akun/region berubah | pakai cadangan ngrok untuk demo (bagian 13) |
| Log: `NaraVisi tidak dapat dijalankan (APP_ENV=production)` + daftar | variabel belum lengkap | isi variabel yang disebut di daftar itu di **Environment**, Render deploy ulang otomatis |
| Log: `ER_ACCESS_DENIED_ERROR` | user/sandi TiDB salah (user harus berawalan, mis. `xxxx.root`) | Generate Password ulang di TiDB, perbarui `MYSQL_PASSWORD` |
| Log: `self-signed certificate` / `unable to get local issuer` | penyedia memakai CA sendiri (Aiven) | isi `DB_SSL_CA` dengan isi `ca.pem` |
| Log: `Connections using insecure transport are prohibited` | TLS mati | pastikan `DB_SSL` tidak diisi `false` |
| Log: `ETIMEDOUT` ke host DB | host/port salah, atau kuota TiDB bulan ini habis | cek Connect di TiDB; lihat *Usage* |
| Deploy gagal: *health check* `/api/v1/health` tidak lulus | backend gagal start (lihat baris galat di log) | perbaiki variabel, lalu **Manual Deploy** |
| Log: `Ran out of memory (used over 512MB)` | BLIP diaktifkan, atau beban tidak wajar | pastikan `ENABLE_BLIP_FALLBACK=false`; lihat Metrics |
| `/health` → `"ai":{"ok":false}` | kunci/model Gemini salah atau ai-service mati | Logs: cari `ai-service berhenti` / galat Gemini; perbaiki variabel |
| Kontainer berhenti berulang, log `backend berhenti (kode 1)` | backend gagal start (konfigurasi/DB), pengawas mematikan semua | baca baris galat tepat di atasnya |
| Extension: "Server sedang dinyalakan…" lalu "belum menyala setelah 90 detik" | build ulang / start lama / layanan di-suspend (jam habis) | tunggu 1–2 menit lalu tekan Enter lagi; cek Events & Logs di Render |
| Extension: "…menjawab, tetapi bukan server NaraVisi" | alamat API salah (bukan `onrender.com`), atau halaman login Wi-Fi | periksa alamat di Pengaturan |
| Extension: "Tidak dapat terhubung…" | internet putus / alamat salah | buka `/api/v1/health` di browser yang sama |
| Pembayaran: status tetap Gratis | Notification URL belum diisi | bagian 5; tombol "Cek status pembayaran" tetap memeriksa langsung ke Midtrans |
| Dashboard Admin: "Email atau kata sandi salah" | Admin dibuat dengan sandi lama (akun yang sudah ada tidak ditimpa) | pakai sandi saat pertama dibuat, atau ubah lewat Admin lain |
| Layanan "suspended" menjelang akhir bulan | jatah 750 jam habis (ping 24 jam + layanan lain) | matikan ping / layanan lain; tunggu awal bulan, atau pakai ngrok |

## 15. Ringkasan rahasia & keamanan

- Rahasia hanya ada di Environment Render (`sync: false`, tidak pernah ditulis di `render.yaml`) dan di pengelola
  sandi. Tidak ada `.env` di image.
- ai-service hanya mendengarkan 127.0.0.1 di dalam kontainer; yang terbuka hanya backend.
- Kontainer berjalan sebagai pengguna non-root uid 1000.
- Koneksi ke TiDB terenkripsi TLS ≥ 1.2 dengan pemeriksaan sertifikat.
- Pembayaran tetap **Midtrans Sandbox**.

## 16. Batasan layanan gratis (dicek 30 November 2026 — periksa lagi sebelum dipakai)

| Layanan | Batasan yang perlu diketahui | Sumber |
|---|---|---|
| Render Free | tidur setelah 15 menit tanpa trafik; ±1 menit untuk bangun; 750 jam instans/bulan per workspace; 512 MB RAM; disk hilang saat restart/deploy | [render.com/docs/free](https://render.com/docs/free) |
| TiDB Cloud Starter | hingga 5 cluster gratis/organisasi; tiap cluster 5 GiB row storage + 50 juta Request Unit/bulan; lewat kuota → dibatasi sampai bulan berikutnya (kecuali diberi spending limit); wajib TLS, port 4000 | [docs.pingcap.com — limitations](https://docs.pingcap.com/tidbcloud/serverless-limitations/), [FAQ](https://docs.pingcap.com/tidbcloud/serverless-faqs/) |
| Hugging Face Spaces | **laporan komunitas: Docker di CPU basic gratis kini butuh PRO untuk Space baru**; Space tidur bila lama tak dipakai; disk tidak permanen | [forum HF](https://discuss.huggingface.co/t/docker-sdk-now-marked-as-paid-when-creating-a-new-space/177580), [PR huggingface_hub #5037](https://gh.ali360.cloudns.ch/huggingface/huggingface_hub/pull/5037) |
| Aiven Free MySQL | halaman Aiven menyatakan MySQL gratis untuk layanan baru sudah dihentikan; penyimpanan paket gratis diturunkan ke 1 GB (Mei 2025) | [aiven.io/free-mysql-database-retired](https://aiven.io/free-mysql-database-retired) |
| ngrok Free | 1 domain statis gratis; halaman peringatan untuk browser (dilewati dengan header `ngrok-skip-browser-warning`); laptop harus menyala | [ngrok — free plan limits](https://ngrok.com/docs/pricing-limits/free-plan-limits.md) |
| Microsoft Edge Add-ons | pendaftaran developer gratis; logo 300×300; Kebijakan Privasi wajib bila mengumpulkan data pribadi; review beberapa hari | [learn.microsoft.com — publish](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/publish/publish-extension), [create dev account](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/create-dev-account) |
| Google AI Studio (Gemini) gratis | batas permintaan per menit/hari; data tingkat gratis dapat dipakai Google untuk meningkatkan produk (sudah disebut di Kebijakan Privasi) | <https://ai.google.dev/gemini-api/docs/rate-limits> |
| Midtrans Sandbox | hanya simulasi; tidak ada uang sungguhan | <https://docs.midtrans.com> |
| Layanan ping (cron-job.org, UptimeRobot) | paket gratis dengan interval minimum dan jumlah monitor terbatas; syarat tidak dicek ulang hari ini | situs masing-masing |
