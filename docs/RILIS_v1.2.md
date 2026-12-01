# NaraVisi 1.2.1 — catatan rilis

NaraVisi adalah extension Microsoft Edge & Google Chrome yang mendeskripsikan gambar di halaman web dengan AI,
lalu membacakannya untuk pengguna tunanetra dan low-vision. Tekan **Alt+Shift+K**, pilih gambar, tekan **Enter**.

> Rilis ini untuk uji coba (tugas IPPL). Pembayaran Premium memakai **Midtrans Sandbox**, jadi tidak ada uang sungguhan.

## Berkas

| Berkas | Untuk |
|---|---|
| `naravisi-extension-1.2.1.zip` | pasang manual (Chrome/Edge, mode pengembang). ID tetap: `lmiclmfijkhmammedbldehbpbbfmhhme` |
| SHA-256 | lihat `dist/RILIS-1.2.1.md` yang dibuat saat build |

Paket `-edge.zip` **tidak** diunggah ke Releases; paket itu hanya untuk Microsoft Edge Add-ons.

## Server

- Alamat API: `https://NAMA.b4a.run/api/v1` ← **ganti dengan alamat Back4app sebenarnya**, lalu build ulang ZIP
  (`docs/DEPLOY_GRATIS.md` bagian 6) sebelum diunggah.
- Status server: buka `https://NAMA.b4a.run/api/v1/health`.

## Yang baru di 1.2.x

**1.2.1 (1 Desember 2026): tahan kuota AI habis**

- Saat kuota Gemini habis (429), server langsung memakai penyedia AI cadangan (OpenRouter, bila diisi) tanpa menunggu,
  dan Gemini tidak dipanggil lagi sampai kuotanya pulih.
- Saat semua AI cloud penuh, kuota harian Anda **tidak terpakai**. NaraVisi membacakan "Layanan AI sedang penuh. Saya
  bacakan hasil pengenalan di perangkat Anda." lalu hasil pengenalan di perangkat (benda, warna, tulisan, kode QR).
- Gambar yang sama tidak diproses AI dua kali: server menyimpan sidik (hash) gambar dan teksnya di memori paling lama
  24 jam. Berkas gambar tetap tidak disimpan.
- Server mengirim header HSTS untuk koneksi HTTPS.

**1.2.0 (30 November 2026): server online gratis**

- Server online di Back4app Containers. Bila server sedang dinyalakan, NaraVisi membacakan "Server sedang dinyalakan,
  tunggu sebentar" lalu mencoba lagi otomatis (±90 detik).
- Basis data online TiDB Cloud (koneksi TLS).

**Fitur utama (sejak 1.0–1.1)**

- Deskripsi gambar berbahasa Indonesia oleh Google Gemini, dengan jenis gambar (foto, grafik, dokumen, dll.) dan
  tulisan di dalam gambar.
- Pengenalan di perangkat tanpa internet: benda, warna dominan, tulisan (OCR), kode QR/barcode.
- Mode Baca Berurutan, pemandu suara, riwayat deskripsi, laporan deskripsi salah, pengaturan suara & pintasan.
- Premium (Midtrans Sandbox): kuota tanpa batas & riwayat lebih lama.
- Dashboard Admin di `https://NAMA.b4a.run/admin/`.

## Cara memasang (ZIP)

1. Unduh `naravisi-extension-1.2.1.zip`, lalu ekstrak ke folder tetap (jangan dihapus setelah dipasang).
2. Buka `edge://extensions` atau `chrome://extensions`, lalu nyalakan **Mode pengembang / Developer mode**.
3. Klik **Muat yang belum dikemas / Load unpacked**, lalu pilih folder hasil ekstrak (yang berisi `manifest.json`).
4. Halaman Selamat Datang terbuka. Daftar akun, lalu buka situs berita dan tekan **Alt+Shift+K**.

Panduan lengkap dengan langkah pembaca layar: `docs/PASANG_EXTENSION.md`.

## Batasan layanan gratis

| Layanan | Batasan |
|---|---|
| Back4app Containers Free | 0,25 CPU, 256 MB RAM. Lewat jatah bulanan → kontainer diblokir sampai bulan berikutnya. Respons pertama setelah lama sepi bisa lebih lambat |
| Google Gemini (gratis) | kuota kecil per menit & per hari. Saat habis: OpenRouter (bila diisi), lalu pengenalan di perangkat |
| OpenRouter model `:free` | batas per menit & per hari kecil; model gratis bisa berganti |
| TiDB Cloud Starter | 5 GiB & 50 juta Request Unit/bulan |
| Kuota pengguna Gratis | 10 deskripsi/hari, reset 00.00 WITA |
| Midtrans | **Sandbox**: simulasi saja, tanpa uang sungguhan |

## Bantu uji NaraVisi

Isi kuesioner setelah mencoba: **[TAUTAN GOOGLE FORM — diisi pemilik proyek]**

Laporkan masalah lewat tab **Issues** di repositori ini, atau dari panel NaraVisi (tombol "Laporkan deskripsi").
