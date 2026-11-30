# Lampiran pengujian — diperbarui 30 November 2026

Keluaran mentah tes yang menjadi bukti kolom "Hasil Aktual" di `../BLACKBOX_NaraVisi.md` dan `../WHITEBOX_NaraVisi.md`.
Berkas di sini disalin apa adanya dari terminal (tidak disunting), kecuali `ai-service-coverage-trace.txt` yang hanya
diringkas ke modul aplikasi dan jalur absolutnya dipendekkan.

| Berkas | Isi | Perintah | Hasil |
|---|---|---|---|
| `backend-test-coverage.log` | semua tes backend + laporan coverage (30 Nov 2026, setelah perubahan Render) | `cd backend && node --test --experimental-test-coverage --test-reporter=spec "test/**/*.test.js"` | 242/242 lulus |
| `coverage-backend.txt` | potongan laporan coverage dari log di atas | – | statement 94.32%, branch 91.10%, function 94.36% |
| `ai-service-pytest.log` | semua tes ai-service (30 Nov 2026) | `cd ai-service && .venv\Scripts\python -m pytest -v` | 124 lulus + 22 subtes |
| `ai-service-coverage-trace.txt` | coverage baris ai-service dengan modul `trace` (29 Nov 2026; kode ai-service tidak diubah sejak itu) | `.venv\Scripts\python -m trace --count --summary --missing --module pytest -q` | lihat berkas |
| `extension-unit.log` | tes unit logika extension + coverage (30 Nov 2026, setelah perubahan Render) | `cd e2e && node --test --experimental-test-coverage --test-reporter=spec unit/` | 95/95 lulus |
| `coverage-extension-unit.txt` | potongan laporan coverage dari log di atas | – | statement 94.47%, branch 90.66%, function 91.18% |
| `e2e.log` | E2E: extension asli di Chromium + backend + dashboard Admin + server online tiruan (Render tidur/HTML loading, domain lain, ngrok) (30 Nov 2026) | `cd e2e && npm test` | 137/137 lulus, audit axe-core 16× |
| `pemeriksaan-back4app/` | RAM server untuk Back4app 256 MB (heap Node 128 MB, BLIP mati) idle & selama 1 deskripsi; kontainer [BELUM DIUJI] | `node scripts/ukur-ram-server.mjs --lokal` | idle 154 MB, puncak 167 MB (< 230 MB); deskripsi Gemini 504 saat diukur |
| `pemeriksaan-render/` | RAM server (BLIP mati) idle & selama 1 deskripsi; `docker stats` [BELUM DIUJI] | `node scripts/ukur-ram-server.mjs --lokal` | idle 154 MB, puncak 167 MB |

Bukti uji manual (screenshot, rekaman) disimpan di `manual/` mengikuti nama berkas di `../PANDUAN_UJI_MANUAL.md`;
uji di lingkungan deploy di `manual/deploy/` (DP-01..DP-15).

Catatan baris "Error: disk penuh (simulasi)" di `backend-test-coverage.log` adalah galat yang **sengaja** dipicu tes
"RF-30: hapus dalam SATU transaksi…" untuk membuktikan ROLLBACK; tes itu lulus.

Riwayat: hasil 29 November 2026 (backend 192/192, ai-service 121/121, unit 52/52, e2e 131/131) tersimpan di riwayat git
berkas-berkas ini dan di `pemeriksaan-akhir/`.

## Pemeriksaan akhir (`pemeriksaan-akhir/`, 29 November 2026 sore)

Jalan ulang semua tes setelah SRS/SDD v1.3 dan README akhir: backend 192/192, ai-service 121/121, unit extension 52/52,
e2e 131/131; ditambah `npm-audit.log`, `pip-audit.log`, `pindai-rahasia.log`, `cek-penanda.log`, `cek-teks-ui.log`.
Ringkasan dan penjelasan temuan: `docs/CHECKLIST_100.md` bagian 1.
