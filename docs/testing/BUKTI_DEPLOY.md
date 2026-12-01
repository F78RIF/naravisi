# Bukti deploy NaraVisi — daftar screenshot

Daftar bukti yang harus diambil **pemilik proyek** setelah server online berjalan. Semua disimpan di
`docs/testing/LAMPIRAN/manual/deploy/` (buat foldernya bila belum ada). Nama berkas memakai format
`NN-nama-singkat.png` agar urut. Setelah semua terkumpul, isi kolom Hasil Aktual DP-xx di
`BLACKBOX_NaraVisi.md` bagian 6, lalu buat ulang `.docx`.

**Sebelum mengambil screenshot:**

- Sensor (blur/kotak hitam) semua nilai rahasia: `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `MYSQL_PASSWORD`,
  `JWT_SECRET`, `MIDTRANS_SERVER_KEY`, `ADMIN_PASSWORD`, token, dan email penguji. Nama variabel boleh terlihat.
- Tampilkan jam & tanggal sistem (taskbar) bila bisa, agar waktu uji terlihat.
- Simpan sebagai PNG. Jangan menempel screenshot berisi rahasia ke chat atau commit.

| No | Berkas | Apa yang difoto | Cara | Bukti untuk |
|---|---|---|---|---|
| 01 | `01-back4app-ready.png` | Dasbor Back4app: aplikasi `naravisi` berstatus **Ready/Running**, alamat `https://NAMA.b4a.run` terlihat | Back4app → Containers → aplikasi → halaman Overview | DP-01, deploy |
| 02 | `02-back4app-log-start.png` | Log start: `[start] backend berjalan … port 8080`, `Mode : production`, `Basis data : MySQL … (TLS)` | aplikasi → **Logs** | DP-01, DP-06 |
| 03 | `03-back4app-env-nama.png` | Daftar Environment Variables (**nama saja**, nilai disensor), termasuk `CAPTION_CHAIN`, `OPENROUTER_MODEL`, `ALLOWED_ORIGINS` | Settings → Environment Variables | konfigurasi (DEPLOY_GRATIS 3.1, 3.5) |
| 04 | `04-back4app-metrics.png` | Grafik memori < 230 MB saat idle dan setelah 3 deskripsi | aplikasi → **Metrics** | DP-14 |
| 05 | `05-health.png` | `https://NAMA.b4a.run/api/v1/health` di browser: `"status":"ok"`, `"ai":{"ok":true…}`, `providers` (gemini/openrouter `ready` atau `istirahat`) | buka alamat itu; pakai tampilan JSON "Pretty print" | DP-01, DP-17 |
| 06 | `06-beranda-server.png` | `https://NAMA.b4a.run/` "Server NaraVisi berjalan" + ikon gembok HTTPS | buka alamat itu, klik ikon gembok → "Koneksi aman" | DP-02, HTTPS |
| 07 | `07-uji-asap-terminal.png` | Terminal hasil `node scripts/uji-asap-server.mjs --url https://NAMA.b4a.run --out …` sampai baris "Semua langkah lulus" (atau yang GAGAL apa adanya) | PowerShell di folder repo | DP-17 (log teks disimpan juga di `LAMPIRAN/uji-online/`) |
| 08 | `08-admin-masuk.png` | Dashboard Admin `https://NAMA.b4a.run/admin/` setelah masuk | masuk dengan akun Admin | DP-08 |
| 09 | `09-admin-ringkasan.png` | Kartu **Ringkasan pemakaian**: jumlah pengguna & deskripsi per hari | Dashboard Admin → Ringkasan | DP-08, DP-13 (bukti dipakai orang lain) |
| 10 | `10-extension-deskripsi.png` | Panel NaraVisi di situs berita setelah Enter: deskripsi Gemini tampil | pasang ZIP 1.2.1, Alt+Shift+K → Enter | DP-04, DP-05 |
| 11 | `11-extension-ai-penuh.png` | (bila sempat terjadi) panel dengan "Layanan AI sedang penuh. Saya bacakan hasil pengenalan di perangkat Anda." | saat kuota Gemini habis & OpenRouter kosong/penuh | DP-18 |
| 12 | `12-cors-devtools.png` | DevTools → Network pada panggilan extension: header `access-control-allow-origin: chrome-extension://lmiclmfijkhmammedbldehbpbbfmhhme` | F12 di halaman extension → Network → klik permintaan `/api/v1/…` | DP-09 |
| 13 | `13-midtrans-notifikasi.png` | Dasbor Midtrans **Sandbox** → Settings → Payment → Notification URL berisi `https://NAMA.b4a.run/api/v1/payments/notification` (tanpa Server Key terlihat) | dashboard.sandbox.midtrans.com | DP-07 |
| 14 | `14-premium-aktif.png` | Halaman Premium/Profil extension berstatus Premium setelah bayar simulator QRIS | Premium → Beli → simulator → Cek status | DP-07 |
| 15 | `15-edge-addons-kirim.png` | Partner Center: extension 1.2.1 **Submitted / In review** | partner.microsoft.com → Edge → Overview | Edge Add-ons |
| 16 | `16-edge-addons-terbit.png` | Halaman listing Edge Add-ons yang sudah terbit (beserta **ID Edge**) | setelah disetujui | Edge Add-ons, DP-10 |
| 17 | `17-github-releases.png` | Halaman GitHub Releases `v1.2.1` dengan `naravisi-extension-1.2.1.zip` terlampir | repo → Releases | rilis |
| 18 | `18-google-form-rekap.png` | Rekap Google Form (tab **Responses** → Summary): jumlah responden & grafik | Google Form → Responses | DP-13, uji pengguna |
| 19 | `19-google-form-sheet.png` | Spreadsheet jawaban (kolom nama/email **disensor**) | Responses → ikon Sheets | DP-13 |
| 20 | `20-tidb-tabel-users.png` | (opsional) TiDB Cloud → SQL Editor: `SELECT COUNT(*) FROM users;` | TiDB Cloud → cluster → SQL Editor | DP-04, DP-06 |

Struktur folder akhir:

```
docs/testing/LAMPIRAN/
├── manual/deploy/            ← screenshot 01..20 di atas
└── uji-online/               ← log teks uji asap (uji-asap-b4a-<tanggal>.txt)
```

Status 1 Desember 2026: **belum ada screenshot** (server online belum tersedia). Semua DP-xx tetap [BELUM DIUJI].
