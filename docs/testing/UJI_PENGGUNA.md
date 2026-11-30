# Uji Pengguna NaraVisi (bukti aplikasi dipakai orang lain)

Dokumen ini dipakai untuk mengumpulkan bukti bahwa NaraVisi yang **sudah ter-deploy** dipakai dan dinilai oleh orang
lain (syarat dosen). Semua kolom hasil **sengaja kosong**: diisi setelah uji benar-benar dijalankan. Jangan mengisi
data karangan.

Bukti yang dikumpulkan:

1. Tabel rekap penguji (bagian 5) yang terisi.
2. Ekspor jawaban Google Form (bagian 4) — CSV/PDF dari tab *Responses*.
3. Screenshot **Dashboard Admin → Ringkasan pemakaian** (jumlah pengguna terdaftar & deskripsi per hari) sebelum dan
   sesudah sesi uji. Kartu ini hanya berisi angka gabungan, tanpa nama/email, sehingga aman dilampirkan.
4. (Opsional) ulasan di halaman listing Microsoft Edge Add-ons.

## 1. Persiapan (pengelola)

| # | Yang disiapkan | Selesai? |
|---|---|---|
| 1 | Server online menjawab: `https://<alamat-server>/api/v1/health` → `"status":"ok"` | |
| 2 | Extension tersedia: tautan Edge Add-ons **atau** ZIP di GitHub Releases | |
| 3 | Panduan pasang dibagikan: `docs/PASANG_EXTENSION.md` (atau halaman Cara Pakai di GitHub Pages) | |
| 4 | Google Form dibuat dari pertanyaan bagian 4 | |
| 5 | Screenshot Ringkasan pemakaian **sebelum** uji diambil (`bukti/ringkasan-sebelum.png`) | |
| 6 | Persetujuan peserta: jelaskan bahwa yang diuji aplikasinya, data akun uji bisa dihapus kapan saja (Profil → Hapus akun) | |

Penguji memakai **akun sendiri** (daftar di popup). Jangan meminta sandi penguji. Pembayaran Premium hanya **Midtrans
Sandbox**: penguji memakai simulator QRIS Sandbox, tidak ada uang sungguhan.

## 2. Skenario untuk penguji

Bacakan/berikan tugas satu per satu. Pengamat hanya mencatat; bantu hanya bila penguji macet > 2 menit (catat
"Dibantu"). Waktu dihitung dari tugas dibacakan sampai selesai.

| # | Tugas | Berhasil bila |
|---|---|---|
| S1 | Pasang NaraVisi dari Edge Add-ons atau ZIP | tab "Selamat datang NaraVisi" terbuka & sambutan terdengar |
| S2 | **Daftar** akun baru dari popup / halaman selamat datang | masuk otomatis, nama tampil di popup |
| S3 | **Keluar**, lalu **masuk** lagi | masuk berhasil |
| S4 | Buka situs berita (mis. antaranews.com), tekan **Alt+Shift+K** | panel terbuka, "N gambar ditemukan" terdengar |
| S5 | **Pilih gambar** ke-2 dengan panah bawah, tekan **Enter** | deskripsi tampil sebagai teks |
| S6 | **Dengarkan deskripsi**; tekan Spasi (jeda), R (ulang), S (berhenti) | suara terdengar & kontrol bekerja |
| S7 | Buka **Riwayat** (popup → Riwayat), putar ulang satu deskripsi | deskripsi tadi ada & dibacakan |
| S8 | **Pengaturan suara**: ubah kecepatan, tekan "Coba suara" | kecepatan terdengar berubah |
| S9 | **Premium Sandbox**: popup → Premium → Beli → bayar dengan simulator QRIS Sandbox → Cek status | status menjadi Premium |
| S10 | (Bila server sedang tidur) perhatikan pesan "Server sedang dinyalakan, tunggu sebentar" | permintaan berhasil sendiri setelah menunggu |

Simulator QRIS Sandbox: setelah halaman Snap Sandbox terbuka dan QRIS dipilih, salin URL gambar QR lalu tempel di
<https://simulator.sandbox.midtrans.com/qris/index> → **Scan QR** → **Pay** (langkah rinci: `docs/testing/PANDUAN_UJI_MANUAL.md`
bagian BB-25-11).

## 3. Lembar pengamatan per penguji (salin satu per orang)

