# Uji Pengguna NaraVisi (bukti aplikasi dipakai orang lain)

Dokumen ini dipakai untuk mengumpulkan bukti bahwa NaraVisi yang **sudah online** dipakai dan dinilai oleh orang lain
(syarat dosen). Semua kolom hasil **sengaja kosong**: diisi setelah uji benar-benar dijalankan. Jangan mengisi data
karangan. Pesan ajakan siap kirim: `docs/PESAN_PENGUJI.md`.

Diperbarui 3 Desember 2026: server tetap ngrok + jadwal server, pemasangan dari GitHub Release / Chrome Web Store,
pertanyaan Google Form disederhanakan.

Bukti yang dikumpulkan:

1. Tabel rekap penguji (bagian 5) yang terisi.
2. Ekspor jawaban Google Form (bagian 4) — CSV/PDF dari tab *Responses* (nama/kontak disensor bila ada).
3. Screenshot **Dashboard Admin → Ringkasan pemakaian** (jumlah pengguna terdaftar & deskripsi per hari) sebelum dan
   sesudah masa uji. Kartu ini hanya berisi angka gabungan, tanpa nama/email, sehingga aman dilampirkan.
4. (Opsional) ulasan di listing Chrome Web Store setelah item terbit.

## 1. Persiapan (pengelola)

| # | Yang disiapkan | Selesai? |
|---|---|---|
| 1 | Server tetap menyala sesuai jadwal (bagian 1.1): `https://lapped-observant-quirk.ngrok-free.dev/api/v1/health` → `"status":"ok"` | |
| 2 | Extension tersedia: ZIP di GitHub Release <https://github.com/F78RIF/naravisi/releases/tag/v1.2.1>; tautan Chrome Web Store **hanya bila item sudah terbit** (status 3 Des 2026: menunggu peninjauan) | |
| 3 | Panduan pasang dibagikan: `docs/PASANG_EXTENSION.md` atau halaman Cara Pakai di <https://f78rif.github.io/naravisi/> | |
| 4 | Google Form dibuat dari pertanyaan bagian 4; tautannya diisi di `docs/PESAN_PENGUJI.md` (`<LINK_GOOGLE_FORM>`) | |
| 5 | Screenshot Ringkasan pemakaian **sebelum** uji diambil (`LAMPIRAN/manual/deploy/18a-ringkasan-sebelum.png`) | |
| 6 | Persetujuan peserta: yang diuji aplikasinya; akun uji bisa dihapus kapan saja (Profil → Hapus akun); kebijakan privasi <https://f78rif.github.io/naravisi/privasi.html> | |

Penguji memakai **akun sendiri** (daftar di popup). Jangan meminta sandi penguji. Pembayaran Premium hanya **Midtrans
Sandbox**: penguji memakai simulator Sandbox, tidak ada uang sungguhan.

### 1.1 Jadwal server

Server NaraVisi berjalan di laptop pengembang dan dibuka ke internet lewat ngrok (`scripts\start-online-ngrok.ps1`).
Selama masa uji server dinyalakan **setiap hari pukul 08.00–22.00 WITA** (07.00–21.00 WIB). Di luar jam itu daftar,
masuk, dan deskripsi AI tidak bisa dipakai; minta penguji mencoba lagi di dalam jadwal.

## 2. Skenario untuk penguji

Bacakan/berikan tugas satu per satu (atau penguji mengerjakan sendiri dari pesan WhatsApp). Pengamat hanya mencatat;
bantu hanya bila penguji macet > 2 menit (catat "Dibantu"). Waktu dihitung dari tugas dimulai sampai selesai.

| # | Tugas | Berhasil bila |
|---|---|---|
| S1 | **Pasang NaraVisi**: (a) ZIP dari GitHub Release → ekstrak → `chrome://extensions` / `edge://extensions` → Mode pengembang → *Load unpacked*; atau (b) dari Chrome Web Store **bila sudah terbit** → *Tambahkan ke Chrome* | tab "Selamat datang NaraVisi" terbuka & sambutan terdengar |
| S2 | **Daftar** akun baru dari popup / halaman selamat datang | masuk otomatis, nama tampil di popup |
| S3 | **Keluar**, lalu **masuk** lagi | masuk berhasil |
| S4 | Buka situs berita atau Wikipedia (mis. `id.wikipedia.org/wiki/Kucing`), tekan **Alt+Shift+K** | panel terbuka, "N gambar ditemukan" terdengar |
| S5 | **Pilih gambar** dengan panah bawah, tekan **Enter** | deskripsi tampil sebagai teks |
| S6 | **Dengarkan deskripsi**; tekan Spasi (jeda), R (ulang), S (berhenti) | suara terdengar & kontrol bekerja |
| S7 | Buka **Riwayat** (popup → Riwayat), putar ulang satu deskripsi | deskripsi tadi ada beserta alamat halamannya & dibacakan |
| S8 | **Pengaturan suara**: ubah kecepatan, tekan "Coba suara", lalu **Simpan pengaturan** | kecepatan terdengar berubah; "Pengaturan berhasil disimpan." |
| S9 | (Opsional) **Premium Sandbox**: popup → Premium → Beli → bayar di simulator Sandbox → Cek status | status Premium + "Berlaku hingga" |

Pada versi 1.2.2 ke atas, akun Premium yang memilih **Jenis suara** langsung tersimpan dan mendengar "Pengaturan
disimpan." tanpa menekan Simpan.

