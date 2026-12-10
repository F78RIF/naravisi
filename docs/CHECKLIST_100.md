# Checklist Pengumpulan 100% — NaraVisi (IPPL)

Pembaruan: 29 November 2026. **✅** = sudah ada di repo dan diperiksa · **☐** = tugas Anda (belum bisa dikerjakan
otomatis atau butuh keputusan/penilaian manusia).

## 1. Hasil pemeriksaan akhir (29 November 2026)

Log mentah: `docs/testing/LAMPIRAN/pemeriksaan-akhir/`.

| Pemeriksaan | Hasil | Bukti |
|---|---|---|
| Tes backend | **192/192 lulus** | `backend-test-coverage.log` |
| Coverage backend | statement **94,49%**, branch **90,64%**, function **93,50%** | `backend-test-coverage.log` |
| Tes ai-service | **121/121 lulus** + 22 subtes | `ai-service-pytest.log` |
| Coverage ai-service | ≈ 90% baris folder `app/` (modul `trace`; pytest-cov tidak terpasang, branch tidak terukur). Diukur pagi ini; kode ai-service tidak berubah sesudahnya | `../ai-service-coverage-trace.txt` |
| Tes unit logika extension | **52/52 lulus** | `extension-unit.log` |
| Coverage logika extension | statement **99,69%**, branch **91,76%**, function **100%** | `extension-unit.log` |
| Tes end-to-end (extension asli, Chromium 156) | **131/131 lulus**, audit axe-core 15× (39 aturan WCAG 2.x A/AA) | `e2e.log` |
| Penanda kode | 30/30 RF punya penanda & tes; PF-01..PF-13 punya penanda & tes | `cek-penanda.log` |
| `npm audit` (backend, e2e, akar repo) | **0 kerentanan** di ketiganya | `npm-audit.log` |
| `pip-audit` (ai-service/.venv) | 10 temuan di 2 paket: `transformers` 4.57.6 (9 baris; risiko diterima, lihat `docs/PENGUJIAN.md` 3b) dan **baru:** `tornado` 6.6 CVE-2026-126347 (perbaikan 6.6.1). `tornado` hanya dependensi pengembangan lewat `ipykernel` (notebook), tidak dipakai layanan. `torch` +cpu tidak bisa diaudit | `pip-audit.log` |
| Pindai rahasia (237 berkas + 79 commit) | Berkas saat ini: **0**. Riwayat: **1 pola** "Midtrans key" di commit `5ec5bd1` `backend/test/production.test.js` — nilai **palsu untuk tes** (9 karakter, berisi kata "uji"), sudah diganti di `8093c98`; bukan kunci asli. Riwayat tidak ditulis ulang | `pindai-rahasia.log` |
| Teks "uji coba/tiruan/demo" di tampilan pengguna | **Tidak ada.** Kata "tiruan/fake" hanya di kait tes otomatis (`globalThis.naraVisi.fake…`). Label **SIMULASI** di halaman bayar hanya ada di mode pengembangan (rute tidak didaftarkan di production); label "Model contoh (pengembangan)" hanya muncul bila server sengaja memakai provider `mock` (ditolak di production) | `cek-teks-ui.log` |

## 2. Yang dikumpulkan

### Repo & aplikasi
- ✅ Kode extension, backend, ai-service; versi 1.1.0; `README.md` akhir (fitur RF + PF, arsitektur, instal, start-demo, pintasan, akun demo, Midtrans Sandbox, keamanan & privasi, keterbatasan)
- ✅ Semua tes otomatis lulus (bagian 1)
- ✅ `docs/MATRIKS_KETERLACAKAN.md` (RF/PF → use case → kode → black box → white box → status), `docs/PETA_KODE.md`
- ☐ Paket extension ZIP: `npm run build:extension` → `dist/naravisi-extension-1.1.0.zip` (`dist/` tidak masuk git; buat ulang sebelum mengumpulkan bila diminta)
- ☐ `git push` sendiri setelah memeriksa semua commit

### SRS & SDD v1.3
- ✅ `docs/srs-sdd/SRS_NaraVisi_v1.3.docx` + `.pdf` (44 halaman), `SDD_NaraVisi_v1.3.docx` + `.pdf` (70 halaman)
- ✅ Riwayat Revisi baris 1.2 & 1.3, Lampiran B (v1.1 → v1.2) dan Lampiran C (v1.2 → v1.3)
- ✅ Sumber diagram + PNG di `docs/srs-sdd/diagram/` (lihat `README.md` di folder itu)
- ☐ Periksa kolom **Nama** di Riwayat Revisi (diisi "Rifat Arifaldo" sesuai sampul); ganti bila revisi dicatat atas nama anggota lain
- ☐ Gambar ulang di draw.io agar seragam: `arsitektur-v1.3.png`, `cadangan-v1.3.png`, `act-gbr04-v1.3.png` (opsional `seq-gbr04-v1.3.png`); lalu ganti gambarnya di Word dan ekspor ulang PDF
- ☐ (Opsional) gambar ulang Sequence UC-PRM-03 dan UC-ADM-04 sesuai Lampiran B SDD

