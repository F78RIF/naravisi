# Dokumen Pengujian Black Box — NaraVisi

## 1. Identitas dokumen

| Butir | Keterangan |
|---|---|
| Nama aplikasi | NaraVisi — extension Chrome pendeskripsi gambar untuk pengguna tunanetra (extension + backend REST + layanan AI) |
| Versi | 1.2.1 (`extension/manifest.json`); tahan kuota AI habis pada commit `9a49f50`, uji asap server pada commit `e2f5f78`; pengujian awal pada 1.1.0 (commit `8904872`), pembaruan pasca perbaikan bug & deploy pada commit `3b96eb6`, pembaruan Render pada commit `f962bcb`, Back4app Containers (jalur utama) pada commit `a573fe2`; **1.2.2** (3 Des 2026: simpan otomatis jenis suara, commit `17dead4`; peringatan kunci ganda `.env`, commit `189c6a4`; `db:penguji --reset-sandi`, commit `b6a54cb`; **5 Des 2026**: nol kode jarak jauh, commit `6290c28`; Vercel + TiDB, commit `e6698eb`; persetujuan data & kepatuhan Chrome Web Store, commit `25f655c`) |
| Tanggal pengujian | 29 November 2026; diperbarui 30 November 2026 (bagian 5–6, termasuk 5.5 Render dan 5.6 Back4app) dan 1 Desember 2026 (bagian 5.7–5.8: tahan kuota habis, uji asap, proxy; bagian 6: hasil uji online Back4app & ngrok serta uji manual Chrome/Edge/Midtrans Sandbox/GitHub Pages) dan **3 Desember 2026** (bagian 6.1: pembayaran Sandbox end-to-end, riwayat, Chrome Web Store, akun penguji; temuan TB-05..TB-07) dan **5 Desember 2026** (bagian 5.9: penolakan Chrome Web Store TB-08, kode jarak jauh, persetujuan data, batas body 4 MB, state serverless Vercel; DP-24..DP-29) |
| Penguji | Ahmad Rafif Rafi |
| Mata kuliah | Implementasi dan Pengujian Perangkat Lunak (IPPL) — tahap 100% |
| Jenis pengujian | Black Box (fungsional), berdasarkan SRS NaraVisi v1.1 (RF-01..RF-30) dan fitur tambahan PF-01..PF-13 |

### 1.1 Lingkungan uji

| Komponen | Versi / keterangan |
|---|---|
| Sistem operasi | Windows 11 Home Single Language 10.0.26200, Intel i5-11400H, RAM 8 GB |
| Peramban (uji otomatis) | Chromium 156.0.8078.4 lewat Playwright 1.64.1 (extension asli dimuat, `e2e/run.mjs`) |
| Peramban (uji manual) | Google Chrome & Microsoft Edge versi stabil di laptop pemilik proyek (1 & 3 Des 2026; nomor versi belum dicatat) |
| Server uji online | (a) Back4app Containers Free, alamat sementara ±60 menit (1 Des 2026 09.35 WITA); (b) laptop pemilik proyek + tunnel ngrok `https://lapped-observant-quirk.ngrok-free.dev`, MySQL lokal (1 Des 2026 mulai 10.33 WITA; 3 Des 2026 dinyalakan dengan `scripts\start-online-ngrok.ps1`: MySQL Laragon, ai-service, backend `APP_ENV=production` + `TRUST_PROXY=1`, ngrok) |
| Node.js | v26.13.0 (backend mensyaratkan ≥ 22.9) |
| Python | 3.12.10 (venv `ai-service/.venv`, pytest 9.1.1) |
| Basis data | Uji otomatis: SQLite di memori dengan skema yang sama seperti MySQL. Uji manual: MySQL 8.x (Laragon) |
| Model AI | Uji otomatis: model AI dipalsukan (teks tetap). Uji manual: Google Gemini (`gemini-3.5-flash`) dengan cadangan BLIP base + MarianMT |
| Pembayaran | **Midtrans SANDBOX** (bukan produksi; tidak ada uang sungguhan). Uji otomatis memakai klien Midtrans asli dengan HTTP palsu; uji manual memakai akun Sandbox + simulator QRIS |
| Pembaca layar (uji manual) | NVDA versi terbaru |

## 2. Teknik pengujian

**Equivalence Partitioning (EP).** Masukan dibagi menjadi kelas-kelas yang diperlakukan sama oleh sistem, lalu satu
wakil dari tiap kelas diuji. Contoh: email dibagi menjadi kelas *valid* (`rina@contoh.id`), *tanpa @*, *tanpa domain*,
*sudah terdaftar*; gambar dibagi menjadi *format didukung* (JPEG/PNG/GIF/WebP/BMP), *bukan gambar* (SVG/teks),
*base64 rusak*, *kosong*.

**Boundary Value Analysis (BVA).** Kesalahan paling sering terjadi di tepi batas, jadi nilai tepat di batas dan satu
langkah di luar batas diuji. Batas yang diuji di dokumen ini:

| Batas | Nilai di dalam | Nilai di luar |
|---|---|---|
| Panjang kata sandi | 8 dan 72 karakter | 7 dan 73 karakter |
| Login gagal | percobaan ke-10 (masih 401) | percobaan ke-11 (429, dikunci 15 menit) |
| Kuota harian Gratis | permintaan ke-10 | permintaan ke-11 |
| Reset kuota 00.00 WITA | 23.59.59 WITA (masih hari lama) | 00.00.00 WITA (hari baru) |
| Riwayat Gratis 7 hari | umur 7 hari − 1 menit | umur 7 hari + 1 menit (hari ke-8) |
| Ukuran gambar 5 MB | tepat 5.242.880 byte | 5.242.881 byte |
| Masa token 7 hari | 1 detik sebelum habis | tepat saat habis |
| Kecepatan suara | 0,5 dan 2,0 | 0,49 dan 2,01 |
| Catatan laporan | 500 karakter | 501 karakter |

**Sumber Hasil Aktual.** Setiap Hasil Aktual di bawah berasal dari tes otomatis yang **benar-benar dijalankan pada
29 November 2026**. Log mentahnya ada di `docs/testing/LAMPIRAN/`. Nama tes ditulis sebagai bukti dengan kode:

| Kode | Suite | Cara menjalankan | Hasil 29 Nov 2026 → 30 Nov 2026 → 1 Des 2026 |
|---|---|---|---|
| **B:berkas** | `backend/test/<berkas>.test.js` | `cd backend && npm test` | 192/192 → 226/226 (+11 tes awal 30 Nov, +23 tes bug/deploy/Admin) → 245/245 → 262/262 → **274/274** lulus (1 Des: +17 tes cache, AI penuh, HSTS, white box F11; +13 tes proxy & F13, −1 tes HSTS lama) |
| **BVA** | `backend/test/batasNilai.test.js` (tes nilai batas, dibuat untuk dokumen ini; bagian dari 192 di atas) | idem | 10/10 lulus |
| **E** | `e2e/run.mjs` (extension asli di Chromium + backend + dashboard Admin) | `cd e2e && npm test` | 131/131 → 135/135 → 137/137 → **138/138** lulus (1 Des: +1 skenario AI penuh) |
| **U** | `e2e/unit/*.test.mjs` (logika extension) | `cd e2e && npm run test:unit` | 52/52 → 68/68 → **100/100** lulus |
| **P** | `ai-service/tests/*.py` | `cd ai-service && .venv\Scripts\python -m pytest` | 121/121 → 124/124 → 148/148 → **170/170** lulus (+22 subtes; 1 Des: +14 tes kuota, +10 jalur F6 revisi, +15 tes beberapa model, +7 jalur F12) |

Kasus yang hanya dapat dibuktikan dengan perangkat sungguhan (suara nyata, NVDA, Chrome biasa, Midtrans Sandbox,
model AI asli) ditandai **[UJI MANUAL]**; kolom Hasil Aktual-nya **sengaja dikosongkan** dan langkahnya ada di
`docs/testing/PANDUAN_UJI_MANUAL.md`.

## 3. Kasus uji kebutuhan fungsional (RF-01..RF-30)

### 3.1 Akun (RF-01..RF-05)

| ID Uji | RF/UC | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-01-01 | RF-01 / UC-AKUN-01 | Registrasi valid (EP valid) | nama "Rina", email `Rina@Contoh.ID`, sandi `sandiku123` | POST `/auth/register` | 201, akun Gratis, token terbit, email disimpan huruf kecil | Sesuai. B:auth "UC-AKUN-01: registrasi membuat akun Gratis dan mengembalikan token"; E "registrasi dari popup → langsung masuk sebagai Gratis, kuota 10" | Lulus |
| BB-01-02 | RF-01 | Sandi 7 vs 8 karakter (BVA) | `1234567`, `12345678` | daftar dua akun | 7 karakter → 400 `kata_sandi`; 8 karakter → 201 | 400 lalu 201. BVA "BVA-01: kata sandi 7 karakter ditolak, 8 karakter diterima" | Lulus |
| BB-01-03 | RF-01 | Sandi 72 vs 73 karakter (BVA) | `a`×72, `a`×73 | daftar dua akun | 72 → 201; 73 → 400 `kata_sandi` | 201 lalu 400. BVA "BVA-02" | Lulus |
| BB-01-04 | RF-01 | Email tidak valid (EP tidak valid) | `rina@`, `rina.contoh.id`, `rina@contoh`, `ri na@contoh.id`, `bukan-email` | daftar | 400, field `email` | Semua 400 `email`. BVA "BVA-03"; B:auth "UC-AKUN-01 gagal: data tidak valid → 400 dengan nama field" | Lulus |
| BB-01-05 | RF-01 | Email duplikat (beda huruf besar/kecil) | `Ganda@Uji.id` lalu `ganda@uji.ID` | daftar dua kali | kedua → 409 `EMAIL_TAKEN` | 409 `EMAIL_TAKEN`. BVA "BVA-03"; B:auth "UC-AKUN-01 alt: email sudah terdaftar → 409" | Lulus |
| BB-01-06 | RF-01 | Nama terlalu pendek | nama `A` | daftar | 400 field `nama` | 400 `nama`. B:auth "UC-AKUN-01 gagal: data tidak valid…" | Lulus |
| BB-01-07 | RF-01 | Form kosong di popup | semua kolom kosong | klik Daftar | pesan galat per kolom, `aria-invalid`, fokus ke Nama | Sesuai. E "Daftar dengan kolom kosong → error per kolom, aria-invalid, fokus ke Nama" | Lulus |
| BB-02-01 | RF-02 / UC-AKUN-02 | Lihat profil | token pengguna sah | GET `/me` | 200, nama, email, jenis pengguna, kuota | Sesuai. B:auth "UC-AKUN-02: melihat profil"; E "UC-AKUN-02: profil menampilkan status Premium" | Lulus |
| BB-02-02 | RF-02 | Tanpa token / token palsu / kedaluwarsa | header kosong, token acak, token lewat 7 hari | GET `/me` | 401 | 401 ketiganya. B:auth "RNF-09: endpoint terlindungi menolak tanpa token / token palsu / kedaluwarsa" | Lulus |
| BB-02-03 | RF-02 | Masa token 7 hari (BVA) | token dibuat 20 Okt 03.00 UTC | GET `/me` pada 27 Okt 02.59.59 dan 03.00.00 | 200 lalu 401 `SESSION_EXPIRED` | 200 lalu 401 `SESSION_EXPIRED`. BVA "BVA-06" | Lulus |
| BB-03-01 | RF-03 / UC-AKUN-03 | Ubah nama valid | nama baru | PATCH `/me` / halaman Profil | nama berubah | Sesuai. B:auth "UC-AKUN-03: ubah nama; ubah sandi wajib sandi lama"; E "UC-AKUN-03: ubah nama" | Lulus |
| BB-03-02 | RF-03 | Sandi baru terlalu pendek | sandi baru `pendek` | simpan di Profil | ditolak, pesan dibacakan | Ditolak. E "UC-AKUN-03 alt: sandi baru terlalu pendek ditolak" | Lulus |
| BB-03-03 | RF-03 | Ubah sandi tanpa / dengan sandi lama salah | sandi lama kosong / salah | PATCH `/me` | ditolak | Ditolak. B:auth "UC-AKUN-03: ubah nama; ubah sandi wajib sandi lama" | Lulus |
| BB-03-04 | RF-03 | Ubah email: tanpa sandi, email dipakai orang lain, format salah | 3 variasi | PATCH `/me` | 400 / 409 / 400 | Sesuai. B:auth "RF-03: ubah email wajib sandi saat ini; email dipakai orang lain → 409; format salah → 400"; E "RF-03: ubah email wajib kata sandi saat ini" | Lulus |
| BB-03-05 | RF-03 | Data bukan teks / tanpa perubahan | `nama: 123`, body `{}` | PATCH `/me` | 400 pesan Indonesia | Sesuai. B:auth "RF-03: nama/sandi bukan teks → 400 berbahasa Indonesia; tanpa perubahan → 400" | Lulus |
| BB-04-01 | RF-04 / UC-AKUN-04 | Hapus akun valid | ketik `HAPUS` + sandi benar | DELETE `/me` | akun, riwayat, laporan, pengaturan, kuota terhapus; token dicabut; akun lain utuh | Sesuai. B:auth "UC-AKUN-04: hapus akun wajib ketik "HAPUS" + sandi…", "RF-04: laporan, pengaturan, dan kuota ikut terhapus…"; E "RF-04: hapus akun permanen…" | Lulus |
| BB-04-02 | RF-04 | Konfirmasi salah | sandi `keliru123`; konfirmasi bukan teks | DELETE `/me` | ditolak, akun tetap ada | Ditolak. B:auth "UC-AKUN-04…", "RF-04: … konfirmasi bukan teks → 400" | Lulus |
| BB-05-01 | RF-05 / UC-AKUN-05 | Login benar | email + sandi benar | POST `/auth/login` | 200 + token | Sesuai. B:auth "UC-AKUN-05: login benar → token; salah → 401 pesan generik"; E "login benar" | Lulus |
| BB-05-02 | RF-05 | Sandi salah / email tak terdaftar | `salah12345`; `tidakada@contoh.id` | login | 401 dengan pesan generik yang sama (tidak membocorkan email terdaftar) | Sesuai. B:auth "UC-AKUN-05…"; E "login dengan sandi salah → pesan jelas" | Lulus |
| BB-05-03 | RF-05 / RNF-09 | Login gagal ke-10 vs ke-11 (BVA) | 10× sandi salah, lalu sandi **benar** | login 11 kali | ke-1..10 → 401; ke-11 → 429 `TOO_MANY_ATTEMPTS` "15 menit"; setelah 16 menit → 200 | Sesuai. B:security "E-01: 10 login gagal berturut-turut → dikunci 15 menit, lalu bisa lagi" | Lulus |
| BB-05-04 | RF-05 | 9 gagal lalu benar → hitungan diatur ulang | 9× salah + 1× benar, diulang | login | selalu 200 pada percobaan benar | Sesuai. B:security "E-01: login berhasil mengatur ulang hitungan gagal" | Lulus |
| BB-05-05 | RF-05 | Akun dinonaktifkan Admin | akun `nonaktif` | login | ditolak; token lama juga ditolak | Sesuai. B:premiumAdmin "UC-ADM-03: nonaktifkan akun → login & token lama ditolak" | Lulus |
| BB-05-06 | RF-05 | Penguncian per IP di belakang proxy | `TRUST_PROXY=1`, IP penyerang berbeda | 10× salah dari IP lain | akun korban tetap bisa login dari IP-nya | Sesuai. B:production "TRUST_PROXY=1: penyerang dari IP lain tidak bisa mengunci akun korban" | Lulus |

### 3.2 Gambar & deskripsi (RF-06..RF-12)