Kode penguji: ______ · Tanggal: ______ · Perangkat & OS: ______ · Browser & versi: ______ · Pembaca layar: ______

| Tugas | Y / Dibantu / T | Waktu (dtk) | Catatan |
|---|---|---|---|
| S1 | | | |
| S2 | | | |
| S3 | | | |
| S4 | | | |
| S5 | | | |
| S6 | | | |
| S7 | | | |
| S8 | | | |
| S9 | | | |
| S10 | | | |

## 4. Kuesioner (salin ke Google Form)

Petunjuk Form: *"Terima kasih sudah mencoba NaraVisi. Jawaban dipakai untuk tugas mata kuliah dan tidak dibagikan
dengan nama Anda."* Bagian A–B wajib, C opsional.

**A. Identitas (tanpa data sensitif)**

1. Kode/inisial penguji (mis. P01) — *jawaban singkat*
2. Perangkat & sistem operasi — *pilihan: Laptop Windows / Laptop macOS / Laptop Linux / Lainnya*
3. Browser — *pilihan: Microsoft Edge / Google Chrome / Lainnya*
4. Apakah Anda memakai pembaca layar? — *pilihan: Tidak / NVDA / Narator / JAWS / Lainnya*
5. Cara memasang — *pilihan: Edge Add-ons / ZIP dari GitHub Releases*

**B. Penilaian (skala 1–5: 1 = sangat tidak setuju, 5 = sangat setuju)**

6. Memasang NaraVisi mudah.
7. Mendaftar dan masuk akun mudah.
8. Pintasan Alt+Shift+K mudah diingat dan dipakai.
9. Memilih gambar dengan panah dan Enter mudah.
10. Deskripsi gambar sesuai dengan isi gambar.
11. Suara deskripsi jelas dan nyaman didengar.
12. Kecepatan menunggu deskripsi dapat diterima.
13. Halaman Riwayat berguna.
14. Pengaturan suara mudah diubah.
15. Alur Premium (Sandbox) mudah diikuti.
16. Pesan saat ada masalah (mis. server dinyalakan) jelas.
17. Secara keseluruhan saya puas dengan NaraVisi.
18. Saya akan memakai/merekomendasikan NaraVisi.

**C. Saran (paragraf)**

19. Apa yang paling membantu?
20. Apa yang paling menyulitkan atau perlu diperbaiki?
21. Saran lain.

## 5. Tabel rekap penguji

Isi satu baris per penguji setelah sesi. "Berhasil" = jumlah tugas S1–S9 dengan hasil Y. "Skor" = rata-rata
pertanyaan 6–18.

| No | Nama/inisial | Tanggal | Perangkat & browser | Cara pasang | Berhasil (dari 9) | Dibantu | Skor rata-rata (1–5) | Komentar utama |
|---|---|---|---|---|---|---|---|---|
| 1 | | | | | | | | |
| 2 | | | | | | | | |
| 3 | | | | | | | | |
| 4 | | | | | | | | |
| 5 | | | | | | | | |
| 6 | | | | | | | | |
| 7 | | | | | | | | |
| 8 | | | | | | | | |
| 9 | | | | | | | | |
| 10 | | | | | | | | |

**Ringkasan (diisi setelah semua sesi):**

| Ukuran | Nilai |
|---|---|
| Jumlah penguji | |
| Rata-rata tugas berhasil tanpa bantuan | |
| Rata-rata skor kepuasan (pertanyaan 17) | |
| Masalah yang paling sering muncul | |
| Perbaikan yang direncanakan | |

## 6. Bukti dari Dashboard Admin

1. Buka `https://<alamat-server>/admin/`, masuk dengan akun Admin.
2. Kartu **Ringkasan pemakaian** di atas: Pengguna terdaftar, Pengguna aktif, Pengguna Premium, Total deskripsi
   berhasil, dan tabel **Deskripsi per hari** 14 hari terakhir (zona WITA).
3. Tekan **Muat ulang ringkasan**, lalu ambil screenshot (Win+Shift+S) **sebelum** dan **sesudah** sesi uji:
   `bukti/ringkasan-sebelum.png`, `bukti/ringkasan-sesudah.png`. Jangan memotret tab Pengguna (berisi email).

Data yang sama tersedia sebagai JSON untuk Admin: `GET /api/v1/admin/stats?hari=14` (perlu token Admin).
