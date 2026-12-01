# Panduan Uji Manual — NaraVisi

Panduan ini untuk semua kasus bertanda **[UJI MANUAL]** di `docs/testing/BLACKBOX_NaraVisi.md`. Kasus-kasus itu
tidak bisa dibuktikan oleh tes otomatis karena membutuhkan perangkat sungguhan: suara speaker, pembaca layar NVDA,
Google Chrome biasa, akun **Midtrans SANDBOX**, dan model AI asli. Bagian 8 berisi uji di lingkungan deploy (DP-01..DP-23).
Server tetap untuk penguji sejak 1 Desember 2026 = **laptop pengembang + ngrok**
(`https://lapped-observant-quirk.ngrok-free.dev`, MySQL lokal); Back4app Free hanya alamat sementara ±60 menit.
Bagian 10 berisi uji kompatibilitas Chrome & Edge dan hasil uji manual 1 Desember 2026.

Setelah setiap kasus selesai:
1. Isi kolom **Hasil Aktual** di `BLACKBOX_NaraVisi.md` dengan apa yang benar-benar terlihat/terdengar.
2. Ganti **Status** `[UJI MANUAL]` menjadi **Lulus** atau **Gagal**.
3. Simpan screenshot ke `docs/testing/LAMPIRAN/manual/` dengan nama yang disebut di tiap langkah (mis.
   `BB-25-11_1_snap.png`).
4. Perbarui tabel Ringkasan (bagian 7) di dokumen black box, lalu buat ulang versi Word:
   `python -I scripts/md_ke_docx.py docs/testing/BLACKBOX_NaraVisi.md docs/testing/BLACKBOX_NaraVisi.docx --landscape`.

Tips screenshot di Windows: **Win + Shift + S** (pilih area) lalu tempel di Paint dan simpan sebagai PNG. Untuk bukti
suara, rekam layar dengan **Win + Alt + R** (Xbox Game Bar, merekam suara sistem) dan simpan sebagai MP4.

## 0. Persiapan (sekali)

| # | Langkah | Hasil yang harus terlihat |
|---|---|---|
| 0.1 | Jalankan MySQL (Laragon). Di `backend/`: `npm run db:setup` lalu `npm start` | terminal: server berjalan di port 3000; `http://localhost:3000/api/v1/health` → `status: ok` |
| 0.2 | Di `ai-service/`: `.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --env-file .env` | log `Layanan AI siap: gemini-…` (lalu `Provider cadangan siap: BLIP …`) |
| 0.3 | Atau jalankan semuanya sekaligus: `powershell -ExecutionPolicy Bypass -File scripts\start-demo.ps1` | ketiga layanan menjawab `/health` |
| 0.4 | Chrome → `chrome://extensions` → aktifkan *Developer mode* → **Load unpacked** → folder `extension/`. Salin ID extension ke `ALLOWED_ORIGINS=chrome-extension://<ID>` di `backend/.env`, restart backend | kartu NaraVisi 1.2.1 tampil tanpa galat |
| 0.5 | Catat versi: Chrome (`chrome://version`), NVDA (menu NVDA → Bantuan → Tentang), Windows | tulis di bagian 1.1 dokumen black box |

Jangan pernah menampilkan isi `.env` di screenshot (kunci Gemini dan server key Midtrans).

Screenshot: `00_extensions.png` (halaman `chrome://extensions` dengan NaraVisi aktif), `00_health.png` (respons
`/api/v1/health`).

## 1. BB-08-02 & BB-12-02 — Memilih gambar dan suara dengan NVDA (RF-08, RF-12)

Persiapan: NVDA menyala, mouse tidak dipakai sama sekali, akun Gratis sudah masuk, speaker menyala.

