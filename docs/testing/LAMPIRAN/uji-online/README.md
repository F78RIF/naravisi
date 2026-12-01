# Log uji server online

Log dari `node scripts/uji-asap-server.mjs`. Skrip menyensor token, sandi, kunci API, dan URL database sebelum
menulis log.

| Berkas | Server | Tanggal | Hasil |
|---|---|---|---|
| `uji-asap-lokal-2026-12-01.txt` | **lokal** `http://localhost:3999` (backend Express + ai-service `CAPTION_CHAIN=mock`, SQLite). Bukan server online | 1 Desember 2026, 08.33 WITA | semua LULUS. Cek HTTPS/HSTS dilewati karena alamatnya `http://` |
| `uji-model-gemini-2026-12-01.txt` | Gemini API langsung (bukan server NaraVisi): 1 permintaan per model, gambar `img-0001.jpg` | 1 Desember 2026 | `gemini-3.5-flash-lite` & `gemini-3.1-flash-lite` LULUS; `gemma-4-31b-it` GAGAL (timeout 60 dtk) |
| `uji-asap-back4app-2026-12-01.txt` | Back4app `https://naravisi2-0njndehs.back4app` (alamat sementara ±60 mnt) | 1 Desember 2026, 09.35 WITA (dijalankan pemilik proyek) | semua LULUS kecuali **GAGAL**: HSTS tidak ada, batas login tidak pernah 429. Berkas berisi **ringkasan dari output terminal pengguna**; keluaran asli belum ditempel |
| `uji-asap-proxy-1hop-2026-12-01.txt` | lokal lewat proxy HTTPS tiruan 1 hop (seperti ngrok), setelah perbaikan | 1 Desember 2026, 09.43 WITA | semua LULUS; HSTS ada; 429 pada percobaan ke-11 |
| `uji-asap-proxy-berlapis-2026-12-01.txt` | lokal lewat proxy tiruan berlapis (reproduksi dugaan Back4app), backend development | 1 Desember 2026 | 429 pada percobaan ke-21 (batas per akun); HSTS tidak ada (reproduksi temuan a di development) |
| `uji-asap-ngrok-2026-12-01.txt` | server tetap ngrok `https://lapped-observant-quirk.ngrok-free.dev` (laptop + MySQL lokal) | 1 Desember 2026, 10.33 WITA (dijalankan pemilik proyek) | **semua LULUS** (14 baris): HSTS ada (DP-21), 429 pada percobaan ke-11 (DP-22), deskripsi Gemini 201 dalam 5.739 ms (DP-23) |

Menjalankan uji online (memakai 1 kuota Gemini; tambahkan `--tanpa-deskripsi` untuk menghemat):

```powershell
node scripts/uji-asap-server.mjs --url https://NAMA.b4a.run --out docs/testing/LAMPIRAN/uji-online/uji-asap-b4a-2026-12-XX.txt
```

Yang diperiksa: waktu respons pertama (server bangun) & berikutnya, HTTPS valid, `Strict-Transport-Security`,
`X-Content-Type-Options`, `Referrer-Policy`, tanpa `X-Powered-By`, CORS menolak origin asing (GET & preflight),
`/health` tanpa rahasia/versi sensitif/path server, status penyedia AI (siap/istirahat), daftar → login → 1 deskripsi
(bila gagal: kuota dikembalikan) → batas login gagal (429 `TOO_MANY_ATTEMPTS`) → hapus akun sementara.