| ID Uji | RF/UC | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-06-01 | RF-06 / UC-GBR-01 | Halaman berisi gambar konten + ikon, tersembunyi, duplikat | halaman uji 5 gambar konten | Alt+Shift+K | 5 gambar ditemukan; ikon/tersembunyi/duplikat diabaikan | Sesuai. E "UC-GBR-01/02: 5 gambar ditemukan & ditandai (ikon, tersembunyi, duplikat diabaikan)" | Lulus |
| BB-06-02 | RF-06 | SVG inline dan gambar latar CSS | 2 SVG inline, latar foto, latar SVG, ikon sprite | pindai | 4 gambar; sprite & gradien diabaikan | Sesuai. E "4 gambar ditemukan dalam urutan DOM: 2 SVG inline, latar foto, latar SVG…" | Lulus |
| BB-06-03 | RF-06 | Filter gambar dekoratif | ikon 50×50, `alt=""`, logo situs | pindai | dibuang dari daftar | Sesuai. E "filter: ikon 50×50, alt="", logo situs dibuang…" | Lulus |
| BB-06-04 | RF-06 | Halaman tanpa gambar (EP kosong) | halaman teks saja | Alt+Shift+K | "Tidak ada gambar" dibacakan | Sesuai. E "halaman tanpa gambar → "Tidak ada gambar"" | Lulus |
| BB-06-05 | RF-06 | Halaman terlarang | `chrome://` | Alt+Shift+K | pesan, tidak crash | Sesuai. E "halaman chrome:// → pesan, tidak crash" | Lulus |
| BB-07-01 | RF-07 / UC-GBR-02 | Daftar gambar berlabel | 5 gambar | buka panel | label "Gambar n dari N · keterangan", gambar ditandai | Sesuai. E "filter: … label "Gambar n dari N · keterangan""; E "UC-GBR-01/02…" | Lulus |
| BB-07-02 | RF-07 | Urutan baca | halaman biasa; halaman grid dengan `order` CSS | pindai | urutan DOM; bila CSS menyusun ulang → atas→bawah, kiri→kanan | Sesuai. E "urutan baca = urutan DOM (bukan ukuran, bukan posisi absolut)"; E "layout grid dengan order CSS → urutan visual (atas→bawah, kiri→kanan)" | Lulus |
| BB-07-03 | RF-07 | Aksesibilitas panel | axe-core WCAG 2.x A/AA | audit | 0 pelanggaran | 0 pelanggaran. E "panel lolos audit aksesibilitas" | Lulus |
| BB-08-01 | RF-08 / UC-GBR-03 | Memilih dengan keyboard | panah, Enter, Esc | Alt+Shift+K → panah → Enter → Esc | gambar terpilih dideskripsikan; Esc menutup & fokus kembali | Sesuai. E "ALUR MANUAL: Alt+Shift+K → panel → panah → Enter → dibacakan → Esc"; E "Esc menutup panel & mengembalikan fokus" | Lulus |
| BB-08-02 | RF-08 | Memilih dengan NVDA aktif | situs berita, NVDA | M-03 langkah 1–5 | NVDA mengumumkan dialog, jumlah gambar, dan gambar terpilih | | [UJI MANUAL] |
| BB-09-01 | RF-09 / UC-GBR-04 | Kirim gambar valid | PNG 1×1 | POST `/descriptions` | 201, deskripsi, kuota berkurang 1 | Sesuai. B:describeQuotaHistory "deskripsi tersimpan ke riwayat dan kuota berkurang" | Lulus |
| BB-09-02 | RF-09 | Belum login | tanpa token | Enter di panel / POST | 401; panel meminta login | Sesuai. B:describeQuotaHistory "wajib login"; E "belum masuk → panel meminta login & menawarkan tombol Masuk" | Lulus |
| BB-09-03 | RF-09 | Kuota ke-10 vs ke-11 (BVA) | akun Gratis | 11 permintaan | ke-10 → 201; ke-11 → 429 `QUOTA_EXCEEDED`, AI tidak dipanggil | Sesuai. B:describeQuotaHistory "UC-GBR-04 alt: kuota Gratis 10/hari, permintaan ke-11 ditolak tanpa memanggil AI"; E "setelah 10 deskripsi, panel menolak & menawarkan Premium" | Lulus |
| BB-09-04 | RF-09 | Reset kuota 00.00 WITA (BVA) | 10 permintaan pukul 23.00 WITA | coba lagi 23.59.59 dan 00.00.00 WITA | 23.59.59 → 429; 00.00.00 → 201, tanggal kuota hari baru, sisa 9 | Sesuai. BVA "BVA-04"; B:describeQuotaHistory "kuota direset pukul 00.00 WITA (bukan UTC)" | Lulus |
| BB-09-05 | RF-09 | Permintaan serentak | 15 permintaan bersamaan | Promise.all | tepat 10 berhasil, 5 ditolak | 10 / 5. B:describeQuotaHistory "permintaan serentak tidak bisa melewati batas kuota" | Lulus |
| BB-09-06 | RF-09 | Gambar 5 MB vs 5 MB + 1 byte (BVA) | PNG 5.242.880 dan 5.242.881 byte | POST `/descriptions` | 201; lalu 413 `IMAGE_TOO_LARGE`, kuota tidak terpakai | Sesuai (terpakai tetap 1). BVA "BVA-07", "BVA-09" | Lulus |
| BB-09-07 | RF-09 | Format SVG mentah ditolak server | `<svg …>` base64 | POST `/descriptions` | 415 `IMAGE_UNSUPPORTED`, kuota tidak terpakai | Sesuai. BVA "BVA-08"; B:image "menolak format bukan gambar (mis. teks/SVG)" | Lulus |
| BB-09-08 | RF-09 | SVG/AVIF di halaman diubah ke JPEG oleh extension | `<img src=*.svg>`, AVIF, SVG inline | Enter | dikirim sebagai JPEG, dideskripsikan | Sesuai. E "SVG (<img>) diubah ke JPEG oleh extension lalu dideskripsikan"; E "AVIF dikonversi ke JPEG oleh extension"; E "SVG inline dikirim sebagai JPEG…" | Lulus |
| BB-09-09 | RF-09 | Gambar kosong / base64 rusak / bukan gambar | `""`, `@@@`, teks | POST | 400 / 400 / 415; kuota tidak terpakai | Sesuai. B:image "menolak gambar kosong", "menolak base64 rusak"; B:describeQuotaHistory "gambar tidak valid → 400, kuota tidak terpakai" | Lulus |
| BB-09-10 | RF-09 | Bahasa tidak didukung | `lang: "fr"` | describe | 400 tanpa memanggil AI | Sesuai. B:descriptionService "menolak bahasa yang tidak didukung tanpa memanggil AI" | Lulus |
| BB-09-11 | RF-09 | Gambar data: URL | `data:image/png;base64,…` | Enter | dideskripsikan; riwayat tanpa URL gambar | Sesuai. E "gambar data: URL dideskripsikan; tersimpan di riwayat tanpa URL gambar…" | Lulus |
| BB-10-01 | RF-10 / UC-GBR-05 | AI menjawab | jawaban AI palsu | describe | teks + metadata (jenis, provider) dikembalikan & disimpan | Sesuai. B:descriptionService "mengembalikan deskripsi beserta metadata"; B:describeQuotaHistory "Tahap 1: jenis gambar & provider disimpan di riwayat…" | Lulus |
| BB-10-02 | RF-10 / RNF-12 | AI mati | AI_UNAVAILABLE | describe | 503, kuota dikembalikan, riwayat tidak dibuat | Sesuai. B:describeQuotaHistory "AI gagal → kuota dikembalikan & riwayat tidak dibuat (RNF-06)" | Lulus |
| BB-10-03 | RF-10 | AI lambat / gagal / jawaban kosong | timeout, 5xx, teks kosong | describe | `AI_TIMEOUT` / `AI_FAILED` dengan pesan Indonesia | Sesuai. B:aiClient "AI_TIMEOUT saat waktu habis", "AI_FAILED bila deskripsi kosong", "AI_UNAVAILABLE saat koneksi gagal" | Lulus |
| BB-10-04 | RF-10 | Gambar ditahan filter keamanan | `MODEL_SAFETY` | describe | 422 jelas, kuota dikembalikan | Sesuai. B:describeQuotaHistory "Tahap 1: AI ditahan filter keamanan → 422 jelas, kuota dikembalikan" | Lulus |
| BB-10-05 | RF-10 | Gemini gagal + BLIP belum siap | jawaban asli ai-service | describe | galat jelas (bukan 500), kuota dikembalikan | Sesuai. B:describeQuotaHistory "Gemini gagal + BLIP tidak siap (jawaban asli ai-service) → galat jelas bukan 500, kuota dikembalikan" | Lulus |
| BB-10-06 | RF-10 | Deskripsi model AI asli (kualitas & waktu) | 10 gambar dari 3 situs berita | M-01 | ≥ 70% akurat (Y/Sebagian); rata-rata ≤ 5 dtk | | [UJI MANUAL] |
| BB-11-01 | RF-11 / UC-GBR-06 | Deskripsi tampil di panel | 1 gambar | Enter | teks tampil, sisa kuota diumumkan | Sesuai. E "UC-GBR-04..07: Enter → deskripsi tampil, dibacakan, sisa kuota diumumkan" | Lulus |
| BB-11-02 | RF-11 / RNF-12 | Server mati | backend dimatikan | Enter | pesan koneksi dibacakan | Sesuai. E "server mati → pesan koneksi dibacakan" | Lulus |
| BB-12-01 | RF-12 / UC-GBR-07 | Teks dikirim ke Web Speech API + tombol kontrol | 1 deskripsi | Enter | ucapan dimulai; tombol Putar/Jeda/Ulang/Berhenti ada | Sesuai. E "UC-GBR-04..07…"; E "ALUR MANUAL…" | Lulus |
| BB-12-02 | RF-12 | Suara nyata & kontrol Spasi/R/S dengan NVDA | Chrome + NVDA | M-03 langkah 3–4 | suara terdengar tanpa bertabrakan dengan NVDA; jeda, ulang, berhenti berfungsi | | [UJI MANUAL] |

### 3.3 Riwayat (RF-13..RF-16)

| ID Uji | RF/UC | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-13-01 | RF-13 / UC-RWY-01 | Riwayat tersimpan otomatis | 1 deskripsi berhasil | describe | 1 baris riwayat dengan URL halaman & teks (byte gambar tidak disimpan) | Sesuai. B:describeQuotaHistory "deskripsi tersimpan ke riwayat dan kuota berkurang" | Lulus |
| BB-13-02 | RF-13 | AI gagal → tidak ada riwayat | AI_UNAVAILABLE | describe | jumlah riwayat 0 | 0. B:describeQuotaHistory "AI gagal → kuota dikembalikan & riwayat tidak dibuat" | Lulus |
| BB-14-01 | RF-14 / UC-RWY-02 | Daftar riwayat | 4 riwayat | buka Riwayat | 4 item + info batas 7 hari (Gratis) + jenis gambar | Sesuai. E "UC-RWY-02: 4 riwayat tampil + info batas 7 hari untuk Gratis + jenis gambar" | Lulus |
| BB-14-02 | RF-14 | Hari ke-7 vs ke-8 untuk Gratis (BVA) | riwayat dibuat 10 Okt 03.00 UTC | GET `/history` pada 17 Okt 02.59 dan 03.01 | 02.59 → tampil (total 1); 03.01 → tersembunyi (total 0, tersembunyi 1), data tidak dihapus | Sesuai. BVA "BVA-05"; B:describeQuotaHistory "UC-RWY-02: Gratis hanya melihat 7 hari terakhir; data lama disembunyikan, bukan dihapus" | Lulus |
| BB-14-03 | RF-14 | Riwayat kosong | akun baru | GET `/history` | daftar kosong | `[]`. B:describeQuotaHistory "UC-RWY-02 alt: riwayat kosong" | Lulus |
| BB-14-04 | RF-14 | Paginasi | banyak riwayat | `?page=` | halaman terpisah benar | Sesuai. B:describeQuotaHistory "paginasi riwayat" | Lulus |
| BB-14-05 | RF-14 / RF-26 | Premium habis → batas 7 hari berlaku lagi | Premium lalu masa habis | GET `/history` | riwayat lama tersembunyi lagi | Sesuai. B:premiumAdmin "masa Premium habis → otomatis kembali Gratis dan riwayat lama tersembunyi lagi (ADR-09)" | Lulus |
| BB-15-01 | RF-15 / UC-RWY-03 | Detail + putar ulang | 1 riwayat | Detail → Putar ulang | detail (jenis, sumber) tampil; dibacakan ulang | Sesuai. E "RF-15: detail riwayat — jenis gambar, sumber, putar ulang, kembali ke daftar"; E "UC-RWY-03: putar ulang deskripsi" | Lulus |
| BB-15-02 | RF-15 | Riwayat milik orang lain | ID riwayat pengguna A, token B | GET `/history/:id` | 404 | 404. B:describeQuotaHistory "UC-RWY-03/04: tidak bisa melihat/menghapus riwayat milik orang lain…" | Lulus |
| BB-16-01 | RF-16 / UC-RWY-04 | Hapus satu riwayat (dengan konfirmasi) | 1 riwayat | Hapus → Ya | terhapus | Sesuai. E "UC-RWY-04: hapus riwayat (dengan konfirmasi)" | Lulus |
| BB-16-02 | RF-16 | Hapus semua | `{semua: true}` vs tanpa | DELETE `/history` | tanpa `semua: true` ditolak; dengan → hanya milik sendiri terhapus | Sesuai. B:describeQuotaHistory "RF-16: hapus semua riwayat wajib {semua: true}, hanya milik sendiri…"; E "… RF-16: hapus SEMUA riwayat (dengan konfirmasi) — hanya milik sendiri" | Lulus |
| BB-16-03 | RF-16 | Hapus riwayat orang lain | token B | DELETE `/history/:id` | 404 | 404. B:describeQuotaHistory "UC-RWY-03/04…" | Lulus |

### 3.4 Pengaturan & laporan (RF-17..RF-22)

| ID Uji | RF/UC | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-17-01 | RF-17 / UC-AKS-01 | Nilai bawaan pengaturan | akun baru | GET `/settings` / buka Pengaturan | bahasa id, kecepatan 1, nada & suara terkunci untuk Gratis | Sesuai. B:settingsReports "UC-AKS-01: nilai bawaan"; E "UC-AKS-01: pengaturan tampil; nada & jenis suara terkunci untuk Gratis" | Lulus |
| BB-17-02 | RF-17 | Pengaturan milik masing-masing; tanpa login | 2 akun; tanpa token | PUT/GET | pengaturan A tidak mengubah B; tanpa login 401 | Sesuai. B:settingsReports "RF-17: pengaturan milik masing-masing pengguna; tanpa login → 401" | Lulus |
| BB-18-01 | RF-18 / UC-AKS-02 | Ubah bahasa & pintasan valid | `en`, `shift+alt+y` | simpan | tersimpan, pintasan dinormalkan | Sesuai. B:settingsReports "UC-AKS-02: ubah bahasa & pintasan (dinormalkan)"; E "RF-18: bahasa English disimpan → deskripsi berikutnya diminta dalam bahasa Inggris" | Lulus |
| BB-18-02 | RF-18 | Pintasan bentrok / format salah | `Ctrl+T`; `abc` | simpan | 409 / 400 | Sesuai. B:settingsReports "UC-AKS-02 alt: pintasan bentrok → 409; format salah → 400"; E "UC-AKS-02 alt: pintasan bentrok Ctrl+T ditolak" | Lulus |
| BB-18-03 | RF-18 | Pintasan belum diatur di Chrome | pintasan kosong | buka Pengaturan | "Pintasan belum diatur" + tautan `chrome://extensions/shortcuts` | Sesuai. E "RF-18: pintasan kosong → "Pintasan belum diatur"…" | Lulus |
| BB-19-01 | RF-19 / UC-AKS-03 | Gratis ubah kecepatan | 1,5 | simpan | tersimpan | Sesuai. B:settingsReports "UC-AKS-03…"; E "UC-AKS-02/03: simpan pintasan & kecepatan suara 1.5" | Lulus |
| BB-19-02 | RF-19 | Kecepatan 0,5 / 2,0 vs 0,49 / 2,01 / 5 (BVA) | lima nilai | PUT `/settings` | 0,5 & 2,0 → 200; 0,49, 2,01, 5 → 400 | Sesuai. BVA "BVA-10"; B:settingsReports "UC-AKS-03…" (nilai 5) | Lulus |
| BB-19-03 | RF-19 | Gratis mengubah nada / jenis suara | nada 1,3; suara "Google Bahasa Indonesia" | PUT | 403 `PREMIUM_REQUIRED`; kembali ke suara bawaan tetap boleh | Sesuai. B:settingsReports "UC-AKS-03: Gratis boleh atur kecepatan; nada & jenis suara khusus Premium" | Lulus |
| BB-19-04 | RF-19 | Premium: nada & suara terbuka; tombol Coba suara | akun Premium | Pengaturan | kontrol terbuka; contoh dibacakan | Sesuai. E "setelah Premium: nada & jenis suara terbuka di pengaturan"; E "tombol "Coba suara" membacakan contoh" | Lulus |
| BB-20-01 | RF-20 / UC-LAP-01 | Kirim laporan valid | alasan `objek_salah` + catatan | tombol L di panel | laporan tersimpan berstatus `baru` | Sesuai. B:settingsReports "UC-LAP-01: kirim laporan"; E "RF-20: kirim laporan dari panel — pilih alasan + catatan" | Lulus |
| BB-20-02 | RF-20 | Tanpa alasan / "Lainnya" tanpa catatan / kategori asing | 3 variasi | kirim | ditolak dengan field yang tepat | Sesuai. B:settingsReports "UC-LAP-01 alt: alasan wajib dipilih", "RF-20: pilih alasan + catatan; "lainnya" wajib catatan; kategori tak dikenal ditolak"; E "UC-LAP-01 alt…" | Lulus |
| BB-20-03 | RF-20 | Catatan 500 vs 501 karakter (BVA) | `a`×500, `a`×501 | kirim | 500 → diterima; 501 → 400 `catatan` | Sesuai. B:settingsReports "RF-20: catatan opsional maks. 500 karakter; bukan teks → 400"; E "RF-20: catatan dibatasi 500 karakter (maxlength)…" | Lulus |
| BB-20-04 | RF-20 | Melaporkan riwayat orang lain | ID riwayat milik A | kirim dengan token B | 404 (tidak membocorkan keberadaan) | 404. B:settingsReports "tidak bisa melaporkan riwayat milik orang lain…" | Lulus |
| BB-21-01 | RF-21 / UC-LAP-02 | Admin melihat daftar laporan | token Admin | dashboard → Laporan | laporan + deskripsi + alasan tampil | Sesuai. B:settingsReports "UC-LAP-02: Admin melihat laporan beserta gambar, deskripsi, alasan"; E "UC-LAP-02: laporan tampil dengan deskripsi & alasan" | Lulus |
| BB-21-02 | RF-21 / RNF-10 | Pengguna biasa / tanpa login | token pengguna; tanpa token | GET `/admin/reports` | 403 / 401 | Sesuai. B:settingsReports "RNF-10: pengguna biasa tidak bisa membuka daftar laporan Admin"; B:premiumAdmin "RNF-10: SETIAP rute /api/v1/admin dicek peran di server…" | Lulus |
| BB-22-01 | RF-22 / UC-LAP-03 | Tandai ditinjau | status `ditinjau` + tindak lanjut | simpan | status berubah, peninjau & waktu tercatat | Sesuai. B:settingsReports "UC-LAP-03: tandai ditinjau wajib tindak lanjut; peninjau tercatat"; E "UC-LAP-03: tandai sudah ditinjau dengan tindak lanjut" | Lulus |
| BB-22-02 | RF-22 | Status di luar SRS / laporan tidak ada | `selesai`; ID 999999 | PATCH | 400 / 404 | Sesuai. B:premiumAdmin "RF-22: status laporan hanya "baru" atau "ditinjau" sesuai SRS; status lain ditolak" | Lulus |

### 3.5 Premium & pembayaran (RF-23..RF-26)

| ID Uji | RF/UC | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-23-01 | RF-23 / UC-PRM-01 | Daftar paket | – | GET `/plans` / halaman Premium | paket Bulanan Rp15.000 / 30 hari | Sesuai. B:premiumAdmin "UC-PRM-01: paket Bulanan Rp15.000 / 30 hari"; E "UC-PRM-01: paket Bulanan Rp15.000 / 30 hari tampil" | Lulus |
| BB-23-02 | RF-23 | Paket nonaktif & efek samping | paket `aktif = 0` | GET `/plans` | paket nonaktif tidak tampil; tidak ada transaksi terbuat | Sesuai. B:premiumAdmin "RF-23: daftar paket publik (tanpa login), hanya paket aktif, tidak membuat transaksi" | Lulus |
| BB-24-01 | RF-24 / UC-PRM-02 | Pilih paket (mode simulasi) | `paket_id` Bulanan | Beli | 201, jumlah 15000, halaman bayar berlabel "SIMULASI" di judul, h1, tiap tombol | Sesuai. B:premiumAdmin "UC-PRM-02/03: bayar (simulasi) → akun Premium…"; E "UC-PRM-02/03 + RF-24: beli → halaman bayar SIMULASI berlabel jelas…" | Lulus |
| BB-24-02 | RF-24 | Harga kiriman klien dimanipulasi | `jumlah: 1`, `harga: 1` di body | POST `/payments` | harga tetap dari database (15000) | Sesuai. B:premiumAdmin "harga selalu dari database server: jumlah/harga kiriman klien diabaikan" | Lulus |
| BB-24-03 | RF-24 | Paket tidak ada | `paket_id: 9999` | POST `/payments` | 404 | 404. B:premiumAdmin "UC-PRM-04: transaksi orang lain tidak dapat dilihat; paket tidak ada → 404" | Lulus |
| BB-25-01 | RF-25 / UC-PRM-03 | Bayar berhasil (simulasi) | hasil `berhasil` | halaman SIMULASI | akun Premium, kuota tanpa batas | Sesuai. B:premiumAdmin "UC-PRM-02/03…"; E "setelah Premium: kuota tanpa batas di panel" | Lulus |
| BB-25-02 | RF-25 | Bayar gagal (simulasi) | hasil `gagal` | halaman SIMULASI | tetap Gratis | Sesuai. B:premiumAdmin "UC-PRM-03 alt: pembayaran gagal → tetap Gratis" | Lulus |
| BB-25-03 | RF-25 | Notifikasi Midtrans settlement valid (+ notifikasi ganda) | tanda tangan SHA-512 sah, Status API settlement | POST `/payments/notification` 2× | Premium; notifikasi kedua tidak menambah masa aktif | Sesuai. B:premiumAdmin "notifikasi settlement valid → Premium (dan notifikasi ganda aman)" | Lulus |
| BB-25-04 | RF-25 | Signature salah | `signature_key` diubah | POST notifikasi | 403 `INVALID_SIGNATURE`, status tidak berubah | 403. B:premiumAdmin "notifikasi dengan tanda tangan salah → 403" | Lulus |
| BB-25-05 | RF-25 | Nominal dimanipulasi | tanda tangan sah, `gross_amount` 1000.00 ≠ 15000 | POST notifikasi | ditolak `PAYMENT_MISMATCH`, tetap Gratis | Sesuai. B:premiumAdmin "RF-25: nominal dimanipulasi ditolak (tanda tangan sah, nominal ≠ database) → tetap Gratis" | Lulus |
| BB-25-06 | RF-25 | Status API berbeda dengan notifikasi | notifikasi settlement; Status API pending / nominal beda / tidak dikenal | POST notifikasi | tidak diaktifkan (pending diabaikan; beda → 400; tidak dikenal → 409) | Sesuai. B:premiumAdmin "RF-25: notifikasi "settlement" tetapi Status API masih pending → tidak diaktifkan", "RF-25: nominal notifikasi cocok tetapi Status API Midtrans berbeda → ditolak", "RF-25: transaksi tidak dikenal Status API Midtrans → 409, tidak diaktifkan" | Lulus |
| BB-25-07 | RF-25 | `order_id` tidak ada di database | order acak | POST notifikasi | 404 | 404. B:premiumAdmin "RF-25: order_id yang tidak ada di database → 404" | Lulus |
| BB-25-08 | RF-25 | Notifikasi expire | `transaction_status: expire` | POST notifikasi | transaksi `kedaluwarsa`, tetap Gratis | Sesuai. B:premiumAdmin "notifikasi expire → kedaluwarsa" | Lulus |
| BB-25-09 | RF-25 | Webhook saat mode simulasi | tanpa server key | POST notifikasi | ditolak (403) | Sesuai. B:premiumAdmin "webhook Midtrans ditolak saat mode simulasi" | Lulus |
| BB-25-10 | RF-25 | Server key tidak bocor | semua respons API | periksa body | server key tidak pernah muncul | Sesuai. B:premiumAdmin "server key Midtrans tidak pernah ikut dalam respons API" | Lulus |
| BB-25-11 | RF-25 | Pembayaran nyata di Midtrans **Sandbox** (QRIS simulator) | akun Sandbox, Rp15.000 | M-04 langkah 1–4 | Snap Sandbox terbuka dengan Rp15.000; setelah bayar di simulator QRIS → Premium; `order_id` & nominal sama di dashboard Sandbox | Ngrok + laptop, Chrome. Snap Sandbox terbuka Rp15.000 setelah server key diganti kunci Sandbox (percobaan pertama GAGAL karena server key Production; BB-MID-01/02, TB-03). Simulasi bayar berhasil → status "Premium, berlaku hingga 2026-12-30" (dilaporkan pemilik proyek 3 Des 2026). Basis data: transaksi `berhasil` pada 1 Des 2026 10.56 & 11.09 WITA (dua akun), langganan 2026-12-01 s.d. 2026-12-30 = 30 hari (`LAMPIRAN/uji-online/cek-cors-dan-langganan-2026-12-03.txt`). Jenis simulator & pencocokan `order_id` di dashboard Sandbox tidak dilaporkan. BB-MID-03/04 | Lulus |
| BB-25-12 | RF-25 | Transaksi Sandbox kedaluwarsa / dibatalkan | transaksi dibiarkan expire | M-04 langkah 5 | tetap Gratis / masa aktif tidak bertambah | | [UJI MANUAL] |
| BB-25-13 | RF-25 | Server key Midtrans salah lingkungan (Production dipakai ke Sandbox) | Snap menjawab 401 "Access denied…" | POST `/payments` | 502 `PAYMENT_GATEWAY_ERROR` "Gagal menghubungi layanan pembayaran…"; transaksi `gagal`; tetap Gratis; server key tidak bocor | Sesuai. B:whitebox-midtrans "M4: Sandbox, Snap 401 (server key Production di Sandbox)…" (tes ditambahkan 1 Des 2026 dari temuan TB-03) | Lulus |
| BB-26-01 | RF-26 / UC-PRM-04 | Status & masa aktif | Premium aktif | halaman Premium | status Premium + "Berlaku hingga" | Sesuai. E "UC-PRM-04: status & masa aktif langganan tampil" | Lulus |
| BB-26-02 | RF-26 | Perpanjangan | Premium dibeli lagi saat masih aktif | bayar | masa aktif disambung +30 hari | Sesuai. B:premiumAdmin "W2: Premium memperpanjang → masa aktif disambung 30 hari" | Lulus |
| BB-26-03 | RF-26 | Masa habis | jam dimajukan melewati tanggal berakhir | GET `/me` | kembali Gratis | Sesuai. B:premiumAdmin "masa Premium habis → otomatis kembali Gratis…" | Lulus |
| BB-26-04 | RF-26 | Idempoten | proses ulang pembayaran yang sama | applyStatus 2× | masa aktif tidak bertambah | Sesuai. B:premiumAdmin "memproses ulang pembayaran yang sama tidak menambah masa aktif (idempoten)" | Lulus |