| # | Langkah | Yang seharusnya terdengar / terjadi | Hasil (Y/T) | Screenshot / rekaman |
|---|---|---|---|---|
| 1 | Buka situs berita (mis. kompas.com), tekan **Alt+Shift+K** | NVDA: "NaraVisi, dialog" + "N gambar ditemukan" | | `BB-08-02_1_panel.png` (panel terbuka) |
| 2 | Tekan **panah bawah** dua kali | "Gambar 3 dari N · …" beserta keterangan | | `BB-08-02_2_pilih.png` (gambar ke-3 tersorot) |
| 3 | Tekan **Enter** | "Mendeskripsikan…", lalu suara NaraVisi membacakan deskripsi, tidak bertabrakan dengan NVDA | | rekaman `BB-12-02_3_suara.mp4` (10–20 dtk) |
| 4 | Tekan **Spasi**, lalu **Spasi** lagi | suara berhenti sejenak, lalu lanjut | | (ikut rekaman) |
| 5 | Tekan **R** | dibacakan ulang dari awal | | (ikut rekaman) |
| 6 | Tekan **S** | suara berhenti | | (ikut rekaman) |
| 7 | Tekan **Esc** | panel tertutup, fokus kembali ke halaman | | `BB-08-02_7_tutup.png` |
| 8 | Mode baca NVDA: Tab ke gambar yang tadi dideskripsikan | NVDA membacakan deskripsi sebagai teks alternatif | | `BB-12-02_8_alt.png` (NVDA Speech Viewer: menu NVDA → Alat → Penampil Ucapan) |

Lulus bila semua baris Y. Isi BB-08-02 dari baris 1, 2, 7; BB-12-02 dari baris 3–6, 8.

## 2. BB-10-06 — Kualitas & kecepatan model AI asli (RF-10, RNF-04)

Langkah lengkap ada di `docs/PENGUJIAN.md` bagian **M-01**. Ringkas:

1. Pastikan `/health` ai-service menyebut provider Gemini (`provider: gemini`).
2. Buka 3 situs berita, deskripsikan total **10 gambar** (Alt+Shift+K → pilih → Enter).
3. Untuk tiap gambar catat: situs, jenis gambar, deskripsi NaraVisi, waktu dari tekan Enter sampai suara mulai
   (pakai stopwatch HP), dan penilaian akurasi Y / Sebagian / T.

| # | Situs | Jenis gambar | Deskripsi NaraVisi | Waktu (dtk) | Akurat? |
|---|---|---|---|---|---|
| 1 | | | | | |
| 2 | | | | | |
| 3 | | | | | |
| 4 | | | | | |
| 5 | | | | | |
| 6 | | | | | |
| 7 | | | | | |
| 8 | | | | | |
| 9 | | | | | |
| 10 | | | | | |

Lulus bila ≥ 70% Y/Sebagian **dan** rata-rata waktu ≤ 5 dtk. Catatan jujur: evaluasi sebelumnya (`docs/PENGUJIAN.md`)
mencatat Gemini p50 ±10 dtk, jadi kriteria waktu kemungkinan **Gagal** dengan Gemini; tulis apa adanya.

Screenshot: `BB-10-06_<n>.png` untuk tiap gambar (panel dengan teks deskripsi terlihat).

## 3. BB-25-11 & BB-25-12 — Pembayaran Midtrans SANDBOX dengan simulator QRIS (RF-24..RF-26)

**Pembayaran diuji dengan Midtrans SANDBOX, bukan produksi. Tidak ada uang sungguhan yang ditagih.**