### Dokumen pengujian
- ✅ `docs/testing/BLACKBOX_NaraVisi.md` + `.docx` (150 kasus: 140 lulus, 0 gagal, 9 [UJI MANUAL], 1 belum diuji/PF-12)
- ✅ `docs/testing/WHITEBOX_NaraVisi.md` + `.docx` (7 fungsi, V(G) 6/15/5/9/7/9/4, 53 jalur layak lulus)
- ✅ `docs/testing/LAMPIRAN/` (log, coverage, pemeriksaan akhir)
- ✅ `docs/testing/PANDUAN_UJI_MANUAL.md`
- ☐ Setelah uji manual: isi Hasil Aktual & Status di `BLACKBOX_NaraVisi.md`, perbarui Ringkasan, buat ulang `.docx`
  (`python -I scripts/md_ke_docx.py docs/testing/BLACKBOX_NaraVisi.md docs/testing/BLACKBOX_NaraVisi.docx --landscape`; bila disimpan lewat Word, jalankan lagi dengan `--bersihkan`)

### Uji manual + screenshot (tugas Anda)
- ☐ BB-08-02 & BB-12-02 — NVDA + suara nyata (panduan bagian 1)
- ☐ BB-10-06 — 10 gambar berita dengan Gemini asli (bagian 2)
- ☐ BB-25-11 & BB-25-12 — **Midtrans Sandbox** + simulator QRIS (bagian 3)
- ☐ BB-PF01-04 — suara pemandu (bagian 4)
- ☐ BB-PF04-04 — Gemini gagal → BLIP asli (bagian 5)
- ☐ BB-PF10-02 — uji modul Florence-2 offline (pemicu internal; opsi unduh dihapus dari UI Pengaturan pada v1.2.6)
- ☐ BB-PF11-02 — Gemini Nano di Chrome, bila perangkat mendukung (bagian 7)
- ☐ Simpan screenshot/rekaman ke `docs/testing/LAMPIRAN/manual/` dengan nama sesuai daftar periksa di panduan bagian 8
- ☐ (Disarankan) M-05 uji bersama pengguna tunanetra dan M-06 MySQL sungguhan di `docs/PENGUJIAN.md` bagian 4

### Video & presentasi
- ✅ Video cadangan otomatis `e2e/demo/naravisi-demo.mp4` (model AI disimulasikan, tanpa suara) — buat ulang dengan `cd e2e && npm run demo` bila perlu
- ☐ Rekam video demo dengan suara nyata mengikuti `docs/CONTEKAN_DEMO.md`
- ☐ Slide presentasi: perbarui angka (192/121/52/131 tes, 150 kasus black box, 7 fungsi white box, SRS/SDD v1.3) dan keterbatasan (RNF-04 dengan Gemini, PF-12 belum, uji manual)

### Contekan demo
- ✅ `docs/CONTEKAN_DEMO.md` (1 halaman) dan naskah lengkap `docs/NASKAH_DEMO.md`
- ☐ Gladi sekali dengan `scripts\start-demo.ps1 -Contoh`; siapkan akun demo & akun Admin; jangan tampilkan `.env` di layar

## 3. Keterbatasan yang perlu disampaikan dengan jujur

- RNF-04 (≤ 5 detik) belum tercapai dengan Gemini (p50 10,2 dtk); BLIP memenuhi (p50 2,8 dtk). Deskripsi kilat lokal menutup jeda.
- PF-12 perintah suara ("deteksi") diimplementasikan pada v1.2.6 menggunakan Web Speech API (`id-ID`) dengan jeda otomatis saat TTS berbicara, tanpa kartu "AI di perangkat (cadangan offline)" di UI Pengaturan; uji mikrofon nyata & pemilihan suara `Google Bahasa Indonesia` / `Microsoft Andika` menunggu uji manual.
- 9 kasus black box dan uji pengguna tunanetra belum dijalankan manusia.
- `pip-audit`: `transformers` < 5 (risiko diterima) dan `tornado` dev-only.