### 3.6 Admin pengguna (RF-27..RF-30)

| ID Uji | RF/UC | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-27-01 | RF-27 / UC-ADM-01 | Tambah pengguna valid | nama, email baru, sandi ≥ 8 | dashboard → Tambah | 201, pengguna tampil di daftar | Sesuai. B:premiumAdmin "UC-ADM-01: tambah pengguna; email ganda ditolak"; E "UC-ADM-01: tambah pengguna" | Lulus |
| BB-27-02 | RF-27 | Email ganda | email yang sudah ada | Tambah | 409 | 409. B:premiumAdmin "UC-ADM-01…" | Lulus |
| BB-28-01 | RF-28 / UC-ADM-02 | Daftar & cari | kata kunci | dashboard → Pengguna | daftar & hasil pencarian benar, status Premium tampil | Sesuai. B:premiumAdmin "UC-ADM-02: daftar & pencarian"; E "UC-ADM-02: daftar pengguna menampilkan pengguna Premium", "UC-ADM-02 alt: pencarian" | Lulus |
| BB-28-02 | RF-28 / RNF-10 | Pengguna biasa membuka rute Admin | token pengguna | GET `/admin/users` | 403, data tidak berubah | 403. B:premiumAdmin "RNF-10: pengguna biasa ditolak", "RNF-10: SETIAP rute /api/v1/admin dicek peran di server (pengguna → 403, tanpa login → 401)" | Lulus |
| BB-29-01 | RF-29 / UC-ADM-03 | Nonaktifkan akun | `status_akun: nonaktif` | dashboard | login & token lama pengguna ditolak | Sesuai. B:premiumAdmin "UC-ADM-03: nonaktifkan akun → login & token lama ditolak"; E "UC-ADM-03: nonaktifkan akun" | Lulus |
| BB-29-02 | RF-29 | Admin menonaktifkan / menurunkan diri sendiri | ID diri sendiri | PATCH | 400 | 400. B:premiumAdmin "Admin tidak bisa menonaktifkan / menghapus diri sendiri" | Lulus |
| BB-29-03 | RF-29 | Admin aktif terakhir diturunkan / dinonaktifkan | 1 Admin aktif | PATCH `peran: pengguna` / `nonaktif` | 409 `LAST_ADMIN`; mengubah nama tetap boleh | Sesuai. B:premiumAdmin "RF-30: Admin aktif terakhir tidak bisa dihapus, diturunkan, atau dinonaktifkan (409 LAST_ADMIN)" | Lulus |
| BB-29-04 | RF-29 | Dua Admin saling menurunkan / menonaktifkan bersamaan | 2 Admin, permintaan paralel | PATCH serentak | satu berhasil, satu `LAST_ADMIN`; tersisa 1 Admin aktif | Sesuai. B:premiumAdmin "saling menurunkan → satu berhasil, satu LAST_ADMIN…", "saling menonaktifkan → satu berhasil, satu LAST_ADMIN" | Lulus |
| BB-29-05 | RF-29 / RNF-10 | Admin yang baru diturunkan | token lama Admin B | PATCH Admin lain | 403 (peran dibaca dari database) | 403. B:premiumAdmin "RNF-10: peran dibaca dari database, bukan dari token…", "RF-30: Admin yang baru diturunkan tidak bisa lagi menurunkan Admin lain (403)…" | Lulus |
| BB-30-01 | RF-30 / UC-ADM-04 | Hapus pengguna dengan konfirmasi email benar | ketik email pengguna | dashboard → Hapus | pengguna & riwayat terhapus; transaksi dianonimkan | Sesuai. B:premiumAdmin "UC-ADM-04: hapus pengguna → riwayat terhapus, transaksi tetap tanpa identitas (ADR-13)"; E "UC-ADM-04: hapus pengguna dengan konfirmasi (ketik email)" | Lulus |
| BB-30-02 | RF-30 | Konfirmasi email kosong / salah | `""`, email lain | Hapus | 400; data tetap; pesan dibacakan, fokus kembali ke kolom | Sesuai. B:premiumAdmin "RF-30: hapus wajib konfirmasi dengan mengetik email pengguna (kosong/salah → 400, data tetap ada)"; E "RF-30: hapus tanpa mengetik email yang benar ditolak; fokus kembali ke kolom, pesan dibacakan" | Lulus |
| BB-30-03 | RF-30 | Admin terakhir tidak bisa dihapus | 1 Admin aktif | DELETE | 409 `LAST_ADMIN` | 409. B:premiumAdmin "RF-30: Admin aktif terakhir tidak bisa dihapus…"; "saling menghapus → satu berhasil, satu LAST_ADMIN; tersisa tepat 1 Admin aktif" | Lulus |
| BB-30-04 | RF-30 | Hapus Admin lain selama masih ada Admin aktif | 2 Admin | DELETE Admin kedua | berhasil | Sesuai. B:premiumAdmin "RF-30: Admin lain boleh dihapus selama masih ada Admin aktif" | Lulus |
| BB-30-05 | RF-30 | Gagal di tengah → semua dibatalkan | langkah terakhir dibuat gagal ("disk penuh") | DELETE | riwayat & transaksi tidak berubah (ROLLBACK) | Sesuai. B:premiumAdmin "RF-30: hapus dalam SATU transaksi — bila langkah terakhir gagal, riwayat & transaksi tidak berubah" | Lulus |
| BB-30-06 | RF-30 | Admin menghapus diri sendiri | ID diri sendiri | DELETE | 400 | 400. B:premiumAdmin "Admin tidak bisa menonaktifkan / menghapus diri sendiri" | Lulus |

## 4. Kasus uji fitur tambahan (PF-01..PF-13)

Fitur ini tidak ada di SRS v1.1; dicatat di `docs/PERUBAHAN_SRS_SDD.md`.

| ID Uji | PF | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-PF01-01 | PF-01 Pemandu suara | Pertama dipasang | profil Chrome baru | pasang extension | tab sambutan terbuka, fokus di judul, sambutan dibacakan | Sesuai. E "tab sambutan terbuka, fokus di judul, sambutan dibacakan; Tab → kolom Email" | Lulus |
| BB-PF01-02 | PF-01 | Sapaan saat Chrome dibuka & pengumuman jumlah gambar | sesi masuk; halaman 5 gambar | buka Chrome / halaman | sisa kuota disapa; "Ada 5 gambar" sekali saja | Sesuai. E "Chrome dibuka: sapaan sisa kuota…"; E "halaman dengan gambar → "Ada 5 gambar" diumumkan sekali saja" | Lulus |
| BB-PF01-03 | PF-01 | Sakelar dimatikan | sapaan & pengumuman mati | buka halaman | tidak ada ucapan | Sesuai. E "sapaan saat Chrome dibuka bisa dimatikan"; E "sakelar pengumuman dimatikan di Pengaturan → tidak ada pengumuman" | Lulus |
| BB-PF01-04 | PF-01 | Suara pemandu terdengar nyata | Chrome + speaker | pasang & buka Chrome | sambutan terdengar jelas | | [UJI MANUAL] |
| BB-PF02-01 | PF-02 Baca berurutan | Bawaan mati; persetujuan | Pengaturan | aktifkan: Batal lalu Ya | mati → tanpa permintaan; Batal → tetap mati; Ya → aktif, jumlah 1–10 | Sesuai. E "mode otomatis mati (bawaan) → tidak ada permintaan ke server"; E "Pengaturan "Baca berurutan": persetujuan dibacakan…" | Lulus |
| BB-PF02-02 | PF-02 | Batas jumlah & urutan | N = 3 | buka halaman | maks. N, satu per satu, yang terlihat dulu | Sesuai. E "mode otomatis hidup → maks. 3 permintaan berurutan…"; E "baca berurutan: maks. N gambar, SATU PER SATU…" | Lulus |
| BB-PF02-03 | PF-02 | Halaman terlarang (EP tidak valid) | `<input type=password>`, `chrome://`, `file://`, Incognito, domain dikecualikan | buka halaman | tidak jalan | Sesuai. E "halaman dengan <input type="password"> → mode otomatis tidak jalan"; E "baca berurutan TIDAK jalan di chrome://, halaman extension, file://, Incognito, domain dikecualikan" | Lulus |
| BB-PF02-04 | PF-02 | Kuota tersisa sedikit (BVA) | sisa 2; sisa 4 | buka halaman | sisa 2 → tidak jalan + alasan; sisa 4 → berhenti setelah 2 (sisa 2) | Sesuai. E "kuota tersisa 2 → tidak jalan & alasan dibacakan"; E "kuota tersisa 4 → berhenti setelah 2 gambar (sisa 2)…" | Lulus |
| BB-PF03-01 | PF-03 Deskripsi ke `alt` | Alt asli bermakna / generik / kosong | tiga gambar | dideskripsikan | bermakna tidak ditimpa; generik digabung; kosong diisi; terbaca di pohon aksesibilitas | Sesuai. E "setelah dideskripsikan: alt asli bermakna tidak ditimpa, alt generik digabung, tanpa alt diisi…" | Lulus |
| BB-PF04-01 | PF-04 Gemini → BLIP | Gemini 429 / JSON rusak / skema salah | galat Gemini palsu | `/caption` | otomatis pindah ke cadangan, provider tercatat | Sesuai. P "test_429_model_busy_otomatis_ke_cadangan_dan_provider_tercatat", "test_json_rusak_memakai_cadangan", "test_json_tidak_sesuai_skema_memakai_cadangan" | Lulus |
| BB-PF04-02 | PF-04 | Ditahan filter keamanan (tidak dialihkan) | `MODEL_SAFETY` | `/caption` | galat jelas tanpa cadangan | Sesuai. P "test_diblokir_filter_keamanan_pesan_jelas_tanpa_cadangan" | Lulus |
| BB-PF04-03 | PF-04 | Cadangan belum siap | BLIP gagal dimuat | `/caption` | galat asli diteruskan, bukan 500; `/health` menyebut alasan | Sesuai. P "test_cadangan_belum_siap_galat_asli_diteruskan", "test_gemini_gagal_blip_gagal_dimuat_respons_jelas_dan_health_menyebut_alasan" | Lulus |
| BB-PF04-04 | PF-04 | Gemini asli gagal → BLIP asli | kunci Gemini sah, gangguan jaringan | M-01 / uji cadangan | deskripsi BLIP dengan tanda cadangan | | [UJI MANUAL] |
| BB-PF05-01 | PF-05 Deteksi objek lokal | Logika label & ambang | skor 0,49 / 0,5; label `???` | unit | 0,49 dibuang, 0,5 diambil; label asing tidak disebut | Sesuai. U "PF-05 ambang skor: < 0,5 dibuang, tepat 0,5 diambil…", "PF-05 terjemahan: label tak dikenal…" | Lulus |
| BB-PF05-02 | PF-05 | AI lambat vs cepat | AI 1,3 dtk; AI < 1 dtk | Enter | lambat → "Kemungkinan berisi: …" dulu; cepat → kilat dilewati | Sesuai. E "PF-05: AI lambat → "Kemungkinan berisi: …" dulu…"; E "PF-05: AI menjawab < 1 detik → deskripsi kilat dilewati" | Lulus |
| BB-PF05-03 | PF-05 | AI gagal / server mati | `AI_UNAVAILABLE`; backend mati | Enter | "Deskripsi sederhana (tanpa AI)"; kuota & riwayat tidak berubah | Sesuai. E "PF-05: AI gagal → "Deskripsi sederhana (tanpa AI)"…"; E "PF-05: server mati → cadangan dibacakan…" | Lulus |
| BB-PF05-04 | PF-05 | Detektor asli MediaPipe | model lokal | offscreen | model dimuat sekali lalu dipakai ulang | Sesuai. E "PF-05: MediaPipe lokal berjalan di offscreen; model dimuat sekali lalu dipakai ulang" | Lulus |
| BB-PF06-01 | PF-06 Teks di gambar (OCR) | Ambang keyakinan & jumlah kata (BVA) | keyakinan 59/60; 2 vs 3 kata; 300 karakter | unit | < 60 dibuang; < 3 kata diam; > 300 dipotong "dan teks lainnya" | Sesuai. U "PF-06: keyakinan < 60 dibuang; kurang dari 3 kata bermakna → tidak dibacakan", "PF-06: maks. 300 karakter…" | Lulus |
| BB-PF06-02 | PF-06 | Tesseract asli | gambar teks 1 baris, 3 baris, tanpa teks | unit + e2e | terbaca persis atas→bawah; tanpa teks diam; tanpa CDN | Sesuai. U "PF-06: Tesseract.js lokal pada gambar teks buatan kode"; E "PF-06: teks di gambar dibaca lokal (Tesseract ind+eng, tanpa CDN)…" | Lulus |
| BB-PF07-01 | PF-07 Kode QR | QR URL / teks | `https://example.com/…`; teks | unit + e2e | URL → hanya domain; teks ≤ 100 karakter | Sesuai. U "PF-07: QR berisi URL → hanya nama domain yang dibacakan", "PF-07: QR berisi teks → dibacakan maks. 100 karakter"; E "PF-07: kode QR dibaca lokal…" | Lulus |
| BB-PF07-02 | PF-07 | QR berbahaya (EP tidak valid) | `javascript:`, `data:`, `file:`, disamarkan | unit + e2e | "Ada kode QR berisi teks."; tanpa tombol buka | Sesuai. U "PF-07: QR berbahaya → "kode QR berisi teks"…"; E "Lapis lokal: QR berbahaya bukan tautan; "Buka" hanya setelah konfirmasi…" | Lulus |
| BB-PF08-01 | PF-08 Warna dominan | Porsi 15% (BVA), maks. 2 warna | 60/40 biru-putih; 10% merah | unit | "biru dan putih"; 10% tidak disebut | Sesuai. U "PF-08: dua warna (biru 60% + putih 40%)…", "PF-08: warna dengan porsi < 15% tidak disebut; paling banyak 2 warna" | Lulus |
| BB-PF08-02 | PF-08 | Sakelar warna/tulisan/QR dimatikan | tiga sakelar mati | Enter | bagian itu tidak dibacakan | Sesuai. E "Lapis lokal: "Sebutkan warna", "Baca tulisan di gambar (offline)", "Baca kode QR" (bawaan aktif) dimatikan → tidak dibacakan" | Lulus |
| BB-PF09-01 | PF-09 Orientasi | Bawaan mati vs dinyalakan | gambar mendatar | Enter | mati → tidak disebut; nyala → "Gambar mendatar." | Sesuai. U "PF-09: orientasi dari rasio lebar-tinggi…"; E "PF-09: "Sebutkan orientasi" (bawaan nonaktif) dinyalakan → "Gambar mendatar." ikut dibacakan" | Lulus |
| BB-PF10-01 | PF-10 Florence-2 offline | Tanpa izin tidak mengunduh; konfirmasi; urutan cadangan | model belum diunduh | modul offline (opsi unduh dihapus dari UI Pengaturan pada v1.2.6) | tidak ada unduhan tanpa izin; konfirmasi dibacakan; dipakai setelah AI bawaan Chrome | Sesuai. E "PF-10: Florence-2 — tanpa izin tidak mengunduh; konfirmasi dibacakan sebelum unduh; cadangan setelah AI bawaan Chrome"; U "PF-10: paket model memakai revisi yang dipatok…" | Lulus |
| BB-PF10-02 | PF-10 | Unduh model asli & deskripsi offline | internet lalu offline | pemicu internal, putus internet, Enter | deskripsi Florence-2 dibacakan | | [UJI MANUAL] |
| BB-PF11-01 | PF-11 AI bawaan Chrome | Tersedia vs tidak tersedia | status tiruan | server gagal → Enter | tersedia → cadangan pertama; tidak → lapis lokal (kartu status Pengaturan dihapus pada v1.2.6) | Sesuai. E "PF-11: AI bawaan Chrome — status di Pengaturan; tersedia → cadangan pertama setelah server gagal; tidak tersedia → lapis lokal"; U "PF-11: jawaban JSON … diurai…" | Lulus |
| BB-PF11-02 | PF-11 | Gemini Nano sungguhan | Chrome dengan Prompt API & model terunduh | server mati → Enter | deskripsi dari AI bawaan Chrome | | [UJI MANUAL] |
| BB-PF12-01 | PF-12 Perintah suara ("deteksi") | Pengenalan kata kunci "deteksi" & penolakan token non-ucapan (EP) | `"deteksi"`, `"Deteksi!"`, `"tolong, deteksi gambar ini"`, `"[BLANK_AUDIO]"`, `"mendeteksi objek"` | unit (`e2e/unit/perintah-suara.test.mjs`) | kata kunci "deteksi" mengembalikan `true`; masukan kosong, token Whisper `[BLANK_AUDIO]`, dan kata berbeda mengembalikan `false` | Sesuai. U "PF-12: cocokPerintahDeteksi mengenali kata kunci…", "PF-12: cocokPerintahDeteksi menolak masukan kosong…" | Lulus |
| BB-PF12-02 | PF-12 | Aktivasi mikrofon & pemicu suara "deteksi" + jeda TTS | sakelar di Pengaturan / Selamat datang; izin mikrofon Allow; ucapan "deteksi" | browser + mikrofon | izin tersimpan permanen di origin ekstensi, TTS sambutan berbunyi, ucapan "deteksi" membuka panel gambar sama seperti `Alt+Shift+K`, pendengaran jeda saat TTS berbicara | | [UJI MANUAL] |
| BB-PF12-03 | PF-12 | Penanganan izin mikrofon ditolak / tanpa mikrofon | izin mikrofon Block / tanpa mic | Pengaturan / latar belakang | sakelar tetap mati, `nvPerintahSuara` kembali `false`, pesan galat & umpan balik suara jelas dibacakan | | [UJI MANUAL] |
| BB-PF13-01 | PF-13 Rantai AI cloud | 429 Gemini → OpenRouter → HF | galat HTTP palsu | `/caption` | pindah berurutan; provider berikutnya tidak dipanggil bila sudah berhasil | Sesuai. P "test_429_gemini_lanjut_ke_openrouter_lalu_hf_tidak_dipanggil", "test_429_openrouter_lanjut_ke_hf" | Lulus |
| BB-PF13-02 | PF-13 | Provider tanpa kunci & semua gagal | kunci kosong; semua 5xx | start / `/caption` | dilewati otomatis; semua gagal → respons jelas bukan 500; kunci tidak tercetak | Sesuai. P "test_provider_tanpa_kunci_dilewati_otomatis", "test_semua_gagal_respons_jelas_bukan_500", "test_load_settings_rantai_dan_kunci_tidak_tercetak" | Lulus |

