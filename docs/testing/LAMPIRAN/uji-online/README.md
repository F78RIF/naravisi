# Log uji server online

Log dari `node scripts/uji-asap-server.mjs`. Skrip menyensor token, sandi, kunci API, dan URL database sebelum
menulis log.

| Berkas | Server | Tanggal | Hasil |
|---|---|---|---|
| `uji-asap-lokal-2026-12-01.txt` | **lokal** `http://localhost:3999` (backend Express + ai-service `CAPTION_CHAIN=mock`, SQLite). Bukan server online | 1 Desember 2026, 08.33 WITA | semua LULUS. Cek HTTPS/HSTS dilewati karena alamatnya `http://` |
| `uji-model-gemini-2026-12-01.txt` | Gemini API langsung (bukan server NaraVisi): 1 permintaan per model, gambar `img-0001.jpg` | 1 Desember 2026 | `gemini-3.5-flash-lite` & `gemini-3.1-flash-lite` LULUS; `gemma-4-31b-it` GAGAL (timeout 60 dtk) |
| `uji-asap-b4a-<tanggal>.txt` | `https://NAMA.b4a.run` | **[BELUM DIUJI]** — URL server online belum tersedia saat dokumen ini dibuat | – |

Menjalankan uji online (memakai 1 kuota Gemini; tambahkan `--tanpa-deskripsi` untuk menghemat):

```powershell
node scripts/uji-asap-server.mjs --url https://NAMA.b4a.run --out docs/testing/LAMPIRAN/uji-online/uji-asap-b4a-2026-12-XX.txt
```

Yang diperiksa: waktu respons pertama (server bangun) & berikutnya, HTTPS valid, `Strict-Transport-Security`,
`X-Content-Type-Options`, `Referrer-Policy`, tanpa `X-Powered-By`, CORS menolak origin asing (GET & preflight),
`/health` tanpa rahasia/versi sensitif/path server, status penyedia AI (siap/istirahat), daftar → login → 1 deskripsi
(bila gagal: kuota dikembalikan) → batas login gagal (429 `TOO_MANY_ATTEMPTS`) → hapus akun sementara.
