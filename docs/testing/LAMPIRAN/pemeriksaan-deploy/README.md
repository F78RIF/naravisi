# Pemeriksaan keamanan deploy — 30 November 2026

| Berkas | Hasil |
|---|---|
| `npm-audit.log` | backend, e2e, akar repo: **0 kerentanan** |
| `pip-audit.log` | image server online (tanpa BLIP): **0 kerentanan**. Venv laptop: `transformers` 4.57.6 (risiko diterima, `docs/PENGUJIAN.md` 3b; tidak ada di image server online) dan `tornado` 6.6 (hanya dibawa Jupyter untuk notebook, bukan dependensi layanan; perbaiki dengan `pip install -U tornado` di venv) |
| `pindai-rahasia.log` | 1 temuan di riwayat commit `5ec5bd1` = nilai palsu tes (`kunci-sandbox-palsu-uji`), bukan kunci sungguhan; tidak ada `.env` dilacak |