## 5. Kasus uji perbaikan bug & deploy (30 November 2026)

Ditambahkan setelah perbaikan bug B-01..B-03 dan persiapan deploy online (Render sebagai jalur utama — Hugging Face
Spaces Docker kini butuh PRO — + MySQL online TiDB, cadangan ngrok). Setiap bug punya tes yang **gagal di kode lama** dan lulus setelah perbaikan (B-01 dibuktikan dengan
menjalankan tes yang sama terhadap `config.js` versi lama: 0/2 lulus → 2/2 lulus).

Kode bukti tambahan: **B:config** `backend/test/config.test.js`, **B:deploy** `deploy.test.js`, **B:ngrok**
`ngrok.test.js`, **B:adminStats** `adminStats.test.js`, **B:penguji** `penguji.test.js`, **B:render** `render.test.js`, **U:api**
`e2e/unit/api-config.test.mjs`, **U:paket** `e2e/unit/paket-extension.test.mjs`. **A** = dijalankan agen secara manual
di laptop (bukan tes otomatis; dicatat apa adanya).

### 5.1 Regresi bug yang diperbaiki

| ID Uji | Bug | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-BUG-01 | B-01 | `loadConfig(env)` membaca angka dari env yang diberikan | `MYSQL_PORT=4000` di argumen, `3307` di `process.env`; juga PORT, AI_TIMEOUT_MS, kuota | `loadConfig({...})` | port 4000 (bukan 3307/3306); angka tak sah di argumen → galat menyebut variabelnya | Sesuai. B:config "nilai angka diambil dari env argumen, bukan process.env", "angka tidak sah di env argumen tetap ditolak dengan nama variabelnya" | Lulus |
| BB-BUG-02 | B-02 | Alamat server tanpa `/api/v1` di Pengaturan | `https://nama-anda.hf.space`, `http://127.0.0.1:<port>`; tidak sah: `localhost:3000`, `https://a.id/api?x=1`, `https://u:p@a.id` | ketik lalu Simpan alamat | dilengkapi `…/api/v1`, server "terhubung"; yang tidak sah ditolak | Sesuai. U:api "B-02: alamat server tanpa jalur dilengkapi /api/v1…", "B-02: kosong → alamat bawaan…"; E "alamat API & status server ada di Pengaturan" | Lulus |
| BB-BUG-03 | B-03 | Server menjawab 200 berupa HTML (bukan NaraVisi) | halaman HTML 200 | `apiFetch('/me')` | `BAD_RESPONSE` "…menjawab, tetapi bukan server NaraVisi. Periksa alamat API di Pengaturan"; JSON normal tetap dikembalikan | Sesuai. U:api "B-03: jawaban 200 berupa HTML…", "B-03: jawaban JSON normal tetap dikembalikan apa adanya" | Lulus |

### 5.2 Server online (Render / Hugging Face Spaces) & basis data online

| ID Uji | Kebutuhan | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-DEP-01 | RNF-12 | Server tidur: tidak tersambung | permintaan pertama gagal; `/health` 503 dua kali lalu ok | Enter pada gambar | "Server sedang dinyalakan, tunggu sebentar" dibacakan **sekali**, `/health` diperiksa, permintaan diulang **sekali**, deskripsi berhasil, 1 riwayat | Sesuai. U:api "server tidur: tidak tersambung → …"; E "Render tidur (503) & lama tidak dipakai → /health dulu, "Server sedang dinyalakan" dibacakan sekali, deskripsi berhasil" | Lulus |
| BB-DEP-02 | RNF-12 | Proxy menjawab 502/503/504 HTML | 502, 503, 504 tanpa kode NaraVisi | POST `/descriptions` | menunggu lalu diulang dengan body yang sama | Sesuai. U:api "server tidur: 503/502/504 HTML dari proxy → menunggu; POST diulang dengan body yang sama" | Lulus |
| BB-DEP-03 | RNF-06 | 503 dari NaraVisi sendiri **bukan** server tidur (EP) | `503 AI_UNAVAILABLE` (JSON) | POST `/descriptions` | langsung dilaporkan, tanpa menunggu & tanpa pesan menyala | Sesuai. U:api "503 dengan kode galat NaraVisi (mis. AI_UNAVAILABLE) BUKAN server tidur…" | Lulus |
| BB-DEP-04 | RNF-12 | Server tidak bangun dalam batas waktu (BVA batas tunggu) | selalu 503; batas diperkecil (uji) | Enter | `SERVER_STARTING` "…belum menyala setelah N detik. Coba lagi…", bisa dicoba lagi; panel memberi deskripsi sederhana lokal | Sesuai. U:api "server tidak bangun dalam batas waktu → SERVER_STARTING…"; E "Render tidak bangun dalam batas waktu → pesan "belum menyala" dibacakan" | Lulus |
| BB-DEP-05 | RNF-12 | Permintaan dialihkan ke host lain (halaman Space) | redirect ke huggingface.co | `apiFetch('/me')` | dianggap tidur, tunggu, ulang | Sesuai. U:api "server tidur lalu dialihkan ke host lain…" | Lulus |
| BB-DEP-06 | RNF-12 | Server lokal mati tidak ditunggu (EP) | `localhost:3000`, `127.0.0.1:9` | `apiFetch` / Enter | langsung "Tidak dapat terhubung…", tanpa pesan menyala | Sesuai. U:api "server lokal (localhost) tidak menjawab → langsung…"; E "server mati → pesan koneksi dibacakan" | Lulus |
| BB-DEP-07 | PF-02 | Baca berurutan tidak menyela pembaca layar | `onWaking: null` | permintaan otomatis | menunggu tanpa membacakan | Sesuai. U:api "onWaking: null → menunggu tanpa membacakan…" | Lulus |
| BB-DEP-08 | RF-09 | Batas waktu permintaan tidak diulang | `TimeoutError` | POST `/descriptions` | `TIMEOUT`, 1 permintaan (kuota tidak terpakai dua kali) | Sesuai. U:api "batas waktu (TIMEOUT) tidak diulang…" | Lulus |
| BB-DEP-09 | RNF-07 | TLS MySQL mati (EP) | `DB_SSL` kosong/`false`/`0`/`no` | `mysqlSslFrom` | tanpa TLS (MySQL lokal seperti dulu) | Sesuai. B:deploy "DB_SSL kosong/false → tanpa TLS…" | Lulus |
| BB-DEP-10 | RNF-07 | TLS MySQL tanpa CA (TiDB Cloud) | `DB_SSL=true` | `mysqlSslFrom` | TLS ≥ 1.2, sertifikat diperiksa | Sesuai. B:deploy "DB_SSL=true tanpa CA → TLS ≥ 1.2, sertifikat server tetap diperiksa…" | Lulus |
| BB-DEP-11 | RNF-07 | Sertifikat CA (Aiven) dalam 4 bentuk | PEM, PEM dengan `\n` tertulis, base64, berkas | `mysqlSslFrom` | semuanya terbaca sebagai PEM utuh; berkas hilang → galat jelas | Sesuai. B:deploy "DB_SSL_CA berisi PEM dengan "\n" tertulis, atau base64 PEM…", "DB_SSL_CA_FILE → isi berkas dipakai…" | Lulus |
| BB-DEP-12 | RNF-06 | Nilai TLS tidak sah | `DB_SSL=mungkin`, CA bukan sertifikat | `mysqlSslFrom` | galat menyebut `DB_SSL` / `DB_SSL_CA` | Sesuai. B:deploy "nilai salah ditolak dengan pesan yang menyebut variabelnya" | Lulus |
| BB-DEP-13 | RNF-07 | Konfigurasi production HF + TiDB diterima | PUBLIC_URL `*.hf.space`, port 4000, `DB_SSL=true` | `loadConfig` | diterima; `DB_AUTO_SETUP=false` mematikan skema otomatis | Sesuai. B:deploy "production + DB_SSL=true tetap diterima…", "opsi koneksi mysql2: ssl hanya ada bila DB_SSL=true…" | Lulus |
| BB-DEP-14 | Deploy | Skema otomatis di MySQL kosong | tabel `users` belum ada / sudah ada | start server | semua tabel dibuat berurutan (users dulu); bila sudah ada tidak menyentuh apa pun | Sesuai. B:deploy "tabel users belum ada → semua tabel dibuat berurutan…", "tabel users sudah ada → tidak menjalankan apa pun…", "schema.mysql.sql dipecah menjadi pernyataan…" | Lulus |
| BB-DEP-15 | Deploy | Beranda server (halaman Space) | `GET /` | buka alamat server | HTML bahasa Indonesia, tautan status & Admin, header CSP | Sesuai. B:deploy "GET / → halaman HTML berbahasa Indonesia…" | Lulus |
| BB-DEP-16 | Deploy | Pengawas proses `start.sh`: satu mati → semua berhenti | backend dimatikan paksa | jalankan `start.sh` (ai-service mock + backend SQLite) | ai-service ikut dihentikan, kode keluar 1, `PUBLIC_URL` dari `SPACE_HOST` | A (30 Nov 2026, Git Bash di Windows): health ok, beranda tampil; setelah backend dimatikan supervisor keluar kode 1 dan port 8000 bebas; log "PUBLIC_URL diambil dari SPACE_HOST". **Di kontainer Linux [BELUM DIUJI]** (Docker tidak terpasang di laptop) | Lulus (lokal) |

### 5.3 Cadangan ngrok

| ID Uji | Kebutuhan | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-NG-01 | Deploy | Header `ngrok-skip-browser-warning` hanya ke domain ngrok (EP) | `*.ngrok-free.app/.dev`, `*.ngrok.app/.dev/.io`; bukan: `nama.hf.space`, `ngrok-free.app.jahat.example` | `apiFetch`, cek `/health`, Enter | header dikirim ke ngrok saja; halaman peringatan ngrok tidak muncul; deskripsi berhasil | Sesuai. U:api "cadangan ngrok: domain ngrok dikenali…", "cadangan ngrok: apiFetch mengirim header…"; E "cadangan ngrok: header ngrok-skip-browser-warning dikirim → tanpa halaman peringatan…" | Lulus |
| BB-NG-02 | RNF-10 | CORS mengizinkan header ngrok untuk origin extension; origin lain tetap ditolak | `chrome-extension://abc`, `https://situs-lain.example` | `corsHeaders` | Allow-Headers memuat header ngrok; origin lain tanpa ACAO | Sesuai. B:ngrok "header ngrok-skip-browser-warning diizinkan untuk origin extension", "origin lain tetap tidak mendapat izin CORS" | Lulus |
| BB-NG-03 | Deploy | Validasi skrip `start-online-ngrok.ps1` | tanpa domain; domain `contoh.hf.space` | jalankan skrip | "Domain ngrok belum diisi…"; "…bukan domain ngrok…"; tidak menyalakan apa pun | A (30 Nov 2026): kedua pesan GAGAL muncul sesuai. Server ngrok sungguhan berjalan 1 Des 2026 (DP-12, DP-23); apakah dinyalakan lewat skrip ini tidak tercatat di log | Lulus (validasi) |

### 5.4 Ringkasan pemakaian Admin, paket rilis, akun penguji

| ID Uji | Kebutuhan | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-ADM-01 | RNF-10 | Ringkasan hanya untuk Admin | token pengguna; tanpa token | GET `/admin/stats` | 403; 401 | Sesuai. B:adminStats "hanya Admin; pengguna biasa 403, tanpa token 401" | Lulus |
| BB-ADM-02 | Bukti pemakaian | Jumlah pengguna & deskripsi per hari | 4 pengguna, 3+1 deskripsi berhasil di dua hari, 1 gagal | GET `/admin/stats?hari=3`; dashboard | total pengguna 4, deskripsi 4, per hari [0,3,1], pemakai [0,2,1], pendaftar [0,3,1]; dashboard = database | Sesuai. B:adminStats "jumlah pengguna & deskripsi per hari (WITA) dihitung benar; deskripsi gagal tidak terhitung"; E "Admin: ringkasan pemakaian — jumlah pengguna & deskripsi per hari sesuai database, tanpa email" | Lulus |
| BB-ADM-03 | RNF-13 | Tanpa data pribadi | – | GET `/admin/stats` | tidak ada nama, email, URL, isi deskripsi | Sesuai. B:adminStats "tanpa data pribadi…" | Lulus |
| BB-ADM-04 | BVA | Batas parameter `hari` | 1, 90 (dalam); 0, 91, `abc`, 2.5 (luar) | GET `/admin/stats?hari=…` | 200 dengan 1/90 baris; lainnya 400 field `hari` | Sesuai. B:adminStats "batas nilai hari: 1 dan 90 diterima; 0, 91, "abc" ditolak 400" | Lulus |
| BB-PKT-01 | Rilis | Paket Edge Add-ons | `--api https://nama-naravisi.hf.space/ --toko` | `paket_extension.py` | ZIP `…-edge.zip` tanpa `key`, API `…/api/v1`, versi = manifest, tanpa tes/dokumen internal/rahasia | Sesuai. U:paket "paket Edge Add-ons (--toko): tanpa "key", API HF tertanam…" | Lulus |
| BB-PKT-02 | Rilis | Masukan paket tidak sah | `--api http://…`; `--toko --key` | `paket_extension.py` | keduanya ditolak dengan pesan jelas | Sesuai. U:paket "alamat http:// (bukan localhost) ditolak; --toko bersama --key ditolak" | Lulus |
| BB-PKT-03 | Rilis | Akun penguji reviewer | email huruf besar, sandi 25 karakter; ulang; sandi 6 karakter | `npm run db:penguji` | dibuat sebagai pengguna biasa, sandi tidak tercetak, idempoten; sandi < 12 ditolak | Sesuai. B:penguji "membuat pengguna biasa…", "email tidak valid / sandi < 12 karakter…", "seedTester langsung: idempoten" | Lulus |
| BB-PKT-04 | Rilis | Email penguji berhuruf "s" & titik dari `backend/.env` (temuan TB-05) | `naravisi.reviewer@gmail.com` (bentuk sama), nilai berkutip/CR; `.env` ber-BOM & CRLF; email berspasi; email kosong | `npm run db:penguji` / `node --env-file=… scripts/seed-penguji.js` | email sah diterima dan dinormalkan; `.env` ber-BOM/CRLF terbaca; email tidak sah ditolak dengan menampilkan nilai yang terbaca (sandi tidak pernah) | Sesuai. B:penguji "TB-05: email berhuruf "s" & titik…", "TB-05: nilai dibaca dari backend/.env lewat --env-file…" (3 Des 2026) | Lulus |
| BB-PKT-05 | Rilis | Mengganti sandi akun penguji yang sudah ada (temuan TB-06) | akun ada + sandi baru; tanpa opsi; `--reset-sandi`; opsi asing `--hapus`; email Admin + `--reset-sandi` | `npm run db:penguji [-- --reset-sandi]` | tanpa opsi: tidak diubah + petunjuk opsi; dengan opsi: hanya sandi diganti (nama/peran/status tetap), sandi tidak tercetak; opsi asing ditolak; Admin ditolak (kode 1) | Sesuai. B:penguji "--reset-sandi: tanpa opsi akun lama tidak diubah…", "resetTesterPassword: akun tidak ada…Admin tidak bisa ditimpa…" (3 Des 2026) | Lulus |
| BB-SUA-01 | RF-19 | Jenis suara tersimpan otomatis saat dipilih (temuan TB-04) | akun Premium; pilih "Suara Uji", lalu "Suara default perangkat"; tanpa klik Simpan | Pengaturan → Jenis suara | PUT `/settings` hanya `{jenis_suara}` → 200; pesan "Pengaturan disimpan. Jenis suara: …"; dibacakan "Pengaturan disimpan."; suara baru langsung dipakai (`nvTts`), nada tidak berubah; tombol Simpan tetap ada | Sesuai. E "TB-04: jenis suara tersimpan otomatis saat dipilih…" (3 Des 2026, e2e 139/139) | Lulus |
| BB-SUA-02 | RF-19, PF-12 | Pemilihan suara `Google Bahasa Indonesia` / `Microsoft Andika`, pemuatan `voiceschanged`, & sinkronisasi pengumuman awal (v1.2.6) | akun Premium; daftar suara dimuat asinkron (`voiceschanged`); pilih `Google Bahasa Indonesia` atau `Microsoft Andika` | Pengaturan → Jenis suara → tutup tab → buka halaman web → `Alt+Shift+K` atau ucapkan `"deteksi"` | `nvTts` menyimpan `voiceURI`/`voiceName`/`jenis_suara`, kecepatan, dan nada ke `chrome.storage.local` langsung saat diubah; modul TTS menunggu `voiceschanged` & mencocokkan suara secara fleksibel sehingga pengumuman awal jumlah gambar maupun deskripsi memakai suara pilihan | | [UJI MANUAL] |
| BB-ENV-01 | RNF-07 | Kunci ganda di `backend/.env` (temuan TB-07) | dua baris `ALLOWED_ORIGINS` (CRLF, BOM, `export`, komentar) | start server / `peringatanKunciGanda` | kunci ganda dilaporkan dengan nomor baris; baris terakhir yang dipakai (sama dengan `node --env-file`); nilai tidak dicetak; origin CORS yang dipakai tampil saat start | Sesuai. B:envFile "dua baris ALLOWED_ORIGINS → dilaporkan…", "cocok dengan perilaku node --env-file…" (3 Des 2026) | Lulus |

### 5.5 Render sebagai jalur utama: server yang sedang bangun

Render Free menidurkan layanan setelah 15 menit tanpa trafik, lalu bangun dalam ±1 menit. Selama itu Render dapat
menjawab dengan halaman HTML "loading" (bukan JSON). Kasus di bawah menguji perbaikan interaksi dengan B-03: untuk
`*.onrender.com` / `*.hf.space`, jawaban itu berarti "server sedang dinyalakan", sedangkan untuk domain lain tetap B-03.
Pada e2e, nama `naravisi-uji.onrender.com` dipetakan ke proxy lokal lewat `--host-resolver-rules`.