Persiapan:
1. Masuk ke `https://dashboard.sandbox.midtrans.com` (pastikan tulisan **Sandbox** di dashboard).
2. Settings → Access Keys → salin **Server Key Sandbox** ke `MIDTRANS_SERVER_KEY` di `backend/.env`
   (`MIDTRANS_IS_PRODUCTION=false`). Restart backend. Log harus menulis "Pembayaran: sandbox".
   **Jangan** memakai Server Key dari dashboard Production (`dashboard.midtrans.com`). Temuan 1 Des 2026 (TB-03):
   dengan kunci Production, Snap Sandbox menolak dan halaman pembayaran tidak terbuka (server menjawab "Gagal
   menghubungi layanan pembayaran", transaksi ditandai `gagal`). Kunci Sandbox biasanya berawalan `SB-Mid-server-`.
3. Gunakan akun NaraVisi **Gratis** baru.

### BB-25-11 — Bayar berhasil

| # | Langkah | Yang seharusnya terjadi | Hasil (Y/T) | Screenshot |
|---|---|---|---|---|
| 1 | Popup NaraVisi → Premium → **Beli Premium Bulanan** | tab Snap Midtrans Sandbox terbuka, nominal **Rp15.000** | | `BB-25-11_1_snap.png` (nominal & tulisan sandbox terlihat) |
| 2 | Pilih **QRIS**; klik kanan gambar QR → *Copy image address* | QR tampil | | `BB-25-11_2_qris.png` |
| 3 | Buka simulator QRIS Sandbox `https://simulator.sandbox.midtrans.com/qris/index`, tempel alamat gambar QR → **Scan QR** → **Pay** | simulator: pembayaran berhasil | | `BB-25-11_3_simulator.png` |
| 4 | Kembali ke halaman Premium NaraVisi → **Cek status pembayaran** | status **Premium**, "Berlaku hingga" = hari ini + 30 hari | | `BB-25-11_4_premium.png` |
| 5 | Dashboard Sandbox → Transactions → transaksi tadi | `order_id` (awalan `NV-`) & nominal 15.000 sama dengan tabel `transaksi` di MySQL | | `BB-25-11_5_dashboard.png` + `BB-25-11_5_mysql.png` (hasil `SELECT order_id, jumlah, status_pembayaran FROM transaksi ORDER BY transaksi_id DESC LIMIT 1;`) |
| 6 | Popup NaraVisi | kuota tanpa batas | | `BB-25-11_6_popup.png` |

### BB-25-12 — Transaksi kedaluwarsa / dibatalkan

| # | Langkah | Yang seharusnya terjadi | Hasil (Y/T) | Screenshot |
|---|---|---|---|---|
| 1 | Dengan akun Gratis lain, Beli Premium Bulanan, pilih QRIS, **jangan bayar** | tab Snap terbuka | | `BB-25-12_1_snap.png` |
| 2 | Dashboard Sandbox → transaksi tersebut → **Cancel** (atau tunggu sampai *expire*) | status Midtrans *cancel* / *expire* | | `BB-25-12_2_dashboard.png` |
| 3 | Halaman Premium NaraVisi → Cek status pembayaran | tetap **Gratis**, status transaksi gagal/kedaluwarsa | | `BB-25-12_3_status.png` |

Catatan: webhook Midtrans tidak bisa mencapai `localhost`, sehingga status diperbarui lewat tombol *Cek status*
(backend bertanya langsung ke Status API Sandbox). Lewat server ngrok, webhook bisa diisi
`https://<domain-ngrok>/api/v1/payments/notification` (DP-07). Selain QRIS, simulator **VA BCA** Sandbox juga boleh
dipakai (`https://simulator.sandbox.midtrans.com/bca/va/index`, tempel nomor VA dari Snap → Inquire → Pay); catat
metode yang dipakai. Jangan memotret `.env` atau halaman Access Keys.

## 4. BB-PF01-04 — Suara pemandu terdengar (PF-01)

| # | Langkah | Yang seharusnya terdengar | Hasil (Y/T) | Bukti |
|---|---|---|---|---|
| 1 | Hapus lalu pasang ulang extension (Load unpacked) | tab sambutan terbuka dan sambutan **terdengar** dari speaker | | rekaman `BB-PF01-04_1.mp4` |
| 2 | Tutup Chrome, buka lagi (sudah masuk) | sapaan sisa kuota terdengar | | rekaman `BB-PF01-04_2.mp4` |
| 3 | Buka halaman bergambar | "Ada N gambar" terdengar sekali | | (ikut rekaman) |

## 5. BB-PF04-04 — Gemini gagal → cadangan BLIP asli (PF-04)

| # | Langkah | Yang seharusnya terjadi | Hasil (Y/T) | Screenshot |
|---|---|---|---|---|
| 1 | Pastikan `/health` ai-service: `fallback=blip`, `fallback_ready=true` (butuh ±1,5 GB RAM bebas) | JSON health | | `BB-PF04-04_1_health.png` |
| 2 | Putuskan internet (Wi-Fi mati) sementara ai-service tetap berjalan | – | | – |
| 3 | Alt+Shift+K → Enter pada gambar di halaman lokal (`scripts\start-demo.ps1 -Contoh`, `http://127.0.0.1:8080/`) | deskripsi tetap muncul, model cadangan diumumkan; log ai-service `cadangan=True` | | `BB-PF04-04_3_panel.png` + `BB-PF04-04_3_log.png` |

## 6. BB-PF10-02 — Florence-2 offline sungguhan (PF-10)

| # | Langkah | Yang seharusnya terjadi | Hasil (Y/T) | Screenshot |
|---|---|---|---|---|
| 1 | Pengaturan NaraVisi → bagian model offline → **Unduh Florence-2** | konfirmasi ukuran unduhan dibacakan; setelah setuju, progres tampil sampai selesai | | `BB-PF10-02_1_unduh.png` |
| 2 | Matikan backend dan Wi-Fi | – | | – |
| 3 | Alt+Shift+K → Enter pada gambar halaman lokal | deskripsi dari Florence-2 dibacakan walau tanpa internet & server | | `BB-PF10-02_3_panel.png` |
| 4 | Pengaturan → **Hapus** model | ruang penyimpanan dibebaskan | | `BB-PF10-02_4_hapus.png` |

## 7. BB-PF11-02 — AI bawaan Chrome (Gemini Nano) sungguhan (PF-11)

Butuh Chrome yang mendukung Prompt API dengan input gambar dan model Gemini Nano sudah terunduh
(`chrome://on-device-internals` → Model Status). Bila perangkat tidak mendukung, tulis "Tidak didukung perangkat" di
Hasil Aktual dan beri Status **Gagal (lingkungan)** dengan alasan.

| # | Langkah | Yang seharusnya terjadi | Hasil (Y/T) | Screenshot |
|---|---|---|---|---|
| 1 | Pengaturan NaraVisi → status AI di perangkat | "tersedia" | | `BB-PF11-02_1_status.png` |
| 2 | Matikan backend, Alt+Shift+K → Enter | deskripsi dari AI bawaan Chrome dibacakan | | `BB-PF11-02_2_panel.png` |

## 8. DP-01..DP-23 — Uji di lingkungan deploy (30 November – 1 Desember 2026)

Untuk tabel bagian 6 di `BLACKBOX_NaraVisi.md`. Jalankan setelah server online aktif (`docs/DEPLOY_GRATIS.md`). Ganti
`<server>` dengan alamat server yang dipakai: ngrok (`lapped-observant-quirk.ngrok-free.dev`, server tetap) atau
Back4app (sementara). Baris yang menyebut Back4app/TiDB hanya berlaku untuk server Back4app; di server ngrok basis
datanya MySQL lokal (periksa lewat HeidiSQL/Laragon). Simpan screenshot di
`docs/testing/LAMPIRAN/manual/deploy/`. Isi Hasil Aktual dengan yang benar-benar terlihat; bila gagal tulis pesannya.

| ID | Langkah | Yang harus terlihat / terdengar | Screenshot |
|---|---|---|---|
| DP-01 | Browser → `https://<server>/api/v1/health` | JSON `"status":"ok"`, `"ai":{"ok":true,…}` | `DP-01_health.png` |
| DP-02 | `https://<server>/` | "Server NaraVisi berjalan" + tautan status & Admin | `DP-02_beranda.png` |
| DP-03 | Pastikan ping (DP-15) mati. (a) Jangan memakai server ≥ 30 menit, lalu Alt+Shift+K → panah bawah → Enter. (b) Klik **Redeploy** di Back4app, lalu segera Enter | bila kontainer sedang dinyalakan: suara "Server sedang dinyalakan, tunggu sebentar" **sekali**, lalu deskripsi ≤ ±90 dtk; bila tidak tidur: deskripsi langsung. Catat mana yang terjadi & lama tunggunya | `DP-03_panel.png` + rekaman `DP-03.mp4` |
| DP-04 | Pasang extension rilis (Edge Add-ons/ZIP), daftar akun baru, keluar, masuk. TiDB Cloud → SQL Editor: `SELECT user_id, peran, tanggal_registrasi FROM users ORDER BY user_id DESC LIMIT 3;` | akun baru ada (jangan potret kolom email/sandi) | `DP-04_popup.png`, `DP-04_tidb.png` |
| DP-05 | 3 gambar dari situs berita, Enter tiap gambar | deskripsi Gemini dibacakan; tulis waktu tiap gambar | `DP-05_1..3.png` |
| DP-06 | Back4app → aplikasi `naravisi` → **Redeploy**; setelah menyala buka Riwayat | akun & riwayat masih ada | `DP-06_riwayat.png` |
| DP-07 | dashboard.sandbox.midtrans.com → Settings → Payment → Notification URL `https://<server>/api/v1/payments/notification` → simpan. Popup → Premium → Beli → QRIS → simulator (bagian 3) → Cek status | Premium aktif; di dashboard Sandbox transaksi berstatus settlement; Logs Back4app menulis notifikasi diterima | `DP-07_premium.png`, `DP-07_sandbox.png` |
| DP-08 | `https://<server>/admin/` → masuk Admin → kartu Ringkasan pemakaian → Muat ulang | angka sesuai uji di atas | `DP-08_ringkasan.png` |
| DP-09 | Di halaman Riwayat extension: F12 → Network → klik permintaan `history` → Response Headers. Lalu buka situs lain (mis. example.com) → F12 → Console: `fetch('https://<server>/api/v1/plans').then(r=>r.json()).then(console.log)` | extension: `access-control-allow-origin: chrome-extension://<ID>`; situs lain: galat CORS di Console | `DP-09_ext.png`, `DP-09_situs.png` |
| DP-10 | Setelah Edge Add-ons menyetujui: tambah ID Edge ke `ALLOWED_ORIGINS` (Back4app → **Settings → Environment Variables** → **Redeploy**), tunggu selesai, ulangi DP-09 dengan versi toko | header ACAO berisi ID Edge | `DP-10.png` |
| DP-11 | HP: matikan Wi-Fi, pakai data seluler, buka DP-01 | `"status":"ok"` | `DP-11_hp.png` |
| DP-12 | Laptop: `powershell -ExecutionPolicy Bypass -File scripts\start-online-ngrok.ps1 -Domain <domain-ngrok>`; extension rilis ngrok; Enter pada gambar; selesai: `scripts\stop-online-ngrok.ps1` | deskripsi berhasil; tidak ada halaman "You are about to visit" | `DP-12_panel.png` |
| DP-13 | Jalankan `docs/testing/UJI_PENGGUNA.md` dengan ≥ 5 penguji | tabel rekap terisi, screenshot ringkasan sebelum/sesudah | `bukti/ringkasan-*.png` |
| DP-14 | Back4app → aplikasi → **Metrics** (memori): catat angka saat idle, lalu lakukan 3 deskripsi dan catat puncaknya | keduanya < 230 MB (batas 256 MB); kontainer tidak restart karena kehabisan memori | `DP-14_metrics.png` |
| DP-15 | (Opsional, masa uji) cron-job.org/UptimeRobot: ping `https://<server>/api/v1/health` tiap 10 menit. Setelah ≥ 1 jam: Alt+Shift+K → Enter. Lihat pemakaian di dasbor Back4app | deskripsi langsung tanpa "Server sedang dinyalakan"; kontainer tidak diblokir karena jatah | `DP-15_ping.png`, `DP-15_usage.png` |
| DP-17 | `node scripts/uji-asap-server.mjs --url https://<server> --out docs/testing/LAMPIRAN/uji-online/uji-asap-<nama>-<tanggal>.txt` | semua baris LULUS | log teks + `07-uji-asap-terminal.png` |
| DP-21, DP-22, DP-23 | sama dengan DP-17 di server ngrok setelah perbaikan proxy | `Strict-Transport-Security` ada; 429 pada percobaan ke-11; semua lulus | `uji-asap-ngrok-<tanggal>.txt` (1 Des 2026: sudah ada, semua LULUS) |
| DP-16 | Cadangan: Azure for Students → Container Apps (DEPLOY_GRATIS bagian 12). Ubah alamat API di Pengaturan extension ke `https://naravisi.<…>.azurecontainerapps.io`, Enter pada gambar | `/health` ok; deskripsi berhasil; saat skala dari 0: "Server sedang dinyalakan" sekali | `DP-16_azure.png` |

Bila DP-03 gagal: catat pesan yang terdengar & waktu tunggu; lihat **Logs** dan **Metrics** di dasbor Back4app. Bila server butuh
> 90 dtk untuk menyala, NaraVisi akan berkata "belum menyala setelah 90 detik" — tekan Enter lagi dan catat sebagai temuan.

## 9. Daftar periksa bukti

| Kasus | Bukti wajib |
|---|---|
| BB-08-02 | `BB-08-02_1_panel.png`, `_2_pilih.png`, `_7_tutup.png` |
| BB-10-06 | tabel 10 gambar terisi + `BB-10-06_1..10.png` |
| BB-12-02 | `BB-12-02_3_suara.mp4`, `BB-12-02_8_alt.png` |
| BB-25-11 | `BB-25-11_1_snap.png` … `_6_popup.png` (6 berkas + 1 MySQL) |
| BB-25-12 | `BB-25-12_1_snap.png`, `_2_dashboard.png`, `_3_status.png` |
| BB-PF01-04 | `BB-PF01-04_1.mp4`, `BB-PF01-04_2.mp4` |
| BB-PF04-04 | `BB-PF04-04_1_health.png`, `_3_panel.png`, `_3_log.png` |
| BB-PF10-02 | `BB-PF10-02_1_unduh.png`, `_3_panel.png`, `_4_hapus.png` |
| BB-PF11-02 | `BB-PF11-02_1_status.png`, `_2_panel.png` |
| DP-01..DP-23 | berkas `DP-xx_*.png` di `LAMPIRAN/manual/deploy/` (bagian 8) dan log `LAMPIRAN/uji-online/` |
| BB-KOM-01..05, BB-MID-01..03, BB-WEB-01 | `24`..`33` di `LAMPIRAN/manual/deploy/` (bagian 10, `BUKTI_DEPLOY.md` bagian B) |

Uji manual lain yang tidak termasuk kasus black box ini (MySQL sungguhan M-06, respons non-AI M-02, uji pengguna
tunanetra M-05, lapis lokal M-07) tetap ada di `docs/PENGUJIAN.md` bagian 4.

## 10. Kompatibilitas browser & uji manual 1 Desember 2026

Untuk tabel bagian 6.1 di `BLACKBOX_NaraVisi.md`. Server: ngrok + laptop. Kolom **Hasil 1 Des 2026** berisi hasil yang
dilaporkan pemilik proyek; screenshot belum diambil. Simpan screenshot di `docs/testing/LAMPIRAN/manual/deploy/` dengan nama di `BUKTI_DEPLOY.md` bagian B.

| ID | Langkah | Yang harus terlihat / terdengar | Hasil 1 Des 2026 | Screenshot |
|---|---|---|---|---|
| BB-KOM-01 | Chrome → `chrome://extensions` → *Developer mode* → **Load unpacked** → folder hasil ekstrak ZIP 1.2.1 | kartu NaraVisi 1.2.1, ID `lmiclmfijkhmammedbldehbpbbfmhhme` | LULUS | `24-chrome-extensions.png` |
| BB-KOM-02 | Popup → Daftar akun baru → Keluar → Masuk | berhasil; tidak ada halaman peringatan ngrok | LULUS | `25-chrome-login.png` |
| BB-KOM-03 | Artikel Wikipedia → **Alt+Shift+K** → pilih gambar → Enter | "Mendeskripsikan…", lalu deskripsi AI dibacakan | LULUS | `26-chrome-wikipedia.png` + `.mp4` |
| BB-KOM-04 | Pengaturan → Jenis suara → "Google Bahasa Indonesia" → klik **Simpan** → Alt+Shift+K → Enter | deskripsi dibacakan dengan suara itu | LULUS (tanpa klik Simpan suara tetap default — temuan TB-04) | `27-pengaturan-suara.png` |
| BB-KOM-05 | Edge → `edge://extensions` → *Developer mode* → **Load unpacked** → ZIP yang sama → ulangi KOM-02 & KOM-03 | sama seperti Chrome; ID sama | LULUS (fungsi utama jalan) | `28-edge-extensions.png`, `29-edge-deskripsi.png` |
| BB-MID-01/02 | Popup → Premium → **Beli Premium Bulanan** (server key Sandbox, bagian 3) | Snap Midtrans **Sandbox** terbuka, Rp15.000 | percobaan 1 GAGAL (kunci Production), setelah kunci Sandbox LULUS | `30-midtrans-snap.png` |
| BB-MID-03 | Di Snap pilih VA BCA (atau QRIS) → bayar di simulator Sandbox → kembali → **Cek status pembayaran** | status **Premium**, "Berlaku hingga" +30 hari | **[BELUM DIUJI]** | `31-midtrans-simulator.png`, `32-premium-aktif.png` |
| BB-WEB-01 | Buka situs GitHub Pages dan halaman `privasi.html` | kedua halaman tampil | LULUS | `33-github-pages.png` |

Rekomendasi dari uji ini (tidak dikerjakan): pengaturan jenis suara tersimpan otomatis saat dipilih, lalu dibacakan
"Pengaturan disimpan" (TB-04).