Simulator Sandbox (QRIS): setelah halaman Snap Sandbox terbuka dan QRIS dipilih, salin URL gambar QR lalu tempel di
<https://simulator.sandbox.midtrans.com/qris/index> → **Scan QR** → **Pay** (langkah rinci: `docs/testing/PANDUAN_UJI_MANUAL.md`
bagian BB-25-11).

## 3. Lembar pengamatan per penguji (salin satu per orang, bila diamati langsung)

Kode penguji: ______ · Tanggal & jam (WITA): ______ · Perangkat & OS: ______ · Browser & versi: ______ · Pembaca layar: ______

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

## 4. Pertanyaan Google Form (salin apa adanya)

Judul: **Uji Coba NaraVisi**. Deskripsi Form: *"Terima kasih sudah mencoba NaraVisi, extension pembaca gambar untuk
tunanetra. Jawaban dipakai untuk tugas mata kuliah IPPL dan tidak dibagikan dengan nama Anda. Jangan menulis email,
nomor HP, atau sandi di form ini."* Pengaturan Form: **jangan** aktifkan "Kumpulkan alamat email".

**A. Identitas singkat (tanpa data sensitif)**

1. Nama panggilan atau inisial — *jawaban singkat* (wajib)
2. Kelompok — *pilihan: Mahasiswa / Pengguna tunanetra atau low-vision / Pendamping tunanetra / Umum* (wajib)

**B. Perangkat**

3. Perangkat — *pilihan: Laptop/PC Windows / Laptop macOS / Laptop/PC Linux / Lainnya* (wajib)
4. Browser — *pilihan: Google Chrome / Microsoft Edge / Lainnya* (wajib)
5. Memakai pembaca layar? — *pilihan: Tidak / NVDA / Narator / JAWS / Lainnya* (wajib)
6. Cara memasang — *pilihan: ZIP dari GitHub Release / Chrome Web Store* (wajib)

**C. Berhasil atau tidak**

7. Apakah Anda berhasil memasang NaraVisi? — *pilihan: Ya, sendiri / Ya, dengan bantuan / Tidak* (wajib)
8. Apakah Anda berhasil memakai Alt+Shift+K lalu mendengar deskripsi gambar? — *pilihan: Ya / Ya, setelah beberapa kali mencoba / Tidak* (wajib)
9. Bila "Tidak", di langkah mana Anda berhenti? — *jawaban singkat* (opsional)

**D. Penilaian (skala linier 1–5: 1 = sangat buruk, 5 = sangat baik)** — semua wajib

10. **Kemudahan** memakai NaraVisi
11. **Kejelasan suara** saat deskripsi dibacakan
12. **Ketepatan deskripsi** dengan isi gambar
13. **Kecepatan** deskripsi muncul
14. **Kepuasan** secara keseluruhan

**E. Saran**

15. Saran atau masalah yang Anda temui — *paragraf* (opsional)

## 5. Tabel rekap penguji

Isi satu baris per jawaban Form/sesi. Kolom 10–14 = nilai pertanyaan Form nomor 10–14. "Rata-rata" = rata-rata
kelima nilai itu.

| No | Inisial | Tanggal | Browser | Cara pasang | Pasang? (7) | Alt+Shift+K? (8) | Kemudahan (10) | Suara (11) | Ketepatan (12) | Kecepatan (13) | Kepuasan (14) | Rata-rata | Saran utama |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | | | | | | | | | | | | | |
| 2 | | | | | | | | | | | | | |
| 3 | | | | | | | | | | | | | |
| 4 | | | | | | | | | | | | | |
| 5 | | | | | | | | | | | | | |
| 6 | | | | | | | | | | | | | |
| 7 | | | | | | | | | | | | | |
| 8 | | | | | | | | | | | | | |
| 9 | | | | | | | | | | | | | |
| 10 | | | | | | | | | | | | | |

**Ringkasan (diisi setelah masa uji):**

| Ukuran | Nilai |
|---|---|
| Jumlah penguji | |
| Berhasil memasang (Ya, sendiri + dengan bantuan) | |
| Berhasil Alt+Shift+K → deskripsi | |
| Rata-rata kemudahan / suara / ketepatan / kecepatan / kepuasan | |
| Masalah yang paling sering muncul | |
| Perbaikan yang direncanakan | |

Setelah terisi: perbarui DP-13 di `docs/testing/BLACKBOX_NaraVisi.md` bagian 6.

## 6. Bukti dari Dashboard Admin

1. Buka `https://lapped-observant-quirk.ngrok-free.dev/admin/`, masuk dengan akun Admin.
2. Kartu **Ringkasan pemakaian** di atas: Pengguna terdaftar, Pengguna aktif, Pengguna Premium, Total deskripsi
   berhasil, dan tabel **Deskripsi per hari** 14 hari terakhir (zona WITA).
3. Tekan **Muat ulang ringkasan**, lalu ambil screenshot (Win+Shift+S) **sebelum** dan **sesudah** masa uji:
   `LAMPIRAN/manual/deploy/18a-ringkasan-sebelum.png`, `18b-ringkasan-sesudah.png`. Jangan memotret tab Pengguna
   (berisi email).

Data yang sama tersedia sebagai JSON untuk Admin: `GET /api/v1/admin/stats?hari=14` (perlu token Admin).