| ID Uji | Kebutuhan | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-RND-01 | RNF-12 | Render mengirim HTML loading (200) → coba ulang → sukses | POST pertama & `/health` pertama = HTML 200 "Service waking up", lalu JSON | Enter pada gambar | "Server sedang dinyalakan, tunggu sebentar" dibacakan **sekali**; `/health` diperiksa; POST diulang; deskripsi berhasil; 1 riwayat (kuota sekali) | Sesuai. U:api "Render: HTML loading (200) → … coba ulang → sukses"; E "Render mengirim halaman HTML "loading" (200) → dianggap sedang dinyalakan, dicoba ulang, deskripsi berhasil" | Lulus |
| BB-RND-02 | RNF-12 | Render 503, atau HTML 404 saat bangun | 503 HTML; 404 HTML | POST `/descriptions` | menunggu, diulang sekali, sukses | Sesuai. U:api "Render: 503 → coba ulang → sukses; HTML 404 dari Render juga dianggap sedang dinyalakan" | Lulus |
| BB-RND-03 | RNF-12 | `/health` sudah sehat tetapi permintaan masih HTML | 2× HTML lalu JSON | `apiFetch('/me')` | diulang lagi dengan jeda, tanpa pesan kedua, sukses pada percobaan ke-3 | Sesuai. U:api "Render: /health sudah sehat tetapi permintaan masih HTML → diulang lagi…" | Lulus |
| BB-RND-04 | RNF-06 | Habis waktu (BVA batas ±90 dtk; uji memakai batas diperkecil) | selalu HTML loading | Enter | `SERVER_STARTING` "…(naravisi.onrender.com) belum menyala setelah N detik… periksa alamat API di Pengaturan", bisa dicoba lagi, tidak menunggu selamanya | Sesuai. U:api "Render: habis waktu → SERVER_STARTING berpesan jelas…"; E "Render tidak bangun dalam batas waktu → pesan "belum menyala" dibacakan" | Lulus |
| BB-RND-05 | RNF-06 | Domain lain + HTML → pesan B-03 tetap (EP) | `https://contoh.id`, `bukan-naravisi.naravisi.test` menjawab HTML 200 | `apiFetch` / Enter | `BAD_RESPONSE` "…menjawab, tetapi bukan server NaraVisi", tanpa "sedang dinyalakan", tanpa mengulang POST | Sesuai. U:api "B-03 tetap untuk domain lain…"; E "domain lain menjawab HTML (bukan Render/HF) → pesan B-03…" | Lulus |
| BB-RND-06 | RNF-12 | Pengenalan domain yang bisa tidur (EP) | `naravisi.onrender.com`, `NAMA.ONRENDER.COM:443`, `*.hf.space`; bukan: `onrender.com.jahat.example`, `bukanonrender.com`, `contoh.id` | `isServerTidurHost` | hanya tiga yang pertama dikenali | Sesuai. U:api "Render: domain *.onrender.com & *.hf.space dikenali…" | Lulus |
| BB-RND-07 | RNF-12 | Jeda bertahap pemeriksaan `/health` | `jedaMs` 10, 30, 60 (uji) | `tungguServerBangun` | jarak antar-pemeriksaan makin panjang (≥ 10, 30, 60 ms) | Sesuai. U:api "jeda bertahap: pemeriksaan /health makin jarang…" | Lulus |
| BB-RND-08 | RF-09 | Membangunkan sebelum endpoint berat (BVA 10 menit) | kontak terakhir 11 menit lalu; kontak baru saja | POST `/descriptions` (`bangunkan`) | > 10 menit: `GET /health` dulu lalu POST; baru saja: langsung POST, tanpa pesan | Sesuai. U:api "bangunkan: kontak terakhir > 10 menit → GET /health dulu…"; E "Render tidur (503) & lama tidak dipakai → /health dulu…" (permintaan pertama di proxy = `GET /api/v1/health`) | Lulus |
| BB-RND-09 | RF-09 | Membangunkan: belum pernah kontak / ganti alamat / localhost (EP) | kontak milik alamat lain; tanpa `bangunkan`; `localhost:3000` | `apiFetch` | alamat baru → `/health` dulu; tanpa `bangunkan` atau localhost → langsung | Sesuai. U:api "bangunkan: belum pernah kontak / ganti alamat → /health dulu; tanpa bangunkan atau di localhost → tidak" | Lulus |
| BB-RND-10 | RF-09 | Membangunkan saat server tidur: kuota tidak terpakai dua kali | `/health` HTML 2× lalu ok | POST `/descriptions` (`bangunkan`) | pesan sekali; POST dikirim **sekali** setelah bangun | Sesuai. U:api "bangunkan: server tidur → pesan dibacakan SEKALI…"; E "Render tidur (503)…" (1 POST di proxy, 1 riwayat) | Lulus |
| BB-RND-11 | RNF-06 | Membangunkan pada domain lain yang menjawab HTML | `https://contoh.id`, `/health` HTML | POST `/descriptions` (`bangunkan`) | tidak menunggu; permintaan utama → B-03 | Sesuai. U:api "bangunkan: domain lain menjawab HTML di /health → tidak menunggu…" | Lulus |
| BB-RND-12 | Deploy | Blueprint `render.yaml` | `render.yaml` | baca & periksa | 1 web service Docker, plan free, Dockerfile `deploy/huggingface/Dockerfile`, konteks `.`, health `/api/v1/health`; `NODE_ENV=production`, `ENABLE_BLIP_FALLBACK=false`, `MIDTRANS_IS_PRODUCTION=false`; 12 variabel lain `sync: false` tanpa nilai; tanpa `PORT` | Sesuai. B:render "satu web service Docker gratis…", "nilai tetap…", "variabel lain semuanya sync: false…"; YAML juga diurai PyYAML tanpa galat (A) | Lulus |
| BB-RND-13 | Deploy | PORT dari Render & konfigurasi production sah | env `render.yaml` + ENV image + `PORT=10000` + `PUBLIC_URL` dari `RENDER_EXTERNAL_URL` | `loadConfig` | port 10000, MySQL port 4000 dengan TLS, PUBLIC_URL `https://naravisi.onrender.com` | Sesuai. B:render "env render.yaml + ENV image + PORT & alamat dari Render → konfigurasi production sah…" | Lulus |
| BB-RND-14 | RNF (512 MB) | Pengaturan hemat memori image | Dockerfile, start.sh | baca & periksa | `NODE_OPTIONS --max-old-space-size ≤ 128` (diperketat untuk Back4app, 5.6), `MALLOC_ARENA_MAX=2`, BLIP mati bawaan, uvicorn `--workers 1` di 127.0.0.1 | Sesuai. B:render "image: NODE_OPTIONS membatasi heap V8…", "start.sh: uvicorn satu worker…" | Lulus |
| BB-RND-15 | RNF (512 MB) | RAM < 450 MB saat idle & selama 1 deskripsi Gemini | BLIP mati; gambar `img-0001.jpg` | `node scripts/ukur-ram-server.mjs --lokal` | idle & puncak < 450 MB | A (30 Nov 2026, proses Windows dengan pengaturan image): idle **154 MB**, puncak deskripsi **167 MB**, HTTP 201 Gemini (`LAMPIRAN/pemeriksaan-render/ukur-ram-lokal.txt`). **`docker stats` di kontainer Linux [BELUM DIUJI]** (Docker tidak terpasang) | Lulus (lokal) |

### 5.6 Back4app Containers sebagai jalur utama (256 MB, `*.b4a.run`, PORT 8080)

Render kini meminta kartu kredit dan Hugging Face Spaces Docker butuh PRO, jadi server online pindah ke Back4app
Containers Free (0.25 CPU, 256 MB RAM, tanpa kartu). Domain hosting yang bisa tidur sekarang satu konstanta
`DOMAIN_SERVER_TIDUR` di `extension/shared/config.js` (`b4a.run`, `onrender.com`, `hf.space`, `azurecontainerapps.io`).

| ID Uji | Kebutuhan | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-B4A-01 | RNF-12 | Pengenalan domain Back4app (EP) + daftar satu konstanta | `naravisi-abc123.b4a.run`, `NARAVISI-ABC123.B4A.RUN:443`, `a.b.b4a.run`, `b4a.run`; bukan: `b4a.run.jahat.example`, `bukanb4a.run`, `b4a.running.id`, `b4a.app`, `back4app.com` | `isServerTidurHost`, `DOMAIN_SERVER_TIDUR` | empat pertama dikenali, lima lainnya tidak; daftar berisi 4 domain dan beku (`Object.isFrozen`) | Sesuai. U:api "Back4app: daftar domain server-tidur satu konstanta…", "Back4app: *.b4a.run dikenali…" | Lulus |
| BB-B4A-02 | RNF-12 | Kontainer Back4app sedang dinyalakan → coba ulang → sukses | `/health` 502 lalu ok; POST pertama HTML 200 lalu JSON 201 | POST `/descriptions` | "Server sedang dinyalakan, tunggu sebentar" dibacakan **sekali**; POST diulang; deskripsi berhasil | Sesuai. U:api "Back4app: 502 lalu HTML saat kontainer bangun…" | Lulus |
| BB-B4A-03 | RNF-06 | Habis waktu pada `*.b4a.run` (batas diperkecil) | selalu 503 | `apiFetch('/me')` | `SERVER_STARTING` "…(naravisi-abc123.b4a.run) belum menyala setelah N detik", bisa dicoba lagi | Sesuai. U:api "Back4app: habis waktu → SERVER_STARTING menyebut host b4a.run…" | Lulus |
| BB-B4A-04 | RF-09 | Membangunkan Back4app sebelum endpoint berat (BVA 10 menit) | kontak terakhir 11 menit lalu | POST `/descriptions` (`bangunkan`) | `GET /health` dulu lalu POST, tanpa pesan bila sehat | Sesuai. U:api "Back4app: bangunkan → /health dulu bila kontak terakhir > 10 menit" | Lulus |
| BB-B4A-05 | Deploy | PORT=8080 dari Back4app & konfigurasi production sah | ENV image + variabel deploy + `PORT=8080` + `PUBLIC_URL=https://naravisi-abc123.b4a.run` | `loadConfig`; baca `start.sh` | port 8080, PUBLIC_URL b4a.run, TLS ke TiDB; `start.sh` memakai `${PORT:-7860}` (tanpa angka tetap) | Sesuai. B:render "PORT=8080 dari Back4app menimpa ENV image…", "start.sh: backend memakai PORT dari lingkungan…" | Lulus |
| BB-B4A-06 | Deploy | `/Dockerfile` (Root = `/` di Back4app) sama dengan image utama | `Dockerfile`, `deploy/huggingface/Dockerfile` | bandingkan | isi identik (abaikan CR); `EXPOSE` memuat 8080 | Sesuai. B:render "/Dockerfile (Root = / di Back4app) identik…" | Lulus |
| BB-B4A-07 | RNF (256 MB) | RAM < 230 MB (90% dari 256 MB) dengan heap Node 128 MB | BLIP mati; `NODE_OPTIONS=--max-old-space-size=128`; gambar `img-0001.jpg` | `node scripts/ukur-ram-server.mjs --lokal` (2×) | idle & puncak < 230 MB | A (30 Nov 2026, proses Windows dengan pengaturan image): idle **154 MB**, puncak selama permintaan deskripsi **167 MB** (kedua pengukuran sama). Permintaan Gemini berakhir 504 `AI_TIMEOUT` ±25,6 dtk karena Gemini tidak menjawab saat itu, jadi pemrosesan jawaban sukses belum terukur (`LAMPIRAN/pemeriksaan-back4app/`). Kontainer & dasbor Back4app **[BELUM DIUJI]** | Lulus (lokal, RAM) |

### 5.7 Tahan kuota AI habis & uji asap server (1 Desember 2026)

Kuota Gemini gratis sangat kecil (±5 permintaan/menit, ±20/hari per model). Server kini membedakan 429
(`RESOURCE_EXHAUSTED`, kuota) dari 504/timeout (Google lambat), mengistirahatkan penyedia yang kuotanya habis, dan
menyimpan cache deskripsi per hash gambar. Semua hasil di tabel ini berasal dari tes otomatis yang dijalankan
1 Desember 2026, kecuali BB-ASAP-02 (uji asap terhadap server **lokal**) dan BB-KUO-21/22 (1 permintaan nyata per
model ke Gemini API). BB-KUO-14..22 ditambahkan pada Langkah 2b (beberapa model Gemini berurutan, `GEMINI_MODELS`).

| ID Uji | Kebutuhan | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-KUO-01 | PF-13 | Gemini 429 → langsung OpenRouter; Gemini istirahat lalu pulih | Gemini: 429 `RESOURCE_EXHAUSTED` + `retryDelay: 37s`; OpenRouter sukses; jam palsu | 3× `describe`; jam +38 dtk sebelum yang ke-3 | ke-1: OpenRouter, `fallback_reason=MODEL_BUSY`; ke-2: Gemini **tidak** dipanggil (tetap 1×), `/health` gemini `istirahat` 37 dtk; ke-3: Gemini dipanggil lagi | Sesuai. P:test_kuota "test_429_lompat_ke_openrouter_lalu_gemini_istirahat" | Lulus |
| BB-KUO-02 | PF-13 | Lama istirahat (EP + BVA) | `retryDelay` 37s / 2.5s; tanpa petunjuk; pesan "Please retry in 12.3s"; kuota harian (`…PerDay…`) pada 12.00 UTC | `retry_after_from_gemini` | 37 / 2,5 / 60 / 12,3 dtk; harian = sampai tengah malam Pasifik (20 jam + 5 dtk) | Sesuai. P:test_kuota "test_retry_info_dipakai", "test_tanpa_petunjuk_60_detik", "test_pesan_please_retry_in", "test_kuota_harian_sampai_tengah_malam_pasifik" | Lulus |
| BB-KUO-03 | PF-13 | 504 bukan kuota (EP) | Gemini 504 `DEADLINE_EXCEEDED`, OpenRouter sukses; lalu tanpa OpenRouter | `describe` / POST `/caption` | `MODEL_TIMEOUT`, Gemini dipanggil 1× (tidak diulang), **tidak** diistirahatkan; tanpa cadangan → HTTP 504 | Sesuai. P:test_kuota "test_504_bukan_kuota", "test_504_tanpa_cadangan_http_504" | Lulus |
| BB-KUO-04 | PF-13 | 429 tanpa OpenRouter | `CAPTION_CHAIN=gemini,openrouter`, kunci OpenRouter kosong | 2× POST `/caption` | keduanya 429 `MODEL_BUSY`; Gemini hanya dipanggil 1×; OpenRouter `tanpa_kunci` | Sesuai. P:test_kuota "test_429_tanpa_openrouter_model_busy_dan_tanpa_panggilan_ulang" | Lulus |
| BB-KUO-05 | PF-13 | Semua penyedia cloud gagal | (a) Gemini 429 + OpenRouter 500; (b) keduanya 429 | POST `/caption`; 3× `describe` | (a) 429 `MODEL_BUSY` (bukan 503); (b) `MODEL_BUSY`, masing-masing dipanggil 1×, keduanya `istirahat` | Sesuai. P:test_kuota "test_429_lalu_openrouter_500_tetap_model_busy", "test_keduanya_429_keduanya_istirahat" | Lulus |
| BB-KUO-06 | PF-13 | Istirahat OpenRouter dari header | `Retry-After: 9`; `Retry-After: 15`; `X-RateLimit-Reset` (epoch ms, +42 dtk); tanpa header | `retry_after_from_headers`, OpenRouter 429 | 9 / 15 / 42 / 60 dtk | Sesuai. P:test_kuota "test_header_openrouter", "test_openrouter_429_membawa_retry_after", "test_header_tidak_lazim" (tanggal HTTP / teks → 60 dtk, `0` → 1 dtk) | Lulus |
| BB-KUO-07 | PF-13, RNF-10 | `/health` status penyedia tanpa rahasia | Gemini 429 (45s), OpenRouter sukses | POST `/caption`, GET `/health` | `providers`: gemini `istirahat`, openrouter `ready`; kunci Gemini/OpenRouter tidak muncul | Sesuai. P:test_kuota "test_health_status_istirahat_tanpa_rahasia" | Lulus |
| BB-KUO-08 | PF-13, RF-09 | Semua AI penuh → kuota pengguna kembali | ai-service menjawab 429 `MODEL_BUSY` | POST `/descriptions` | 503 `AI_BUSY` "…sedang penuh… Kuota Anda tidak terpakai…"; kuota terpakai 0; riwayat 0 | Sesuai. B:descriptionCache "ai-service 429 MODEL_BUSY → AI_BUSY 503…" | Lulus |
| BB-KUO-09 | PF-13 | Cache hit tidak memanggil AI | gambar PNG sama 3×; ke-3 saat AI penuh | POST `/descriptions` | ke-1 `cache:false`; ke-2 & ke-3 `cache:true`, teks sama, AI dipanggil 1×; kuota terpakai 2 setelah ke-2; riwayat 2 | Sesuai. B:descriptionCache "gambar sama → jawaban dari cache, AI tidak dipanggil lagi…" | Lulus |
| BB-KUO-10 | PF-13 | Bukan cache hit (EP) | gambar sama bahasa `en`; gambar yang sebelumnya gagal (AI_BUSY) | POST `/descriptions` | AI dipanggil lagi; kegagalan tidak disimpan di cache | Sesuai. B:descriptionCache "bahasa lain atau gambar lain → bukan cache hit", "kegagalan AI tidak di-cache…" | Lulus |
| BB-KUO-11 | PF-13, RNF-13 | Batas cache & privasi (BVA) | LRU 2 entri; TTL 1000 ms (t = 999 / 2000); `DESCRIPTION_CACHE_SIZE` kosong / `0` / `-1` | unit `createDescriptionCache`, `loadConfig` | entri terlama dibuang; masih ada di 999 ms, hilang di 2000 ms; bawaan 300, 0 = mati, −1 ditolak; kunci = 64 heksa + `:id` tanpa base64 gambar | Sesuai. B:descriptionCache "kunci = hash SHA-256…", "LRU…", "kedaluwarsa setelah TTL…", "config: DESCRIPTION_CACHE_SIZE…" | Lulus |
| BB-KUO-12 | PF-13, PF-05 | Extension saat AI cloud penuh | backend `AI_BUSY`; detektor lokal palsu "2 orang, 1 sepeda" | Alt+Shift+K → pilih gambar 4 → Enter | status & suara: "Layanan AI sedang penuh. Saya bacakan hasil pengenalan di perangkat Anda. Deskripsi sederhana (tanpa AI): … Kuota Anda tidak terpakai."; kuota & riwayat tidak berubah | Sesuai. E "PF-13: AI cloud penuh (AI_BUSY) → …" | Lulus |
| BB-KUO-13 | PF-13 | `/health` backend memuat statistik cache | setelah cache hit | GET `/api/v1/health` | `cache.aktif` true, `hit` ≥ 1; tanpa teks deskripsi/JWT secret | Sesuai. B:descriptionCache "/health memuat statistik cache tanpa isi deskripsi" | Lulus |
| BB-KUO-14 | PF-13 | Konfigurasi `GEMINI_MODELS` (EP) | `" gemini-3.5-flash-lite, models/gemini-3.1-flash-lite ,gemini-3.5-flash-lite,, "`; `GEMINI_MODELS` + `GEMINI_MODEL=lama`; hanya `GEMINI_MODEL`; production hanya `GEMINI_MODELS` / keduanya kosong | `parse_models`, `load_settings`, `production_problems`, `build_service` | urutan dipertahankan, awalan `models/` & duplikat dibuang; `GEMINI_MODELS` menang; `GEMINI_MODEL` lama tetap jalan; production sah, kosong ditolak; satu mata rantai per model | Sesuai. P:test_model_gemini kelas `TestKonfigurasiModel` (5 tes) | Lulus |
| BB-KUO-15 | PF-13 | Model 1 429 → model 2 sukses; model 1 istirahat sendiri | model 1: 429 `retryDelay 37s`; model 2 sukses; jam palsu | 3× `describe` (jam +38 dtk sebelum ke-3) | ke-1: model 2, `MODEL_BUSY`; ke-2: hanya model 2 dipanggil; `/health` model 1 `istirahat`, model 2 `ready`; ke-3: model 1 lagi | Sesuai. P:test_model_gemini "test_model1_429_model2_sukses_lalu_model1_istirahat" | Lulus |
| BB-KUO-16 | PF-13 | Kuota **harian** model 1 habis (BVA 60 dtk vs 24 jam) | 429 `…PerDayPerProjectPerModel…` pada model 1 | `describe`, `/health` | model 2 dipakai; istirahat model 1 > 60 dtk dan ≤ 24 jam + 5 dtk (sampai tengah malam Pasifik) | Sesuai. P:test_model_gemini "test_kuota_harian_model1_model2_tetap_dipakai" | Lulus |
| BB-KUO-17 | PF-13 | Semua model Gemini 429 → OpenRouter | 2 model 429, OpenRouter sukses | 2× `describe` | OpenRouter menjawab (`MODEL_BUSY`); permintaan ke-2 tidak memanggil model Gemini mana pun | Sesuai. P:test_model_gemini "test_semua_gemini_429_lalu_openrouter" | Lulus |
| BB-KUO-18 | PF-13, RF-09 | Semua penyedia gagal → hasil lokal + kuota kembali | 2 model 429 + OpenRouter 429 | POST `/caption` | 429 `MODEL_BUSY` → backend `AI_BUSY` + kuota kembali (BB-KUO-08) → extension hasil lokal (BB-KUO-12) | Sesuai. P:test_model_gemini "test_semua_gagal_model_busy" | Lulus |
| BB-KUO-19 | PF-13, RNF-10 | `/health` per model tanpa rahasia | model 1 429 (45s) | POST `/caption`, GET `/health` | dua entri `gemini` dengan `model` masing-masing: `istirahat` / `ready`; kunci tidak muncul | Sesuai. P:test_model_gemini "test_health_per_model_tanpa_rahasia" | Lulus |
| BB-KUO-20 | PF-13, RF-10 | Gemma = mode teks + validasi | `gemma-4-31b-it`: JSON dalam ```` ```json ````; teks biasa; `jenis` "lukisan"; jawaban kosong; model Gemini yang menolak JSON mode (400); Gemma paling akhir | `describe_structured`, rantai 3 model | tanpa `response_schema`/`system_instruction`, aturan di prompt; JSON diurai; bukan JSON → `lainnya`/`rendah`; jenis asing → `lainnya`; kosong → `MODEL_BAD_OUTPUT`; 400 → beralih sekali ke mode teks; Gemma dipakai setelah 2 model 429 | Sesuai. P:test_model_gemini kelas `TestGemmaModeTeks` (5 tes) | Lulus |
| BB-KUO-21 | PF-13 | Uji nyata Flash-Lite (1 permintaan per model) | `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`; gambar `img-0001.jpg` (infografis Sumpah Pemuda); batas 60 dtk | skrip uji nyata (kunci tidak dicetak) | deskripsi valid berbahasa Indonesia, jenis benar | 1 Des 2026: keduanya LULUS, JSON mode, jenis `infografis`, keyakinan `tinggi`; 4.193 ms dan 7.207 ms. `LAMPIRAN/uji-online/uji-model-gemini-2026-12-01.txt` | Lulus |
| BB-KUO-22 | PF-13 | Uji nyata Gemma 4 31B (1 permintaan) | `gemma-4-31b-it`, mode teks, gambar & batas waktu sama | idem | deskripsi valid dalam 60 dtk | 1 Des 2026: **tidak menjawab dalam 60 dtk** (`MODEL_TIMEOUT`, 59.682 ms). Dukungan gambar belum terbukti; tidak diulang karena batas 1 permintaan. Gemma tidak dimasukkan ke `GEMINI_MODELS` yang disarankan | **Gagal** |
| BB-ASAP-01 | RNF-07 | HSTS hanya untuk HTTPS | `X-Forwarded-Proto: https` / tanpa header | GET `/api/v1/health` (Express) | HSTS `max-age=15552000` hanya pada HTTPS; `nosniff`, `no-referrer`, tanpa `X-Powered-By` | Sesuai. B:production "HSTS hanya bila X-Forwarded-Proto: https…" | Lulus |
| BB-ASAP-02 | Deploy | Skrip uji asap lengkap terhadap server **lokal** | backend Express + ai-service `CAPTION_CHAIN=mock`, SQLite, `http://localhost:3999` | `node scripts/uji-asap-server.mjs --url http://localhost:3999 --out …` | semua LULUS; HTTPS/HSTS dilewati (alamat http) | 1 Des 2026 08.33 WITA: semua LULUS (health 123 ms pertama, berikutnya median 8 ms; CORS GET & preflight ditolak; rate limit 429; deskripsi mock 201; akun uji terhapus). `LAMPIRAN/uji-online/uji-asap-lokal-2026-12-01.txt`. Server online: Back4app DP-17 (Gagal, 2 temuan), ngrok DP-23 (Lulus) | Lulus (lokal) |

