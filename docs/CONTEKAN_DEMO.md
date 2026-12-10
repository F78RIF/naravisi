# Contekan Demo NaraVisi (1 halaman)

Versi 1.2.6 · SRS/SDD v1.3 · Naskah lengkap & checklist gladi: `docs/NASKAH_DEMO.md`.

## Sebelum mulai (15 menit)

1. Tutup aplikasi berat (laptop 8 GB: BLIP butuh ±1,5 GB RAM bebas). Speaker menyala.
2. `powershell -ExecutionPolicy Bypass -File scripts\start-demo.ps1 -Contoh` → tunggu dua kali "siap".
3. `http://127.0.0.1:8000/health` → `provider: gemini`, `fallback_ready: true` (bila `false`, demo tetap jalan; cadangan
   lokal yang dibacakan).
4. Chrome → `chrome://extensions` → NaraVisi aktif → popup: titik hijau "Server terhubung".
5. Pemanasan: deskripsikan 1 gambar di `http://127.0.0.1:8080/halaman-uji.html` (permintaan pertama lebih lambat).
6. Siapkan akun pengguna demo baru (mis. `demo@naravisi.id`) dan akun Admin dari `backend/.env`. Jangan tampilkan `.env`.

## Alur (8–10 menit)

| # | Lakukan | Ucapkan (singkat) | Kebutuhan |
|---|---|---|---|
| 1 | Popup → **Daftar** | "Akun baru otomatis Gratis, 10 deskripsi per hari." | RF-01 |
| 2 | Buka artikel berita → **Alt+Shift+K** (atau ucapkan **"deteksi"** bila perintah suara aktif) | "Gambar dipindai sesuai urutan baca pembaca layar; ikon diabaikan; bisa juga dipicu dengan suara 'deteksi'." | RF-06..08, PF-12 |
| 3 | **↓** lalu **Enter** | "Dalam 1 detik terdengar gambaran dari perangkat sendiri, lalu deskripsi lengkap dari AI." | RF-09..12, PF-05 |
| 4 | **Spasi**, **R**, **S**, **Esc** | "Semua lewat keyboard; fokus kembali ke halaman." | RF-12, RNF-03 |
| 5 | Halaman uji lapis lokal: poster & kode QR | "Tulisan dan QR dibaca offline; tautan QR hanya domainnya, dibuka setelah konfirmasi." | PF-06, PF-07, PF-08 |
| 6 | Matikan ai-service → Enter | "Tanpa AI tetap ada 'Deskripsi sederhana', kuota tidak berkurang." | RNF-12, cadangan |
| 7 | **L** → pilih alasan → Kirim | "Deskripsi keliru bisa dilaporkan." | RF-20 |
| 8 | Popup → **Riwayat** → Putar ulang | "Gratis menyimpan 7 hari." | RF-13..16 |
| 9 | **Pengaturan** → kecepatan / jenis suara (`Google Bahasa Indonesia` / `Microsoft Andika`) → Coba suara | "Pengaturan hanya menampilkan layanan online & suara; nada & jenis suara khusus Premium dan langsung tersimpan ke `chrome.storage`." | RF-17..19 |
| 10 | **Premium** → Beli → bayar **Sandbox/SIMULASI** → Cek status | "Pembayaran diverifikasi tiga lapis; ini Sandbox, tanpa uang sungguhan." | RF-23..26 |
| 11 | `localhost:3000/admin/` → Pengguna → Laporan → Tinjau | "Admin terakhir tidak bisa dihapus; hapus pengguna wajib ketik email." | RF-21, 22, 27..30 |
| 12 | Slide hasil | "30/30 RF; 150 kasus black box, 140 lulus otomatis, 9 menunggu uji manual; 7 fungsi white box." | – |

## Bila ada masalah

| Masalah | Tindakan |
|---|---|
| AI lambat/mati | Tunjukkan cadangan lokal (langkah 6); video cadangan `e2e/demo/naravisi-demo.mp4` |
| Internet mati | Pakai `http://127.0.0.1:8080/halaman-uji-lapis-lokal.html` |
| Midtrans Sandbox gagal | Kosongkan `MIDTRANS_SERVER_KEY`, restart backend → halaman SIMULASI |
| Suara tidak keluar | Tunjukkan teks di panel; cek Pengaturan → Coba suara |
| Pintasan tidak jalan | `chrome://extensions/shortcuts` |

## Jawaban cepat

- **Gambar disimpan?** Tidak. Hanya URL & teks (RNF-13). Lapis lokal tidak mengirim gambar ke mana pun (RNF-14).
- **Ke mana gambar dikirim?** Server NaraVisi → Gemini (atau OpenRouter/Hugging Face bila Gemini gagal dan kuncinya diisi) → BLIP di server sendiri (RNF-15).
- **AI gagal, kuota berkurang?** Tidak; kuota dipesan lalu dikembalikan.
- **≤ 5 detik tercapai?** Dengan BLIP ya (p50 2,8 dtk); dengan Gemini belum (p50 10,2 dtk). Kilat lokal menutup jeda itu.
- **Yang belum:** uji manual NVDA, mikrofon nyata (PF-12 Web Speech API), suara nyata (`Google Bahasa Indonesia` / `Microsoft Andika`), Sandbox, dan pengguna tunanetra.
