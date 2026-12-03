# Bukti deploy NaraVisi — daftar bukti & screenshot

Daftar bukti uji online dan uji manual. Screenshot diambil **pemilik proyek** dan disimpan di
`docs/testing/LAMPIRAN/manual/deploy/` (buat foldernya bila belum ada). Nama berkas memakai format
`NN-nama-singkat.png` agar urut. Setelah terkumpul, isi kolom Hasil Aktual di `BLACKBOX_NaraVisi.md` bagian 6 dan 6.1,
lalu buat ulang `.docx`.

**Status per 3 Desember 2026:**
- ☑ = bukti sudah ada di repo
- ◐ = hasil sudah dilaporkan atau ada log teks, tetapi screenshot belum diambil
- ☐ = belum ada

Folder `LAMPIRAN/manual/` **belum ada**, artinya belum ada satu pun screenshot. Daftar yang masih harus diambil:
bagian E.

**Sebelum mengambil screenshot:**

- Sensor (blur atau kotak hitam) semua nilai rahasia: `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `MYSQL_PASSWORD`,
  `JWT_SECRET`, `MIDTRANS_SERVER_KEY`, `ADMIN_PASSWORD`, authtoken ngrok, token, dan email penguji. Nama variabel boleh
  terlihat.
- Tampilkan jam dan tanggal sistem (taskbar) bila bisa, agar waktu uji terlihat.
- Simpan sebagai PNG. Jangan menempel screenshot berisi rahasia ke chat atau commit.

## A. Bukti yang sudah ada (log teks di repo)

| Status | Berkas | Isi | Bukti untuk |
|---|---|---|---|
| ☑ | `LAMPIRAN/uji-online/uji-asap-ngrok-2026-12-01.txt` | uji asap server ngrok 1 Des 2026 10.33 WITA: **semua LULUS** (HSTS, 429 ke-11, deskripsi Gemini 5.739 ms) | DP-01, DP-21, DP-22, DP-23, sebagian DP-05/DP-09 |
| ☑ (ringkasan) | `LAMPIRAN/uji-online/uji-asap-back4app-2026-12-01.txt` | uji asap Back4app 09.35 WITA: 2 GAGAL. Isinya **ringkasan dari output terminal pengguna**; keluaran asli belum ditempel | DP-17, DP-19, DP-20 |
| ☑ | `LAMPIRAN/uji-online/uji-asap-proxy-1hop-2026-12-01.txt`, `…-berlapis-…`, `…-lokal-…` | uji lewat proxy tiruan dan server lokal | BB-PRX-08/09, BB-ASAP-02 |
| ☑ | `LAMPIRAN/backend-test-coverage.log`, `ai-service-pytest.log`, `extension-unit.log`, `e2e.log` | semua tes otomatis 1 Des 2026 sore, lulus | BLACKBOX bagian 3–5, WHITEBOX |
| ☑ | `LAMPIRAN/uji-online/cek-cors-dan-langganan-2026-12-03.txt` | 3 Des 2026 ±08.26 WITA (agen): CORS server ngrok untuk ID ZIP (ada ACAO), ID Chrome Web Store (**tidak ada** → TB-07), origin asing (tidak ada); tanggal transaksi & langganan Sandbox dari DB (tanpa email) | DP-07, DP-09, BB-MID-03/04, BB-CWS-03 |
| ☑ | hasil tes otomatis 3 Des 2026 (dicatat di BLACKBOX bagian 7): backend 289/289, ai-service 170/170 + 22 subtes, unit extension 107/107, e2e 139/139 | tes baru BB-PKT-05, BB-SUA-01, BB-ENV-01 | bagian 5.4 |

## B. Screenshot server ngrok (server tetap) & uji manual 1 & 3 Desember 2026

| Status | No | Berkas | Apa yang difoto | Bukti untuk |
|---|---|---|---|---|
| ◐ | 21 | `21-ngrok-online.png` | Terminal `start-online-ngrok.ps1` dengan MySQL, ai-service, backend (`Mode : production`), ngrok siap dan baris "NaraVisi (server ngrok) online: https://lapped-observant-quirk.ngrok-free.dev" (authtoken tidak terlihat) — 3 Des 2026 dilaporkan semua siap | DP-12, DP-23, BB-SRV-01 |
| ◐ | 22 | `22-uji-asap-ngrok.png` | Terminal uji asap ngrok sampai "Semua langkah lulus" | DP-21..DP-23 (log teks sudah ☑) |
| ☐ | 23 | `23-health-ngrok.png` | `https://lapped-observant-quirk.ngrok-free.dev/api/v1/health` di browser: `"status":"ok"`, `providers` + ikon gembok HTTPS | DP-01 |
| ◐ | 24 | `24-chrome-extensions.png` | `chrome://extensions`: NaraVisi 1.2.1, ID `lmiclmfijkhmammedbldehbpbbfmhhme` (diuji ulang 3 Des) | BB-KOM-01 |
| ◐ | 25 | `25-chrome-login.png` | popup NaraVisi setelah masuk lewat server ngrok (email disensor) | BB-KOM-02, DP-04 |
| ◐ | 26 | `26-chrome-wikipedia.png` (+ rekaman `26-chrome-wikipedia.mp4`) | panel NaraVisi di `id.wikipedia.org/wiki/Kucing` setelah Enter: deskripsi Gemini tampil dan dibacakan | BB-KOM-03, DP-05, DP-12 |
| ◐ | 27 | `27-pengaturan-suara.png` | Pengaturan → Jenis suara "Google Bahasa Indonesia" + pesan setelah **Simpan** (1.2.1, 3 Des LULUS) | BB-KOM-04 |
| ◐ | 28 | `28-edge-extensions.png` | `edge://extensions`: NaraVisi 1.2.1, ID sama | BB-KOM-05 |
| ◐ | 29 | `29-edge-deskripsi.png` | panel NaraVisi di Edge setelah Enter | BB-KOM-05 |
| ◐ | 30 | `30-midtrans-snap.png` | Snap Midtrans **Sandbox** terbuka, Rp15.000 (tulisan Sandbox terlihat) | BB-MID-02, DP-07 |
| ◐ | 31 | `31-midtrans-simulator.png` | simulator Sandbox: pembayaran berhasil (3 Des dilaporkan berhasil) | BB-MID-03/04, DP-07 |
| ◐ | 32 | `32-premium-aktif.png` | halaman Premium/Profil berstatus **Premium** + "Berlaku hingga 2026-12-30" | BB-MID-03/04, DP-07 |
| ◐ | 33 | `33-github-pages.png` | <https://f78rif.github.io/naravisi/> dan `privasi.html` (3 Des online) | BB-WEB-01 |
| ◐ | 34 | `34-cors-devtools.png` | DevTools → Network pada panggilan extension: `access-control-allow-origin: chrome-extension://lmiclmfijkhmammedbldehbpbbfmhhme` (agen sudah membuktikan lewat `curl`, log ☑ di A) | DP-09 |
| ☐ | 35 | `35-mysql-users.png` | HeidiSQL/Laragon: `SELECT user_id, peran, tanggal_registrasi FROM users ORDER BY user_id DESC LIMIT 3;` (tanpa kolom email/sandi) | DP-04 |
| ◐ | 37 | `37-riwayat-url.png` | popup → Riwayat: deskripsi dengan alamat halaman `id.wikipedia.org/wiki/Kucing` | BB-RWY-01 |
| ◐ | 38 | `38-db-penguji.png` | terminal `npm run db:penguji`: "✔ Akun penguji … dibuat" (email penguji boleh terlihat, sandi tidak pernah dicetak) | BB-PEN-03 |
| ◐ | 39 | `39-edge-premium.png` (opsional) | Edge: popup atau halaman Premium setelah masuk | BB-KOM-05 |
| ☐ | 36 | `36-admin-ringkasan.png` | `https://<ngrok>/admin/` → kartu Ringkasan pemakaian | DP-08 |