### 5.8 Di belakang reverse proxy: HSTS & batas login gagal (1 Desember 2026)

Perbaikan atas temuan uji asap **nyata** Back4app (DP-19, DP-20, bagian 6). Tes memakai adaptor Express asli
(`backend/test/proxy.test.js`) dan proxy HTTPS tiruan di laptop.

| ID Uji | Kebutuhan | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-PRX-01 | RNF-07 | HSTS production selalu (EP: X-Forwarded-Proto tidak ada / `http` / `https`) | `APP_ENV=production`, `PUBLIC_URL=https://naravisi.example` | GET `/api/v1/health` | `Strict-Transport-Security: max-age=15552000; includeSubDomains` pada ketiganya | Sesuai. B:proxy "production + PUBLIC_URL https:// → HSTS di setiap respons…" | Lulus |
| BB-PRX-02 | RNF-07 | HSTS dari proxy tepercaya vs klien langsung | development; `TRUST_PROXY=1` + `X-Forwarded-Proto: https`; tanpa header; `TRUST_PROXY=0` + header palsu | GET `/api/v1/health` | HSTS hanya pada yang pertama; nosniff, no-referrer, tanpa X-Powered-By | Sesuai. B:proxy "development + TRUST_PROXY=1…", "tanpa proxy tepercaya…" | Lulus |
| BB-PRX-03 | RNF-09 | `TRUST_PROXY` (EP/BVA) | kosong di production / development; `2`; `0`; `true` | `loadConfig` | 1 / 0 / 2 / 0 / ditolak (bukan `true` mentah) | Sesuai. B:proxy "TRUST_PROXY: kosong di production = 1 hop…" | Lulus |
| BB-PRX-04 | RNF-09 | Lewat proxy 1 hop, IP klien sama (BVA 10/11) | `X-Forwarded-For: 198.51.100.7`, sandi salah | 11× POST `/auth/login` | ke-1..10 → 401, ke-11 → 429 `TOO_MANY_ATTEMPTS` | Sesuai. B:proxy "lewat proxy 1 hop: login salah ke-11…" | Lulus |
| BB-PRX-05 | RNF-09 | IP berganti tiap permintaan (proxy berlapis / X-Forwarded-For palsu) (BVA 20/21) | `X-Forwarded-For: 203.0.113.<n>` berbeda tiap kali | POST `/auth/login` sampai 429 | batas per IP tidak tercapai; 429 tepat pada percobaan ke-21 (batas per akun); sandi benar dari IP lain juga 429 sampai 15 menit lewat, lalu 200 | Sesuai. B:proxy "IP berganti tiap permintaan…" | Lulus |
| BB-PRX-06 | RNF-09 | Tanpa proxy: X-Forwarded-For palsu diabaikan | `TRUST_PROXY=0`, XFF berganti | 11× login salah | ke-11 → 429 | Sesuai. B:proxy "tanpa proxy (TRUST_PROXY=0)…" | Lulus |
| BB-PRX-07 | RNF-09, RNF-13 | Reset penghitung & privasi kunci | 9 salah → sandi benar → 10 salah; `kunciAkun("rina@contoh.id")` | login | sandi benar mereset kedua penghitung (10 salah berikutnya masih 401); kunci = 64 heksa tanpa email | Sesuai. B:proxy "sandi benar mereset kedua penghitung…" | Lulus |
| BB-PRX-08 | Deploy | Uji asap lewat proxy HTTPS tiruan **1 hop** (seperti ngrok) | proxy Node HTTPS (sertifikat uji sementara) → backend development `TRUST_PROXY=1` + ai-service mock | `node scripts/uji-asap-server.mjs --url https://127.0.0.1:8443` | semua LULUS; HSTS ada; 429 pada percobaan ke-11 | 1 Des 2026 09.43 WITA: semua LULUS; `max-age=15552000; includeSubDomains`; 429 ke-11 ("batas per IP bekerja"). `LAMPIRAN/uji-online/uji-asap-proxy-1hop-2026-12-01.txt` | Lulus (lokal) |
| BB-PRX-09 | Deploy | Reproduksi proxy **berlapis** (dugaan Back4app): hop dalam menambah IP yang berganti & meneruskan `X-Forwarded-Proto: http` | idem, mode `berlapis`, backend **development** | idem | rate limit tetap 429 (oleh batas per akun, ke-21); HSTS tidak ada karena development tanpa `PUBLIC_URL` production (mereproduksi temuan a; di production jalur BB-PRX-01 yang berlaku) | 1 Des 2026: 429 pada percobaan ke-21 ("yang menahan batas per AKUN"); HSTS TIDAK ADA (sesuai dugaan, reproduksi). `LAMPIRAN/uji-online/uji-asap-proxy-berlapis-2026-12-01.txt` | Lulus (reproduksi) |

### 5.9 Chrome Web Store 1.2.2 & deploy Vercel (5 Desember 2026)

Perbaikan atas penolakan Chrome Web Store (TB-08) dan persiapan server 24 jam di Vercel + TiDB Cloud Starter.
Semua kasus di bawah dijalankan agen di laptop (tes otomatis atau peniru Vercel lokal `npm run vercel:lokal` dengan
Gemini tiruan); deploy Vercel sungguhan ada di bagian 6 (DP-24..DP-29). Bukti audit: `LAMPIRAN/audit-remote-code-1.2.2.md`.
Kode uji: A = `e2e/unit/*.test.mjs`, E = `e2e/run.mjs`, C = `e2e/tanpa-cdn.mjs`, B = `backend/test/*.test.js`.

**5.9.1 Kode jarak jauh (remote code)**

| ID Uji | Kebutuhan | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-RC-01 | CWS (MV3) | Audit mereproduksi penolakan 1.2.1 | `dist/naravisi-extension-1.2.1-edge.zip` | `node scripts/audit-remote-code.mjs <zip>` | GAGAL dengan URL KODE jsdelivr | 5 Des 2026: GAGAL, 4 KODE (worker/inti/bahasa Tesseract, ORT di Transformers.js) — sesuai penolakan | Lulus |
| BB-RC-02 | CWS (MV3) | Folder `extension/` setelah tambalan | `npm run vendor` | `node scripts/audit-remote-code.mjs extension` | BERSIH, KODE 0, tidak ada URL tak dikenal | 5 Des 2026: BERSIH, 16 URL (DATA 3, DOKUMEN 7, NAMESPACE 2, CONTOH 4) | Lulus |
| BB-RC-03 | CWS (MV3) | Tambalan vendor tepat & idempoten | bundel asli Tesseract 7.0.0, Transformers.js 4.3.2 | A:tambal-vendor (5 tes) | 4 pola diganti persis; dijalankan ulang tidak berubah; pola berubah / CDN tersisa → galat | Sesuai, 5/5 lulus | Lulus |
| BB-RC-04 | CWS (MV3) | Aturan audit (EP) | URL tak dikenal; `import()`/`importScripts` jarak jauh; `eval` di kode sendiri; `key` di paket toko | A:audit-remote-code (7 tes) | masing-masing GAGAL; URL data/dokumen/contoh lolos | Sesuai, 7/7 lulus | Lulus |
| BB-RC-05 | CWS (MV3) | Build dibatalkan bila ada kode jarak jauh | paket dengan URL CDN | A:paket-extension | ZIP dihapus, keluar 1; paket bersih mencetak "Audit : kode jarak jauh BERSIH" | Sesuai | Lulus |
| BB-RC-06 | PF-05, PF-06, PF-10 | Fitur di perangkat dengan CDN diblokir (folder) | resolver Chromium `MAP * ~NOTFOUND` kecuali huggingface/hf.co/localhost | C (folder) | OCR, deteksi benda, Florence-2 jalan; net-log: 0 permintaan CDN | 5 Des 2026: 5/5 lulus; extension hanya ke huggingface.co×141, us.aws.cdn.hf.co×24 | Lulus |
| BB-RC-07 | CWS (MV3) | ZIP toko & ZIP rilis 1.2.2 | `--api https://proyek-naravisi.vercel.app`, `--toko` / `--key` | build + `audit-remote-code --toko` | BERSIH; toko tanpa `key`; CSP hanya 'self' + 'wasm-unsafe-eval'; versi 1.2.2 | 5 Des 2026: keduanya BERSIH (19 URL, KODE 0); toko tanpa `key`, rilis ber-`key` (ID `lmic…hme`) | Lulus |
| BB-RC-08 | PF-05, PF-06, PF-10 | Fitur di perangkat dengan CDN diblokir (ZIP toko) | `dist/naravisi-extension-1.2.2-edge.zip` | C `--zip` | sama dengan BB-RC-06 | 5 Des 2026: 5/5 lulus; Florence-2 WebGPU muat 75,8 dtk, inferensi 46,3 dtk; CDN 0 | Lulus |

**5.9.2 Persetujuan data (prominent disclosure)**

| ID Uji | Kebutuhan | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-PST-01 | RNF-13, PF-01 | Pemberitahuan data saat dipasang | profil Chromium baru | E "tab sambutan: pemberitahuan data…" | dibacakan pertama ("Sebelum mulai: gambar dan data Anda…"); 4 poin; formulir akun tersembunyi; axe 0 pelanggaran | Sesuai | Lulus |
| BB-PST-02 | RNF-13 | Setuju dengan keyboard | — | Tab → Enter | fokus di "Setuju dan lanjutkan"; tersimpan `status: setuju`; formulir akun tampil, fokus di judulnya; dibacakan "Persetujuan disimpan…"; Tab → Masuk → Email | Sesuai | Lulus |
| BB-PST-03 | RNF-13, RF-06 | Belum memilih → Alt+Shift+K | persetujuan dihapus, belum masuk | `handleScanCommand()` | `CONSENT_REQUIRED`; tab `#persetujuan` terbuka, fokus di judul; dibacakan | Sesuai | Lulus |
| BB-PST-04 | RNF-13, RF-06 | "Hanya fitur di perangkat" tanpa akun | belum masuk | klik Tolak → Alt+Shift+K di halaman berita | kartu mode lokal (axe lulus); panel terbuka tanpa akun | Sesuai | Lulus |
| BB-PST-05 | RNF-13, PF-05 | Tanpa persetujuan, gambar tidak dikirim | `status: tolak`, detektor tiruan lengkap | pilih gambar → Enter | AI server tidak dipanggil; kuota & riwayat tetap; dibacakan sekali "Gambar tidak dikirim ke server. Hasil pengenalan di perangkat: Deskripsi sederhana (tanpa AI): …" | Sesuai | Lulus |
| BB-PST-06 | RNF-13, PF-02 | Mode otomatis tanpa persetujuan | `autoDescribe: true`, `status: tolak` | `autoDescribePage(tab)` | tidak berjalan (`tanpa-persetujuan`) | Sesuai | Lulus |
| BB-PST-07 | RNF-13 | Pembaruan dari 1.2.1 & sakelar Pengaturan dengan NVDA | ZIP 1.2.1 terpasang → perbarui ke 1.2.2 | buka Chrome; Pengaturan → Data dan privasi → matikan/nyalakan | pemberitahuan tampil sekali; sakelar dibacakan; mematikan → hanya hasil di perangkat | [UJI MANUAL] | [UJI MANUAL] |
| BB-PST-08 | RF-23 | Label pembayaran Sandbox | server dengan Midtrans Sandbox | buka Premium | "Mode uji (Sandbox), tanpa uang sungguhan." dibacakan setelah nama tombol Beli | [UJI MANUAL] | [UJI MANUAL] |

**5.9.3 Batas ukuran permintaan (Vercel 4,5 MB)**

| ID Uji | Kebutuhan | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-BDY-01 | RF-09 (BVA) | Body tepat 4 MiB vs 4 MiB + 1 byte | kedua adaptor (Express & node:http) | B:batasNilai BVA-07b | ≤ batas diproses; > batas → 413 `IMAGE_TOO_LARGE` "Permintaan melebihi batas 4 MB…", tanpa ECONNRESET | Sesuai | Lulus |
| BB-BDY-02 | RF-09 (BVA) | Batas gambar 3 MB | `MAX_IMAGE_BYTES=5242880` (lama) / `1000000` | B:serverless | dipotong ke 3.000.000 / tetap 1.000.000 | Sesuai | Lulus |
| BB-BDY-03 | RF-09 | Aturan kompresi extension | encoder tiruan | A:kompres-gambar (6 tes) | mutu 0,9→0,6 dulu, lalu ukuran 75 %; tidak < 320 px; hasil terkecil walau ukuran JPEG tidak menurun; base64 + JSON < 4 MiB | Sesuai, 6/6 lulus | Lulus |
| BB-BDY-04 | RF-09 | GIF & PNG besar di browser | GIF 320×200; PNG derau 2400×1800 (12.982.673 B) | E "GIF → JPEG; PNG derau…" | keduanya JPEG ≤ 2,8 MB, sisi ≤ 1280 px | GIF → JPEG 1.236 B; PNG → JPEG ±0,87 MB | Lulus |
| BB-BDY-05 | Deploy | Batas platform Vercel | body 4,19 MB dan 4,6 MB | B:vercel (peniru Vercel) | 4,19 MB → 413 `IMAGE_TOO_LARGE` dari aplikasi; 4,6 MB → 413 `FUNCTION_PAYLOAD_TOO_LARGE` | Sesuai | Lulus |

**5.9.4 State serverless & AI langsung (mode direct)**

| ID Uji | Kebutuhan | Skenario | Data Uji | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-SLS-01 | RNF-09 | Batas login lintas instance (BVA 10/11) | dua handler `api/index.js`, satu DB | 11× login salah berselang A/B | ke-1..10 → 401, ke-11 → 429 `TOO_MANY_ATTEMPTS` | Sesuai (B:vercel) | Lulus |
| BB-SLS-02 | RNF-09, RNF-13 | Jendela waktu, lingkup, privasi kunci | jam tiruan | B:serverless | terkunci setelah max; lepas setelah jendela; lingkup akun & akun-ip terpisah; kunci 64 heksa tanpa email | Sesuai | Lulus |
| BB-SLS-03 | PF-13 | Cache deskripsi di DB lintas instance | gambar sama ke instance A lalu B | B:vercel | teks sama; Gemini dipanggil sekali | Sesuai | Lulus |
| BB-SLS-04 | PF-13 | Cache: TTL, pangkas, galat DB | maks 2 entri, TTL 5 dtk; DB rusak | B:serverless | entri terlama dibuang; kedaluwarsa = miss; galat DB = miss tanpa menggagalkan deskripsi | Sesuai | Lulus |
| BB-SLS-05 | PF-13 | Istirahat provider dibagi antar instance | 429 RetryInfo 40 dtk; 429 kuota harian | B:aiDirect | model berikutnya dipakai; instance lain tidak memanggil model yang istirahat; kuota harian → sampai tengah malam Pasifik; semua istirahat → `AI_BUSY` tanpa panggilan | Sesuai | Lulus |
| BB-SLS-06 | Deploy | Cold start tanpa migrasi & konfigurasi kurang | DB kosong; `APP_ENV=production` tidak lengkap | B:vercel | 503 `DB_BELUM_DIMIGRASI` dan **tidak ada tabel dibuat**; 503 `KONFIGURASI_BELUM_LENGKAP` tanpa nama/nilai variabel di respons; galat lain → 503 `SERVER_BELUM_SIAP` tanpa detail, permintaan berikutnya membangun ulang | Sesuai | Lulus |
| BB-SLS-07 | Deploy | `npm run db:migrate` | SQLite sementara; `--env <berkas>` | jalankan 2× | skema versi 3, paket Premium; kedua kali tidak menambah apa pun; `--env` **menggantikan** `backend/.env` | Sesuai. Saat uji ditemukan `--env` tertimpa `backend/.env` (koneksi lokal terpakai); diperbaiki sebelum commit | Lulus |
| BB-SLS-08 | RNF-07 | Konfigurasi Vercel | `VERCEL=1` | B:serverless, B:vercel | pool 3, tanpa migrasi saat start, AI direct, `TRUST_PROXY` 1, HSTS lewat `x-forwarded-proto`, CORS kedua ID extension diterima, origin asing ditolak | Sesuai | Lulus |
| BB-SLS-09 | RF-09, PF-04 | Rantai AI dari Node | Gemini tiruan | B:aiDirect (14 tes) | prompt & `SYSTEM_INSTRUCTION` sama persis dengan Python; filter keamanan → `AI_BLOCKED` tanpa cadangan; 503 diulang lalu OpenRouter; Gemma mode teks; batas waktu total; GIF → 415; kunci disamarkan; `/health` tanpa kunci | Sesuai, 14/14 | Lulus |
| BB-SLS-10 | Deploy | Uji asap di peniru Vercel | `npm run vercel:lokal -- --gemini-tiruan`, SQLite sementara | `node scripts/uji-asap-server.mjs --url http://127.0.0.1:3005` | semua LULUS | 5 Des 2026 19.01 WITA: semua lulus (platform Vercel terdeteksi, mode direct, CORS 2 ID, 413, `/admin/`, daftar/login/deskripsi, 429 ke-11, hapus akun) | Lulus (lokal) |

