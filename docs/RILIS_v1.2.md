# NaraVisi 1.2.x — catatan rilis (1.2.1 di GitHub Release, 1.2.2 siap)

NaraVisi adalah extension Microsoft Edge & Google Chrome yang mendeskripsikan gambar di halaman web dengan AI,
lalu membacakannya untuk pengguna tunanetra dan low-vision. Tekan **Alt+Shift+K**, pilih gambar, tekan **Enter**.

> Rilis ini untuk uji coba (tugas IPPL). Pembayaran Premium memakai **Midtrans Sandbox**, jadi tidak ada uang sungguhan.

## Berkas

| Berkas | Untuk |
|---|---|
| `naravisi-extension-1.2.1.zip` | pasang manual (Chrome/Edge, mode pengembang). ID tetap: `lmiclmfijkhmammedbldehbpbbfmhhme`. Sudah di <https://github.com/F78RIF/naravisi/releases/tag/v1.2.1> |
| `naravisi-extension-1.2.2.zip` | sama, versi 1.2.2 (dibuat 3 Des 2026, API ngrok). Unggah sendiri: `gh release create v1.2.2 "dist/naravisi-extension-1.2.2.zip" --title "NaraVisi 1.2.2" --notes-file "dist/RILIS-1.2.2.md"` |
| `naravisi-extension-1.2.2-edge.zip` | paket toko (tanpa `key`) untuk Chrome Web Store / Edge Add-ons — **baru diunggah setelah peninjauan 1.2.1 selesai** |
| SHA-256 | lihat `dist/RILIS-1.2.1.md` dan `dist/RILIS-1.2.2.md` yang dibuat saat build |

Paket `-edge.zip` **tidak** diunggah ke Releases; paket itu hanya untuk toko (Chrome Web Store / Edge Add-ons).

## Server & jadwal

- Alamat API yang tertanam di ZIP: `https://lapped-observant-quirk.ngrok-free.dev/api/v1` (server di laptop
  pengembang + ngrok, MySQL lokal; Back4app tidak lagi dipakai sebagai server tetap).
- **Jadwal server selama masa uji: setiap hari 08.00–22.00 WITA (07.00–21.00 WIB).** Di luar jam itu daftar, masuk,
  dan deskripsi AI tidak bisa dipakai.
- Status server: buka `https://lapped-observant-quirk.ngrok-free.dev/api/v1/health` → `"status":"ok"`.

## Chrome Web Store

- Item **NaraVisi 1.2.1** (ID `hnkmbjadckjfebebneacogbgeldiffkn`) diunggah 3 Desember 2026 dengan paket `--toko`
  (tanpa `key`). Status: **menunggu peninjauan**. Tautan toko dibagikan setelah item terbit.
- ID toko berbeda dari ID ZIP (`lmiclmfijkhmammedbldehbpbbfmhhme`); keduanya sudah ada di `ALLOWED_ORIGINS` server.
- Versi baru untuk toko diunggah **setelah** peninjauan 1.2.1 selesai, agar antrean peninjauan tidak diulang. Paket
  1.2.2 (`dist/naravisi-extension-1.2.2-edge.zip`) sudah dibuat 3 Des 2026 dan menunggu giliran itu.

## Privasi

Kebijakan privasi: <https://f78rif.github.io/naravisi/privasi.html> (situs: <https://f78rif.github.io/naravisi/>).

## Yang baru di 1.2.x

**1.2.2 (3 Desember 2026): simpan otomatis jenis suara**

- Jenis suara (Premium) tersimpan otomatis saat dipilih, lalu NaraVisi membacakan "Pengaturan disimpan." dengan suara
  itu. Dulu pilihan baru berlaku setelah klik **Simpan pengaturan** (temuan uji TB-04); tombol itu tetap ada.
- Server: peringatan saat `backend/.env` menulis kunci yang sama dua kali (mis. `ALLOWED_ORIGINS`), dan daftar origin
  CORS yang dipakai ditampilkan saat start (temuan TB-07).
- `npm run db:penguji -- --reset-sandi` untuk mengganti sandi akun penguji yang sudah ada (temuan TB-06).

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
- Dashboard Admin di `https://lapped-observant-quirk.ngrok-free.dev/admin/`.

## Cara memasang (ZIP)

1. Unduh `naravisi-extension-1.2.1.zip`, lalu ekstrak ke folder tetap (jangan dihapus setelah dipasang).
2. Buka `edge://extensions` atau `chrome://extensions`, lalu nyalakan **Mode pengembang / Developer mode**.
3. Klik **Muat yang belum dikemas / Load unpacked**, lalu pilih folder hasil ekstrak (yang berisi `manifest.json`).
4. Halaman Selamat Datang terbuka. Daftar akun, lalu buka situs berita dan tekan **Alt+Shift+K**.

Panduan lengkap dengan langkah pembaca layar: `docs/PASANG_EXTENSION.md`.

## Batasan layanan gratis

| Layanan | Batasan |
|---|---|
| Server ngrok (laptop pengembang) | hanya menyala 08.00–22.00 WITA; paket gratis ngrok punya batas pemakaian bulanan |
| Google Gemini (gratis) | kuota kecil per menit & per hari. Saat habis: OpenRouter (bila diisi), lalu pengenalan di perangkat |
| OpenRouter model `:free` | batas per menit & per hari kecil; model gratis bisa berganti |
| Kuota pengguna Gratis | 10 deskripsi/hari, reset 00.00 WITA |
| Midtrans | **Sandbox**: simulasi saja, tanpa uang sungguhan |

## Bantu uji NaraVisi

Isi kuesioner setelah mencoba: **[TAUTAN GOOGLE FORM — diisi pemilik proyek]**

Laporkan masalah lewat tab **Issues** di repositori ini, atau dari panel NaraVisi (tombol "Laporkan deskripsi").