## C. Screenshot Back4app (alamat sementara ±60 menit; hanya bila membuat ulang server Back4app)

| Status | No | Berkas | Apa yang difoto | Bukti untuk |
|---|---|---|---|---|
| ☐ | 01 | `01-back4app-ready.png` | Dasbor Back4app: aplikasi berstatus **Ready/Running**, alamat terlihat | DP-01 (Back4app), deploy |
| ☐ | 02 | `02-back4app-log-start.png` | Log start: `Mode : production`, `Basis data : MySQL … (TLS)` | DP-06 |
| ☐ | 03 | `03-back4app-env-nama.png` | Environment Variables (**nama saja**, nilai disensor) | konfigurasi |
| ☐ | 04 | `04-back4app-metrics.png` | grafik memori < 230 MB saat idle & setelah 3 deskripsi | DP-14 |
| ◐ | 07 | `07-uji-asap-terminal.png` | terminal uji asap Back4app (2 GAGAL apa adanya) | DP-17, DP-19, DP-20 (ringkasan teks ☑) |

## D. Bukti lain (belum)

| Status | No | Berkas | Apa yang difoto | Bukti untuk |
|---|---|---|---|---|
| ☐ | 13 | `13-midtrans-notifikasi.png` | dashboard Midtrans **Sandbox** → Notification URL `https://<ngrok>/api/v1/payments/notification` (tanpa Server Key) | DP-07 |
| ☐ | 15 | `15-edge-addons-kirim.png` | Partner Center: 1.2.1 **Submitted / In review** | Edge Add-ons |
| ◐ | 40 | `40-cws-menunggu-peninjauan.png` | Chrome Web Store Developer Dashboard: NaraVisi 1.2.1, ID `hnkmbjadckjfebebneacogbgeldiffkn`, status **Menunggu peninjauan** | BB-CWS-01 |
| ◐ | 41 | `41-cws-privasi.png` | tab Praktik privasi (tujuan tunggal, izin, data) yang sudah diisi | BB-CWS-01 |
| ☐ | 42 | `42-cws-terbit.png` | listing Chrome Web Store yang terbit + tombol "Tambahkan ke Chrome" | BB-CWS-02 |
| ☐ | 43 | `43-backend-origin.png` | terminal backend setelah `.env` dibereskan: tidak ada "PERINGATAN: … ALLOWED_ORIGINS 2 kali", baris `Origin diizinkan : …lmiclm…, …hnkmbj…` | TB-07, BB-CWS-03 |
| ☐ | 16 | `16-edge-addons-terbit.png` | listing Edge Add-ons yang terbit + **ID Edge** | DP-10 |
| ◐ | 17 | `17-github-releases.png` | GitHub Releases `v1.2.1` dengan ZIP terlampir (<https://github.com/F78RIF/naravisi/releases/tag/v1.2.1>) | rilis |
| ☐ | 18 | `18-google-form-rekap.png` | rekap Google Form (Responses → Summary) | DP-13 |
| ☐ | 19 | `19-google-form-sheet.png` | spreadsheet jawaban (nama/email **disensor**) | DP-13 |

## E. Screenshot yang masih harus diambil pemilik proyek

Urut prioritas (hasilnya sudah dilaporkan, tinggal bukti gambarnya):

1. `32-premium-aktif.png` — Premium, berlaku hingga 2026-12-30
2. `31-midtrans-simulator.png` — simulator Sandbox "berhasil" (ambil saat transaksi Sandbox berikutnya)
3. `40-cws-menunggu-peninjauan.png` dan `41-cws-privasi.png` — Chrome Web Store
4. `37-riwayat-url.png` — riwayat dengan URL halaman Wikipedia
5. `27-pengaturan-suara.png` — jenis suara + pesan tersimpan
6. `21-ngrok-online.png` — terminal skrip server ngrok, semua siap
7. `38-db-penguji.png` — akun penguji dibuat
8. `24-chrome-extensions.png`, `28-edge-extensions.png`, `26-chrome-wikipedia.png`, `29-edge-deskripsi.png`
9. `33-github-pages.png`, `17-github-releases.png`
10. `34-cors-devtools.png` (opsional; `curl` sudah ada)
11. Setelah `.env` dibereskan (TB-07): `43-backend-origin.png`
12. Belum bisa sekarang: `42-cws-terbit.png` (menunggu peninjauan), `13-midtrans-notifikasi.png`, `23-health-ngrok.png`,
    `35-mysql-users.png`, `36-admin-ringkasan.png`, `18`/`19` Google Form (setelah uji pengguna)

Struktur folder akhir:

```
docs/testing/LAMPIRAN/
├── manual/deploy/            ← screenshot di atas
└── uji-online/               ← log teks uji asap (sudah ada: ngrok, Back4app ringkasan, proxy, lokal)
```
