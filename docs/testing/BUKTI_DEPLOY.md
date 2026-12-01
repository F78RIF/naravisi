# Bukti deploy NaraVisi — daftar bukti & screenshot

Daftar bukti uji online dan uji manual. Screenshot diambil **pemilik proyek** dan disimpan di
`docs/testing/LAMPIRAN/manual/deploy/` (buat foldernya bila belum ada). Nama berkas memakai format
`NN-nama-singkat.png` agar urut. Setelah terkumpul, isi kolom Hasil Aktual di `BLACKBOX_NaraVisi.md` bagian 6 dan 6.1,
lalu buat ulang `.docx`.

**Status per 1 Desember 2026:**
- ☑ = bukti sudah ada di repo
- ◐ = hasil sudah dilaporkan atau ada log teks, tetapi screenshot belum diambil
- ☐ = belum ada

Folder `LAMPIRAN/manual/` **belum ada**, artinya belum ada satu pun screenshot.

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

## B. Screenshot server ngrok (server tetap) & uji manual 1 Desember 2026

| Status | No | Berkas | Apa yang difoto | Bukti untuk |
|---|---|---|---|---|
| ◐ | 21 | `21-ngrok-online.png` | Terminal `start-online-ngrok.ps1` dengan baris "NaraVisi (server ngrok) online: https://lapped-observant-quirk.ngrok-free.dev" (authtoken tidak terlihat) | DP-12, DP-23 |
| ◐ | 22 | `22-uji-asap-ngrok.png` | Terminal uji asap ngrok sampai "Semua langkah lulus" | DP-21..DP-23 (log teks sudah ☑) |
| ☐ | 23 | `23-health-ngrok.png` | `https://lapped-observant-quirk.ngrok-free.dev/api/v1/health` di browser: `"status":"ok"`, `providers` + ikon gembok HTTPS | DP-01 |
| ◐ | 24 | `24-chrome-extensions.png` | `chrome://extensions`: NaraVisi 1.2.1, ID `lmiclmfijkhmammedbldehbpbbfmhhme` | BB-KOM-01 |
| ◐ | 25 | `25-chrome-login.png` | popup NaraVisi setelah masuk lewat server ngrok (email disensor) | BB-KOM-02, DP-04 |
| ◐ | 26 | `26-chrome-wikipedia.png` (+ rekaman `26-chrome-wikipedia.mp4`) | panel NaraVisi di Wikipedia setelah Enter: deskripsi Gemini tampil dan dibacakan | BB-KOM-03, DP-05, DP-12 |
| ◐ | 27 | `27-pengaturan-suara.png` | Pengaturan → Jenis suara "Google Bahasa Indonesia" + pesan setelah **Simpan** | BB-KOM-04 |
| ◐ | 28 | `28-edge-extensions.png` | `edge://extensions`: NaraVisi 1.2.1, ID sama | BB-KOM-05 |
| ◐ | 29 | `29-edge-deskripsi.png` | panel NaraVisi di Edge setelah Enter | BB-KOM-05 |
| ◐ | 30 | `30-midtrans-snap.png` | Snap Midtrans **Sandbox** terbuka, Rp15.000 (tulisan Sandbox terlihat) | BB-MID-02, DP-07 |
| ☐ | 31 | `31-midtrans-simulator.png` | simulator Sandbox (VA BCA/QRIS): pembayaran berhasil | BB-MID-03, DP-07 |
| ☐ | 32 | `32-premium-aktif.png` | halaman Premium/Profil berstatus **Premium** + "Berlaku hingga" | BB-MID-03, DP-07 |
| ◐ | 33 | `33-github-pages.png` | situs GitHub Pages dan halaman `privasi.html` (versi baru: ngrok, MySQL lokal) | BB-WEB-01 |
| ☐ | 34 | `34-cors-devtools.png` | DevTools → Network pada panggilan extension: `access-control-allow-origin: chrome-extension://lmiclmfijkhmammedbldehbpbbfmhhme` | DP-09 |
| ☐ | 35 | `35-mysql-users.png` | HeidiSQL/Laragon: `SELECT user_id, peran, tanggal_registrasi FROM users ORDER BY user_id DESC LIMIT 3;` (tanpa kolom email/sandi) | DP-04 |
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
| ☐ | 16 | `16-edge-addons-terbit.png` | listing Edge Add-ons yang terbit + **ID Edge** | DP-10 |
| ☐ | 17 | `17-github-releases.png` | GitHub Releases `v1.2.1` dengan ZIP terlampir | rilis |
| ☐ | 18 | `18-google-form-rekap.png` | rekap Google Form (Responses → Summary) | DP-13 |
| ☐ | 19 | `19-google-form-sheet.png` | spreadsheet jawaban (nama/email **disensor**) | DP-13 |

Struktur folder akhir:

```
docs/testing/LAMPIRAN/
├── manual/deploy/            ← screenshot di atas
└── uji-online/               ← log teks uji asap (sudah ada: ngrok, Back4app ringkasan, proxy, lokal)
```