## 6. Uji di lingkungan deploy (diisi pemilik proyek)

Dijalankan setelah server online aktif (`docs/DEPLOY_GRATIS.md`). `<server>` = alamat server yang sedang dipakai:
Back4app (sementara) atau ngrok (server tetap, `lapped-observant-quirk.ngrok-free.dev`). Hasil hanya diisi dari log
di `LAMPIRAN/uji-online/` dan dari hasil uji manual yang dilaporkan pemilik proyek; sisanya **[BELUM DIUJI]**.
Screenshot disimpan di `docs/testing/LAMPIRAN/manual/deploy/` (daftar: `docs/testing/BUKTI_DEPLOY.md`).

**Status 1 Desember 2026:**

1. **09.35 WITA, Back4app** (`https://naravisi2-0njndehs.back4app`, alamat sementara ±60 menit): uji asap DP-17
   dijalankan pemilik proyek: semua langkah LULUS kecuali 2 GAGAL (DP-19 HSTS, DP-20 batas login). Berkas
   `LAMPIRAN/uji-online/uji-asap-back4app-2026-12-01.txt` berisi **ringkasan dari output terminal pengguna**, bukan
   keluaran mentah.
2. Perbaikan (commit `8a121ce`), diuji lewat proxy tiruan (bagian 5.8).
3. **10.33 WITA, ngrok + laptop** (`https://lapped-observant-quirk.ngrok-free.dev`): uji asap lengkap (DP-23) **semua
   LULUS**, termasuk HSTS (DP-21) dan 429 pada percobaan ke-11 (DP-22); deskripsi Gemini 5.739 ms. Bukti:
   `LAMPIRAN/uji-online/uji-asap-ngrok-2026-12-01.txt`.
4. Uji manual pemilik proyek di Chrome & Edge, Midtrans Sandbox, dan GitHub Pages: bagian 6.1. Jam uji manual tidak
   dicatat.

**Status 3 Desember 2026:** server ngrok dinyalakan dengan `scripts\start-online-ngrok.ps1` (semua komponen siap).
Pemilik proyek melaporkan pembayaran Sandbox → Premium, riwayat dengan URL halaman, pengaturan suara, Chrome & Edge,
akun penguji di DB asli, dan pengiriman ke Chrome Web Store (bagian 6.1). Jam uji tidak dicatat, kecuali yang terbaca
dari basis data/log. Pemeriksaan CORS oleh agen ±08.26 WITA menemukan TB-07 (`LAMPIRAN/uji-online/cek-cors-dan-langganan-2026-12-03.txt`).

Status "(sebagian)" = sebagian langkah sudah terbukti, sisanya belum; dihitung sebagai [BELUM DIUJI] di ringkasan.

| ID Uji | Skenario | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|
| DP-01 | Health server online | buka `https://<server>/api/v1/health` di browser | `"status":"ok"` dan `"ai":{"ok":true,…}` | 1 Des 2026 10.33 WITA, ngrok: lewat skrip uji asap (bukan browser) → 200, `status=ok`, `ai.ok=true`, provider gemini; respons pertama 372 ms, berikutnya median 115 ms; tanpa rahasia. Bukti: `LAMPIRAN/uji-online/uji-asap-ngrok-2026-12-01.txt`. Screenshot browser belum | Lulus |
| DP-02 | Beranda server | buka `https://<server>/` | halaman "Server NaraVisi berjalan" | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-03 | Server sepi / baru di-Redeploy → pesan & coba ulang | (a) jangan memakai server ≥ 30 menit (ping DP-15 mati), lalu Alt+Shift+K → Enter; (b) klik **Redeploy** di Back4app lalu segera Enter | bila kontainer sedang dinyalakan: "Server sedang dinyalakan, tunggu sebentar" terdengar sekali, lalu deskripsi muncul ≤ ±90 dtk; bila tidak tidur: deskripsi langsung. Catat mana yang terjadi & lama tunggu | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-04 | Daftar & login | pasang dari Edge Add-ons/ZIP, daftar akun baru, keluar, masuk | berhasil; baris baru di tabel `users` TiDB | 1 Des 2026, ngrok + laptop, Chrome (ZIP 1.2.1): daftar & login LULUS (BB-KOM-02); skrip uji asap: register 201, login 200. Basis data kini MySQL lokal (bukan TiDB); baris tabel `users` tidak diperiksa terpisah | Lulus |
| DP-05 | Deskripsi dengan AI asli | 3 gambar dari situs berita | deskripsi Gemini dibacakan; waktu dicatat | 1 Des 2026, ngrok: 1 gambar di Wikipedia dibacakan (BB-KOM-03, waktu tidak dicatat) + 1 deskripsi Gemini lewat skrip (gambar uji infografis, 201 dalam 5.739 ms). 3 gambar situs berita **[BELUM DIUJI]** | [BELUM DIUJI] (sebagian) |
| DP-06 | Data tetap setelah server dinyalakan ulang | Back4app → aplikasi `naravisi` → **Redeploy** | akun & riwayat masih ada (data di MySQL online, bukan disk server) | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-07 | Pembayaran Midtrans Sandbox + webhook | Premium → Beli → simulator QRIS → Cek status; dashboard Sandbox → Notification URL `https://<server>/api/v1/payments/notification` | status Premium; notifikasi diterima (HTTP 200) | Ngrok: Snap Sandbox Rp15.000 (BB-MID-02), simulasi bayar → **Premium, berlaku hingga 2026-12-30** (BB-MID-03/04; transaksi berhasil 1 Des 2026 10.56 & 11.09 WITA menurut DB, `LAMPIRAN/uji-online/cek-cors-dan-langganan-2026-12-03.txt`). Notifikasi webhook (HTTP 200 di dashboard Sandbox) **[BELUM DIUJI]** — tidak diketahui apakah status berubah lewat webhook atau tombol Cek status | [BELUM DIUJI] (sebagian) |
| DP-08 | Dashboard Admin & ringkasan | `https://<server>/admin/` → masuk Admin | kartu Ringkasan pemakaian sesuai jumlah pengguna/deskripsi uji | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-09 | CORS | DevTools → Network pada panggilan extension; dari situs lain jalankan `fetch('https://<server>/api/v1/plans')` di Console | extension: `Access-Control-Allow-Origin` = origin extension; situs lain: diblokir CORS | 1 Des 2026 10.33 WITA, ngrok: origin asing ditolak (GET & preflight tanpa ACAO) lewat skrip. 3 Des 2026 ±08.26 WITA (agen, `curl` dengan header `Origin`, bukan DevTools): origin ZIP `chrome-extension://lmiclm…hme` → `Access-Control-Allow-Origin` sama; origin asing → tanpa ACAO. Bukti: `LAMPIRAN/uji-online/uji-asap-ngrok-2026-12-01.txt`, `LAMPIRAN/uji-online/cek-cors-dan-langganan-2026-12-03.txt`. Origin Chrome Web Store: BB-CWS-03 | Lulus |
| DP-10 | ID Edge ditambahkan | setelah listing disetujui, tambah ID Edge ke `ALLOWED_ORIGINS`, ulangi DP-09 dengan versi toko | header ACAO muncul untuk ID Edge | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-11 | Dari HP dengan data seluler | matikan Wi-Fi HP, buka DP-01 | `"status":"ok"` | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-12 | Server ngrok end-to-end | server di laptop + ngrok (`scripts\start-online-ngrok.ps1`), extension memakai alamat ngrok, Enter pada gambar | deskripsi berhasil, tanpa halaman peringatan ngrok | 1 Des 2026, Chrome: Alt+Shift+K di Wikipedia → deskripsi dibacakan lewat server ngrok (BB-KOM-03); tidak ada halaman peringatan yang menghalangi. 3 Des 2026: server dinyalakan dengan `start-online-ngrok.ps1` (BB-SRV-01), deskripsi & riwayat berhasil (BB-RWY-01) | Lulus |
| DP-13 | Uji pengguna | jalankan `docs/testing/UJI_PENGGUNA.md` dengan ≥ 5 penguji | tabel rekap terisi | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-14 | RAM di Back4app (256 MB) | dasbor Back4app → **Metrics** (memori) saat idle dan setelah 3 deskripsi | keduanya < 230 MB; kontainer tidak restart karena kehabisan memori | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-15 | Ping menjaga server bangun (opsional, masa uji) | pasang ping `https://<server>/api/v1/health` tiap 10 menit; setelah ≥ 1 jam, Alt+Shift+K → Enter; lihat pemakaian di dasbor Back4app | deskripsi tanpa "Server sedang dinyalakan"; kontainer tidak diblokir karena jatah | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-17 | Uji asap otomatis server online (Back4app) | `node scripts/uji-asap-server.mjs --url https://<server> --out …` (1 kuota Gemini) | semua LULUS: HTTPS valid, HSTS, `nosniff`, CORS menolak origin asing, `/health` tanpa rahasia, daftar/login/deskripsi/hapus akun, rate limit 429; catat waktu respons pertama & berikutnya | 1 Des 2026 09.35 WITA, Back4app (ringkasan dari output terminal pengguna): semua LULUS kecuali HSTS (DP-19) & rate limit (DP-20). Bukti: `LAMPIRAN/uji-online/uji-asap-back4app-2026-12-01.txt`. Diuji ulang di ngrok: DP-23 Lulus | **Gagal** |
| DP-18 | Kuota Gemini habis di server online | isi `CAPTION_CHAIN=gemini,openrouter` + kunci OpenRouter; pakai sampai Gemini 429 (atau tunggu kuota harian habis); lihat `/health` | `gemini` `istirahat`, deskripsi tetap datang dari `openrouter`; tanpa OpenRouter: extension membacakan "Layanan AI sedang penuh…" + hasil lokal, kuota tidak berkurang | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-19 | HSTS di Back4app (temuan a) | DP-17 baris `Strict-Transport-Security` | header `Strict-Transport-Security` ada | 1 Des 2026 09.35 WITA: **TIDAK ADA**; pengalihan `http://` → `https://` 301 ada. Bukti: `LAMPIRAN/uji-online/uji-asap-back4app-2026-12-01.txt`. Diperbaiki (F13, BB-PRX-01); uji ulang online DP-21 Lulus | **Gagal** |
| DP-20 | Batas login gagal di Back4app (temuan b) | DP-17 baris rate limit (login salah berulang) | 429 `TOO_MANY_ATTEMPTS` setelah 10 kali salah | 1 Des 2026 09.35 WITA: selalu **401**, tidak pernah 429. Bukti: `LAMPIRAN/uji-online/uji-asap-back4app-2026-12-01.txt`. Diperbaiki (F1 revisi, BB-PRX-04/05); uji ulang online DP-22 Lulus | **Gagal** |
| DP-21 | Uji ulang HSTS di server online setelah perbaikan | jalankan server ngrok → `node scripts/uji-asap-server.mjs --url https://<server>` | `Strict-Transport-Security: max-age=15552000; includeSubDomains` | 1 Des 2026 10.33 WITA, ngrok: `Strict-Transport-Security: max-age=15552000; includeSubDomains`; `http://` → 307 ke https. Bukti: `LAMPIRAN/uji-online/uji-asap-ngrok-2026-12-01.txt` | Lulus |
| DP-22 | Uji ulang batas login gagal di server online | idem, baris rate limit | 429 pada percobaan ke-11 (batas per IP) — atau paling lambat ke-21 (batas per akun; berarti `TRUST_PROXY` perlu disesuaikan) | 1 Des 2026 10.33 WITA, ngrok: 429 `TOO_MANY_ATTEMPTS` pada **percobaan ke-11**; "IP klien terbaca benar di balik proxy" (`TRUST_PROXY=1`). Bukti: `LAMPIRAN/uji-online/uji-asap-ngrok-2026-12-01.txt` | Lulus |
| DP-23 | Uji asap lengkap server tetap ngrok | `node scripts/uji-asap-server.mjs --url https://lapped-observant-quirk.ngrok-free.dev --out …` (1 kuota Gemini) | semua LULUS (sama dengan DP-17) | 1 Des 2026 10.33 WITA: **semua lulus** (14 baris LULUS, 0 GAGAL): health 200 (pertama 372 ms, median 115 ms), HTTPS valid, HSTS, nosniff, `no-referrer`, tanpa `X-Powered-By`, CORS GET & preflight menolak origin asing, register 201 (234 ms), login 200 (192 ms), deskripsi Gemini 201 (5.739 ms, 1.822 karakter, bukan cadangan, bukan cache), 429 ke-11, hapus akun 200. Bukti: `LAMPIRAN/uji-online/uji-asap-ngrok-2026-12-01.txt` | Lulus |
| DP-16 | Cadangan Azure for Students | ikuti DEPLOY_GRATIS bagian 12 (Container Apps), ubah alamat API extension ke `*.azurecontainerapps.io`, Enter pada gambar | `/health` ok; deskripsi berhasil; saat skala dari 0: "Server sedang dinyalakan" sekali | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-24 | Deploy Vercel | impor repo GitHub di Vercel (Root `backend`, Framework Other), isi Environment Variables (`docs/DEPLOY_VERCEL.md`), Deploy | status **Ready**; `https://<proyek>.vercel.app/` menjawab | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-25 | Migrasi TiDB Cloud Starter | `npm run db:migrate -- --env .env.tidb` lalu `npm run db:penguji -- --env .env.tidb` | "Skema versi 3", paket Premium & Admin; akun penguji dibuat; koneksi TLS port 4000 | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-26 | `/health` Vercel | buka `https://<proyek>.vercel.app/api/v1/health` | 200, `ai.ok: true`, `mode: direct`, `blip: false`, `cache.penyimpanan: db` | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-27 | Uji asap Vercel (Gemini asli) | `node scripts/uji-asap-server.mjs --url https://<proyek>.vercel.app --out …` | semua LULUS, termasuk HSTS, CORS 2 ID, 413, 429 ke-11 | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-28 | Webhook Midtrans Sandbox ke Vercel | Notification URL `https://<proyek>.vercel.app/api/v1/payments/notification`; Beli → simulator | status Premium; notifikasi 200 | [BELUM DIUJI] | [BELUM DIUJI] |
| DP-29 | Chrome Web Store 1.2.2 | unggah ZIP `--toko` (alamat Vercel) → isi Privacy practices (`docs/CHROME_WEB_STORE.md`) → kirim | diterima (tidak ditolak karena kode jarak jauh) | [BELUM DIUJI] | [BELUM DIUJI] |

### 6.1 Kompatibilitas browser & uji manual (1 & 3 Desember 2026, dilaporkan pemilik proyek)

Lingkungan: laptop pemilik proyek (Windows 11), server ngrok + laptop (`lapped-observant-quirk.ngrok-free.dev`),
MySQL lokal (Laragon), Midtrans **SANDBOX**. Hasil diisi dari laporan pemilik proyek; jam tidak dicatat kecuali yang
terbaca dari basis data/log agen. Screenshot belum ada (`BUKTI_DEPLOY.md`).

