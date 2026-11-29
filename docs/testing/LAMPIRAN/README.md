# Lampiran pengujian — 29 November 2026

Keluaran mentah tes yang menjadi bukti kolom "Hasil Aktual" di `../BLACKBOX_NaraVisi.md` dan `../WHITEBOX_NaraVisi.md`.
Berkas di sini disalin apa adanya dari terminal (tidak disunting), kecuali `ai-service-coverage-trace.txt` yang hanya
diringkas ke modul aplikasi dan jalur absolutnya dipendekkan.

| Berkas | Isi | Perintah | Hasil |
|---|---|---|---|
| `backend-test-coverage.log` | semua tes backend + laporan coverage | `cd backend && node --test --experimental-test-coverage --test-reporter=spec "test/**/*.test.js"` | 192/192 lulus |
| `coverage-backend.txt` | potongan laporan coverage dari log di atas | – | statement 94.49%, branch 90.64%, function 93.50% |
| `ai-service-pytest.log` | semua tes ai-service | `cd ai-service && .venv\Scripts\python -m pytest -v` | 121 lulus + 22 subtes |
| `ai-service-coverage-trace.txt` | coverage baris ai-service dengan modul `trace` bawaan Python (pytest-cov tidak terpasang) | `.venv\Scripts\python -m trace --count --summary --missing --module pytest -q` | lihat berkas |
| `extension-unit.log` | tes unit logika extension + coverage | `cd e2e && node --test --experimental-test-coverage --test-reporter=spec unit/` | 52/52 lulus |
| `coverage-extension-unit.txt` | potongan laporan coverage dari log di atas | – | statement 99.69%, branch 91.76%, function 100% |
| `e2e.log` | E2E: extension asli di Chromium 156 + backend + dashboard Admin | `cd e2e && npm test` | 131/131 lulus, audit axe-core 15× |

Bukti uji manual (screenshot, rekaman) disimpan di `manual/` mengikuti nama berkas di `../PANDUAN_UJI_MANUAL.md`.

Catatan baris "Error: disk penuh (simulasi)" di `backend-test-coverage.log` adalah galat yang **sengaja** dipicu tes
"RF-30: hapus dalam SATU transaksi…" untuk membuktikan ROLLBACK; tes itu lulus.

## Pemeriksaan akhir (`pemeriksaan-akhir/`, 29 November 2026 sore)

Jalan ulang semua tes setelah SRS/SDD v1.3 dan README akhir: backend 192/192, ai-service 121/121, unit extension 52/52,
e2e 131/131; ditambah `npm-audit.log`, `pip-audit.log`, `pindai-rahasia.log`, `cek-penanda.log`, `cek-teks-ui.log`.
Ringkasan dan penjelasan temuan: `docs/CHECKLIST_100.md` bagian 1.