| ID Uji | Kebutuhan | Skenario | Lingkungan | Langkah | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|---|---|
| BB-KOM-01 | Kompatibilitas (Chrome) | Pasang ZIP rilis 1.2.1 | Google Chrome | `chrome://extensions` → Developer mode → Load unpacked (isi ZIP) | terpasang tanpa galat; ID `lmiclmfijkhmammedbldehbpbbfmhhme` (sama dengan kunci rilis) | 1 Des 2026: terpasang, ID `lmiclmfijkhmammedbldehbpbbfmhhme`. 3 Des 2026: diuji ulang, LULUS | Lulus |
| BB-KOM-02 | RF-01, RF-02 (Chrome) | Daftar & login lewat server ngrok | Chrome + ngrok | Daftar akun baru → Masuk | akun dibuat, masuk berhasil, tanpa halaman peringatan ngrok | 1 Des 2026: daftar & login berhasil | Lulus |
| BB-KOM-03 | RF-08..RF-12 (Chrome) | Alt+Shift+K di Wikipedia → deskripsi dibacakan | Chrome + ngrok + Gemini | buka artikel Wikipedia → Alt+Shift+K → pilih gambar → Enter | deskripsi AI tampil & dibacakan suara | 1 Des 2026: deskripsi dibacakan suara | Lulus |
| BB-KOM-04 | RF-19 (Chrome) | Jenis suara "Google Bahasa Indonesia" / "Microsoft Andika" dipakai saat membacakan | Chrome/Edge, akun dengan jenis suara terbuka | Pengaturan → Jenis suara → "Google Bahasa Indonesia" / "Microsoft Andika" → `Alt+Shift+K` (atau `"deteksi"`) → Enter | pengumuman awal & deskripsi dibacakan dengan suara yang dipilih (`voiceschanged` + `chrome.storage.local`) | 1 Des 2026: suara pilihan dipakai. 3 Des 2026 (1.2.1): LULUS. v1.2.6 (10 Des 2026): perbaikan `voiceschanged` & pencocokan `voiceURI`/`voiceName` untuk pengumuman awal `Alt+Shift+K` / `"deteksi"` (`BB-SUA-02`) | Lulus |
| BB-KOM-05 | Kompatibilitas (Edge) | Pasang ZIP yang sama di Microsoft Edge | Microsoft Edge + ngrok | `edge://extensions` → Developer mode → Load unpacked → fungsi utama | terpasang; fungsi utama berjalan seperti di Chrome | 1 Des 2026: terpasang, fungsi utama jalan (rincian langkah tidak dicatat). 3 Des 2026: ZIP 1.2.1 (ID `lmiclmfijkhmammedbldehbpbbfmhhme`) diuji ulang di Chrome & Edge, LULUS | Lulus |
| BB-SRV-01 | Deploy | Menyalakan server tetap dengan skrip | laptop, `scripts\start-online-ngrok.ps1` | jalankan skrip | MySQL Laragon, ai-service, backend (`APP_ENV=production`, `TRUST_PROXY=1`), ngrok siap; alamat `https://lapped-observant-quirk.ngrok-free.dev` | 3 Des 2026: semua komponen siap (dilaporkan pemilik proyek; jam tidak dicatat) | Lulus |
| BB-RWY-01 | RF-13, RF-14 | Riwayat menyimpan deskripsi + URL halaman di server online | Chrome + ngrok | Alt+Shift+K di `id.wikipedia.org/wiki/Kucing` → Enter → popup → Riwayat | deskripsi tersimpan beserta alamat halaman | 3 Des 2026: riwayat berisi deskripsi + URL halaman (mis. `id.wikipedia.org/wiki/Kucing`) | Lulus |
| BB-MID-01 | RF-24 | Snap Midtrans Sandbox terbuka — percobaan pertama | Chrome + ngrok; `MIDTRANS_IS_PRODUCTION=false`, server key **Production** | Premium → Beli Premium Bulanan | Snap Sandbox terbuka Rp15.000 | 1 Des 2026: **tidak terbuka** karena server key Production dipakai terhadap Sandbox (temuan TB-03). Perilaku server yang diharapkan pada kondisi ini (502, transaksi `gagal`, tetap Gratis) kini diuji otomatis BB-25-13 | **Gagal** |
| BB-MID-02 | RF-24 | Snap Midtrans Sandbox terbuka — uji ulang | idem, server key diganti **Sandbox** | idem | Snap Sandbox terbuka Rp15.000 | 1 Des 2026: Snap Sandbox terbuka, Rp15.000 | Lulus |
| BB-MID-03 | RF-25, RF-26 | Simulasi bayar → status Premium | Snap Sandbox, simulator Sandbox (jenis tidak dicatat) | bayar di simulator Sandbox → Cek status | status Premium, "Berlaku hingga" +30 hari | Dilaporkan 3 Des 2026: simulasi bayar berhasil, status akun "Premium, berlaku hingga 2026-12-30". DB: transaksi berhasil 1 Des 2026 10.56 WITA & 11.09 WITA (dua akun berbeda), langganan 2026-12-01 s.d. 2026-12-30 (30 hari, inklusif). Bukti: `LAMPIRAN/uji-online/cek-cors-dan-langganan-2026-12-03.txt` | Lulus |
| BB-MID-04 | RF-24, RF-25, RF-26 | **Pembayaran Sandbox end-to-end** | Chrome + ZIP 1.2.1 + server ngrok production; server key **Sandbox** | masuk → Premium → Beli Premium Bulanan → Snap (Rp15.000) → simulator Sandbox → kembali → Cek status → Profil/Premium | Snap Sandbox Rp15.000; transaksi `berhasil`; Premium aktif 30 hari | Dilaporkan 3 Des 2026: Snap terbuka Rp15.000, simulasi bayar berhasil, "Premium, berlaku hingga 2026-12-30". Sebelumnya GAGAL (BB-MID-01, server key Production → TB-03). Transaksi & langganan di DB sesuai (`LAMPIRAN/uji-online/cek-cors-dan-langganan-2026-12-03.txt`). Kuota tanpa batas sesudah Premium tidak dilaporkan terpisah | Lulus |
| BB-PEN-01 | Rilis (Edge Add-ons) | Buat akun penguji reviewer — percobaan pertama | laptop, PowerShell; `PENGUJI_EMAIL`/`PENGUJI_PASSWORD` di `backend/.env` dan lewat `$env:` | `cd backend; npm run db:penguji` | akun penguji dibuat | 3 Des 2026: selalu "GAGAL: isi PENGUJI_EMAIL dengan email yang valid" walau email benar (temuan TB-05) | **Gagal** |
| BB-PEN-02 | Rilis (Edge Add-ons) | Buat akun penguji reviewer — uji ulang setelah perbaikan TB-05 | `backend/.env` asli pemilik proyek; DB dialihkan ke SQLite sementara (`DB_DRIVER=sqlite`) agar DB nyata tidak tersentuh | `npm run db:penguji` | "✔ Akun penguji … dibuat" | 3 Des 2026 (agen): akun dibuat dari nilai `.env` asli. Pembuatan di DB nyata tetap dijalankan pemilik proyek | Lulus |
| BB-PEN-03 | Rilis (Chrome Web Store / Edge Add-ons) | Buat akun penguji reviewer di **DB asli** | laptop, MySQL Laragon, setelah perbaikan `a24c558` | `cd backend; npm run db:penguji` | "✔ Akun penguji … dibuat" | 3 Des 2026: akun penguji `naravisi.reviewer@gmail.com` berhasil dibuat di DB asli (dilaporkan pemilik proyek) | Lulus |
| BB-PEN-04 | Rilis | `db:penguji` saat akun penguji **sudah ada** & `PENGUJI_PASSWORD` diganti | akun ada; sandi baru di `.env` | `npm run db:penguji` | sesuai rancangan: "sudah ada — tidak diubah"; sandi lama tetap | 3 Des 2026: akun tidak diubah, sandi baru di `.env` tidak berlaku (sesuai rancangan, tetapi membingungkan → temuan TB-06). Jalan keluar saat itu: akun dihapus lalu dibuat ulang. Sejak `b6a54cb`: `npm run db:penguji -- --reset-sandi` (BB-PKT-05) | Lulus |
| BB-WEB-01 | Situs informasi | GitHub Pages online | browser | buka <https://f78rif.github.io/naravisi/> + `privasi.html` | kedua halaman tampil | 1 Des 2026: online. 3 Des 2026: <https://f78rif.github.io/naravisi/> & <https://f78rif.github.io/naravisi/privasi.html> online | Lulus |
| BB-CWS-01 | Distribusi (Chrome Web Store) | Mengirim NaraVisi 1.2.1 ke Chrome Web Store | Chrome Web Store Developer Dashboard; ZIP `--toko` (tanpa `key`) | unggah paket → isi listing, privasi, distribusi, petunjuk pengujian (akun penguji) → kirim untuk ditinjau | item dibuat & berstatus menunggu peninjauan | 3 Des 2026: item ID `hnkmbjadckjfebebneacogbgeldiffkn` berstatus **"Menunggu peninjauan"**. Syarat yang ditemui: Verifikasi 2 Langkah akun Google, screenshot tepat 1280×800, gambar promo 440×280, "URL Resmi" butuh verifikasi Search Console (dikosongkan) | Lulus |
| BB-CWS-02 | Distribusi (Chrome Web Store) | Item terbit & dipasang dari toko | Chrome, tautan toko | Tambahkan ke Chrome → daftar/masuk → Alt+Shift+K → Enter | terpasang dengan ID `hnkm…ffkn`; fungsi utama jalan | [BELUM DIUJI] (1.2.1 ditolak 5 Des 2026, BB-CWS-04; menunggu 1.2.2, DP-29) | [BELUM DIUJI] |
| BB-CWS-03 | RNF-07 (CORS) | Server online mengizinkan origin Chrome Web Store | server ngrok yang sedang berjalan | `curl` GET `/api/v1/plans` dengan `Origin: chrome-extension://hnkmbjadckjfebebneacogbgeldiffkn` | `Access-Control-Allow-Origin` = origin itu | 3 Des 2026 ±08.26 WITA (agen): **tidak ada** `Access-Control-Allow-Origin` (origin ZIP mendapatkannya). Penyebab: `ALLOWED_ORIGINS` ditulis dua kali di `backend/.env`, baris terakhir hanya berisi ID ZIP (temuan TB-07). Bukti: `LAMPIRAN/uji-online/cek-cors-dan-langganan-2026-12-03.txt` | **Gagal** |
| BB-CWS-04 | Distribusi (Chrome Web Store) | Hasil peninjauan 1.2.1 | Chrome Web Store Developer Dashboard | baca hasil peninjauan | diterima | 5 Des 2026: **ditolak** — kode yang di-host jarak jauh pada item Manifest V3 (temuan TB-08). Diperbaiki di 1.2.2 (bagian 5.9.1); pengiriman ulang = DP-29 | Gagal |

### 6.2 Temuan uji nyata & status perbaikan

| ID | Temuan | Ditemukan oleh | Penyebab | Perbaikan | Status |
|---|---|---|---|---|---|
| TB-01 | HSTS tidak dikirim di Back4app | DP-19 | proxy dalam Back4app meneruskan `X-Forwarded-Proto: http` | production + `PUBLIC_URL` https selalu mengirim HSTS (commit `8a121ce`, WHITEBOX F13) | Diperbaiki; uji ulang online **Lulus** (DP-21) |
| TB-02 | Login salah tidak pernah 429 di Back4app | DP-20 | di balik proxy berlapis, IP klien berganti tiap permintaan sehingga kunci pembatas tidak pernah sama | `TRUST_PROXY` (bawaan production 1 hop) + batas kedua per akun dengan kunci hash (commit `8a121ce`, WHITEBOX F1 revisi) | Diperbaiki; uji ulang online **Lulus** (DP-22, 429 ke-11) |
| TB-03 | Snap Midtrans tidak terbuka | BB-MID-01 | server key **Production** dipakai, padahal server memakai endpoint Sandbox (`MIDTRANS_IS_PRODUCTION=false`); Midtrans menolak kunci | konfigurasi: server key diganti kunci **Sandbox** (`SB-Mid-server-…`). Tes otomatis jalur kegagalan Snap ditambahkan (BB-25-13, WHITEBOX F14). Kode tidak diubah | Diperbaiki (konfigurasi); uji ulang **Lulus** (BB-MID-02) |
| TB-04 | Pilihan jenis suara tidak berlaku bila tidak klik **Simpan** | BB-KOM-04 | sesuai rancangan: pengaturan akun baru dikirim ke server saat Simpan | 1.2.2 (commit `17dead4`): jenis suara tersimpan otomatis saat dipilih (PUT sebagian, jeda 300 ms) dan dibacakan "Pengaturan disimpan."; tombol Simpan tetap ada. Tes e2e BB-SUA-01 | Diperbaiki (otomatis **Lulus**); uji manual 1.2.2 [BELUM DIUJI] |
| TB-05 | `npm run db:penguji` selalu menolak email penguji yang benar | BB-PEN-01 | regex validasi di `scripts/seed-penguji.js` tertulis `/^[^s@]+@[^s@]+.[^s@]+$/`: backslash hilang sehingga `[^s@]` melarang **huruf s** (bukan spasi). Setiap email berhuruf "s" (mis. `naravisi.reviewer@…`) ditolak. Tes lama memakai `penguji@uji.id` (tanpa "s") sehingga lolos. Nama variabel, `--env-file`, CRLF dan BOM `backend/.env` sudah diperiksa: bukan penyebab | skrip memakai `EMAIL_RE` dari `src/lib/validate.js` (sama dengan registrasi); nilai dibersihkan dari BOM/CR/spasi/kutip; kunci baris pertama `.env` ber-BOM tetap terbaca; pesan galat menampilkan email yang terbaca. Tes BB-PKT-04 | Diperbaiki; uji ulang **Lulus** (BB-PEN-02) |
| TB-06 | Sandi baru di `.env` tidak berlaku untuk akun penguji yang sudah ada | BB-PEN-04 | `db:penguji` sengaja idempoten: akun yang ada tidak diubah, termasuk sandinya; tidak ada cara resmi mengganti sandi selain menghapus akun | opsi eksplisit `npm run db:penguji -- --reset-sandi` (commit `b6a54cb`): hanya sandi, hanya akun peran pengguna; tanpa opsi tetap tidak mengubah dan pesannya menyebut opsi itu. Tes BB-PKT-05, dokumentasi `docs/EDGE_ADDONS.md` | Diperbaiki (otomatis **Lulus**); pemakaian di DB asli [BELUM DIUJI] |
| TB-07 | Server menolak CORS untuk ID Chrome Web Store walau ID itu sudah ditulis di `ALLOWED_ORIGINS` | BB-CWS-03 | `backend/.env` menulis `ALLOWED_ORIGINS` **dua kali** (baris 43: ID ZIP + ID toko; baris 47: ID ZIP saja). `node --env-file` memakai baris terakhir tanpa peringatan. `PUBLIC_URL` juga tertulis dua kali (baris 4 & 45) | kode (commit `189c6a4`): saat start server memperingatkan kunci ganda (nama & nomor baris saja) dan menampilkan origin CORS yang dipakai; tes BB-ENV-01. **Konfigurasi (pemilik proyek):** hapus baris `ALLOWED_ORIGINS` & `PUBLIC_URL` yang lama di `backend/.env`, pastikan satu baris memuat kedua ID, lalu nyalakan ulang server. `.env` tidak diubah agen | Kode diperbaiki; konfigurasi & uji ulang CORS **[BELUM DIUJI]** |
| TB-08 | Chrome Web Store menolak 1.2.1: kode yang di-host jarak jauh (MV3) | BB-CWS-04 | bundel pihak ketiga memuat alamat bawaan cdn.jsdelivr.net untuk worker/inti WASM/data bahasa Tesseract dan ORT di Transformers.js (dipakai bila jalur lokal tidak diisi) — audit menemukan 4 URL KODE | semua jalur diarahkan ke berkas paket; alamat CDN ditambal keluar dari bundel (`scripts/tambal-vendor.mjs`); `npm run audit:remote-code` otomatis di setiap build; uji e2e CDN diblokir (commit `6290c28`). Kepatuhan lain: persetujuan data, kebijakan privasi 1.2.2, label Sandbox (commit `25f655c`) | Diperbaiki (audit & e2e **Lulus**, BB-RC-01..08); pengiriman ulang [BELUM DIUJI] (DP-29) |

## 7. Ringkasan

Dihitung dari tabel di atas (bagian 3, 4, dan 5). Bagian 6 (lingkungan deploy) dihitung terpisah.

| Bagian | Jumlah kasus | Lulus | Gagal | [UJI MANUAL] (belum diuji) | Belum diuji (fitur belum ada) |
|---|---|---|---|---|---|
| RF-01..RF-30 | 120 | 116 | 0 | 4 | 0 |
| PF-01..PF-13 | 31 | 26 | 0 | 4 | 1 |
| Perbaikan bug & deploy (bagian 5, termasuk 5.5 Render, 5.6 Back4app, 5.7 tahan kuota habis, 5.8 proxy, 5.9 Chrome Web Store & Vercel) | 119 | 116 | 1 | 2 | 0 |
| **Total** | **270** | **258** | **1** | **10** | **1** |

Bagian 6 (uji nyata di server online, browser, dan layanan luar):

| Bagian | Jumlah kasus | Lulus | Gagal | [BELUM DIUJI] (termasuk "sebagian") |
|---|---|---|---|---|
| DP-01..DP-29 | 29 | 7 (DP-01, DP-04, DP-09, DP-12, DP-21, DP-22, DP-23) | 3 (DP-17, DP-19, DP-20 — Back4app, sudah diperbaiki) | 19 (2 di antaranya sebagian: DP-05, DP-07; DP-24..DP-29 Vercel & Chrome Web Store 1.2.2) |
| 6.1 kompatibilitas & uji manual | 20 | 15 | 4 (BB-MID-01, BB-PEN-01 — sudah diperbaiki; BB-CWS-03 — menunggu perbaikan konfigurasi; BB-CWS-04 — penolakan toko, diperbaiki di 1.2.2) | 1 (BB-CWS-02) |
| **Total bagian 6** | **49** | **22** | **7** | **20** |

**Seluruh dokumen (bagian 3–6): 319 kasus — 280 Lulus, 8 Gagal, 31 belum diuji** (10 [UJI MANUAL], 1 fitur belum ada,
20 di bagian 6). Lima dari enam kegagalan bagian 6 adalah temuan nyata yang sudah diperbaiki dan lulus saat diuji
ulang (bagian 6.2); BB-CWS-03 (TB-07) menunggu perbaikan `backend/.env` oleh pemilik proyek. Kegagalan BB-KUO-22
adalah batas layanan luar (Gemma).

- **Uji server online nyata:** Back4app (1 Des 2026 09.35 WITA) menemukan 2 kegagalan (DP-19 HSTS, DP-20 batas login).
  Keduanya diperbaiki, diuji lewat proxy tiruan (5.8), lalu **lulus** di server ngrok pukul 10.33 WITA (DP-21, DP-22,
  DP-23 semua lulus).
- **Uji manual 1 Des 2026:** Chrome & Edge memasang ZIP 1.2.1 yang sama (ID `lmiclm…hme`) dan fungsi utama jalan;
  Snap Midtrans Sandbox terbuka setelah server key Production diganti kunci Sandbox (TB-03); jenis suara baru dipakai
  setelah klik Simpan (TB-04, kini disimpan otomatis di 1.2.2).
- **3 Des 2026:** `npm run db:penguji` menolak email penguji yang benar (BB-PEN-01, temuan TB-05: regex tanpa backslash
  melarang huruf "s"). Diperbaiki, tes BB-PKT-04 ditambahkan, uji ulang dengan `.env` asli **lulus** (BB-PEN-02), akun
  penguji dibuat di DB asli (BB-PEN-03).
- **3 Des 2026, uji manual:** pembayaran Sandbox end-to-end **lulus** (Premium berlaku hingga 2026-12-30; transaksi di DB
  tercatat 1 Des 2026 10.56 & 11.09 WITA), riwayat dengan URL halaman, pengaturan suara, Chrome & Edge lulus; NaraVisi
  1.2.1 dikirim ke Chrome Web Store (menunggu peninjauan). Temuan baru: TB-06 (sandi penguji tidak bisa diganti →
  `--reset-sandi`) dan TB-07 (`ALLOWED_ORIGINS` ganda di `.env` → origin Chrome Web Store ditolak CORS).
- **5 Des 2026:** Chrome Web Store **menolak 1.2.1** karena kode yang di-host jarak jauh (BB-CWS-04, TB-08). Audit
  baru menemukan 4 URL KODE cdn.jsdelivr.net di bundel pihak ketiga; diperbaiki di 1.2.2 dan dibuktikan dengan audit
  ZIP + uji e2e CDN diblokir (5.9.1). Ditambahkan persetujuan data (5.9.2), batas body 4 MB (5.9.3), dan server
  serverless Vercel + TiDB (5.9.4); deploy Vercel nyata dan pengiriman ulang ke toko belum dijalankan (DP-24..DP-29).
  Tes otomatis 5 Des 2026: backend 322/322, ai-service 170/170 + 22 subtes, unit extension 125/125, e2e 142/142,
  uji tanpa CDN 5/5 (folder & ZIP toko).
- **Satu kasus gagal: BB-KUO-22** (uji nyata Gemma 4 31B habis waktu 60 dtk). Ini keterbatasan layanan luar, bukan
  kode NaraVisi; Gemma tidak dipakai di konfigurasi yang disarankan. Tes otomatis tidak ada yang gagal pada
  29 November 2026, 30 November 2026, 1 Desember 2026, maupun 3 Desember 2026 (backend 289/289, ai-service 170/170 +
  22 subtes, unit extension 107/107, e2e 139/139). Saat mengembangkan skenario e2e BB-KUO-12,
  dua percobaan pertama gagal karena **tes**-nya (teks panel dari skenario sebelumnya membuat penantian langsung
  selesai); skenario dipindah ke setelah "server mati", lalu lulus. Kode aplikasi tidak diubah karena kegagalan itu.
- 3 bug ditemukan & diperbaiki 30 November 2026 (B-01..B-03, bagian 5.1), masing-masing dengan tes yang mereproduksinya.
- 5 kasus bagian 5 (BB-DEP-16, BB-NG-03, BB-RND-15, BB-B4A-07, BB-ASAP-02) dibuktikan dengan uji asap/ukur agen di laptop, bukan tes
  otomatis; bagian yang butuh kontainer Linux (`docker build`/`docker stats`) / ngrok sungguhan ditandai [BELUM DIUJI]
  di kolom Hasil Aktual.
- 8 kasus **[UJI MANUAL]** menunggu penguji (NVDA, suara nyata, Chrome biasa, transaksi Sandbox kedaluwarsa, model AI asli).
  Setelah dijalankan, isi kolom Hasil Aktual dan ubah Status menjadi Lulus/Gagal, lalu perbarui tabel ini.
- **PF-12 & TTS (v1.2.6):** `BB-PF12-01` lulus otomatis (`e2e/unit/perintah-suara.test.mjs`); `BB-PF12-02`, `BB-PF12-03`, dan `BB-SUA-02` (pemilihan suara `Google Bahasa Indonesia` / `Microsoft Andika` dengan `voiceschanged` untuk pengumuman awal) menunggu uji manual dengan mikrofon & suara nyata. Kartu "AI di perangkat (cadangan offline)" dihapus dari UI Pengaturan pada v1.2.6.
- Tes nilai batas yang sebelumnya belum ada (BVA-01..BVA-10) ditambahkan di `backend/test/batasNilai.test.js` tanpa
  mengubah kode aplikasi; semuanya lulus pada percobaan pertama setelah perbaikan jalur field di tes itu sendiri
  (tes awalnya membaca `error.field`, padahal API menaruhnya di `error.details.field`).

Log: `docs/testing/LAMPIRAN/backend-test-coverage.log`, `ai-service-pytest.log`, `extension-unit.log`, `e2e.log`.
