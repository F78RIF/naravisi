# Kebijakan Privasi NaraVisi

Berlaku untuk extension NaraVisi versi 1.2.1 (Microsoft Edge & Google Chrome) dan server NaraVisi. Pembaruan terakhir: 1 Desember 2026 (server di komputer pengembang lewat ngrok, MySQL lokal; cache deskripsi tanpa gambar).

NaraVisi membantu pengguna tunanetra memahami gambar di halaman web. Dokumen ini menjelaskan data apa yang diproses,
di mana, dan untuk apa, dengan bahasa sederhana.

## 1. Yang diproses di perangkat Anda (tidak dikirim ke mana pun)

Fitur berikut berjalan **sepenuhnya di komputer Anda**, di dalam extension (dokumen offscreen). Gambar **tidak
dikirim** ke server NaraVisi, ke Google, atau ke pihak lain untuk keperluan ini. Semua pustaka, model, dan data bahasa
sudah ada di dalam extension, jadi tidak ada yang diunduh dari internet saat fitur berjalan.

| Fitur | Yang dihasilkan | Keterangan |
|---|---|---|
| Deteksi benda (PF-05) | jenis & jumlah benda, mis. "2 orang" | hanya jumlah orang yang disebut; tidak ada pengenalan wajah atau identitas |
| Warna dominan (PF-08) | maks. 2 nama warna | dihitung dari gambar yang diperkecil ke 64×64 piksel |
| Tulisan di gambar / OCR (PF-06) | teks yang terbaca, maks. 300 karakter | Tesseract.js dengan data bahasa Indonesia & Inggris di extension |
| Kode QR & barcode (PF-07) | nama domain tautan, atau teks pendek | tautan **tidak pernah dibuka otomatis**; tab baru hanya dibuka setelah Anda mengonfirmasi |

Hasil fitur lokal hanya dibacakan dan ditampilkan di panel. Hasil itu **tidak** disimpan di server dan **tidak** masuk
Riwayat. Hasilnya disimpan sementara di memori tab dan hilang saat halaman dimuat ulang atau ditutup. Setiap fitur bisa
dimatikan di **Pengaturan → Otomatis** ("Deskripsi kilat tanpa AI", "Sebutkan warna", "Baca tulisan di gambar
(offline)", "Baca kode QR").

## 2. Yang dikirim ke server NaraVisi

* **Gambar yang Anda pilih** (tekan Enter, atau Baca berurutan bila Anda menyalakannya) dikirim ke server NaraVisi
  untuk dideskripsikan oleh AI. Server **tidak menyimpan berkas gambar**. Yang disimpan di Riwayat hanya teks
  deskripsi, alamat halaman, dan alamat gambar. Agar gambar yang sama tidak diproses AI dua kali, server menyimpan
  **sidik (hash SHA-256) gambar** beserta teks deskripsinya di memori paling lama 24 jam. Gambar tidak bisa dibentuk
  ulang dari sidik itu, dan cache ini hilang saat server dinyalakan ulang.
* **Akun**: nama, email, dan kata sandi yang di-hash (tidak bisa dibaca kembali), pengaturan suara, kuota harian, dan
  laporan deskripsi yang Anda kirim.
* **Baca berurutan** bawaannya mati dan hanya aktif setelah persetujuan yang dibacakan. Mode ini tidak pernah berjalan di
  Incognito, halaman dengan kolom kata sandi, atau situs dalam daftar pengecualian (bank, dompet digital, email).

## 3. Di mana server dan data berada

* **Server NaraVisi berjalan di komputer pengembang** (laptop pengelola proyek), bukan di pusat data. Server hanya bisa
  dipakai saat komputer itu menyala, sesuai jadwal uji yang diumumkan.
* **ngrok**: server dibuka ke internet lewat tunnel ngrok (alamat `*.ngrok-free.dev`). Lalu lintas antara extension dan
  ngrok memakai HTTPS. Koneksi HTTPS itu dibuka di server ngrok, lalu diteruskan lewat tunnel terenkripsi ke komputer
  pengembang. Artinya semua permintaan (termasuk gambar yang Anda pilih, email, dan kata sandi saat masuk) **melewati
  server ngrok**, dan ngrok dapat mencatat data teknis permintaan (mis. alamat IP dan waktu) sesuai kebijakan privasi
  ngrok.
* **Basis data MySQL di komputer pengembang**: akun, pengaturan, kuota, riwayat teks, laporan, dan transaksi disimpan di
  MySQL pada komputer yang sama. Basis data tidak dibuka ke internet.
* File gambar tidak disimpan di mana pun (lihat bagian 2 untuk cache sidik gambar).

## 4. Pihak ketiga

* **Google Gemini API** (penyedia utama). Untuk setiap gambar yang Anda pilih, server mengirim ke Google:

  | Dikirim | Tidak dikirim |
  |---|---|
  | gambar yang Anda pilih (diubah ke JPEG) | nama, email, kata sandi, ID akun |
  | teks alt, keterangan gambar, dan judul halaman bila ada (masing-masing maks. 300 karakter) | alamat halaman dan alamat gambar |
  | bahasa deskripsi (Indonesia/Inggris) dan instruksi NaraVisi | riwayat, kuota, data pembayaran |

  Pada tingkat gratis Google AI Studio, **data tersebut dapat dipakai Google untuk meningkatkan produknya**.
* **OpenRouter** (cadangan, hanya bila pengelola server mengisi kuncinya di `CAPTION_CHAIN`): bila semua model Gemini
  gagal (mis. kuota habis), data yang sama seperti tabel di atas dikirim ke OpenRouter dan dapat diteruskan ke penyedia
  model di belakangnya. Ketentuan data OpenRouter dan penyedia model berlaku (model gratis bisa mencatat permintaan).
  Tanpa kunci, OpenRouter tidak pernah dipakai. Hal yang sama berlaku untuk Hugging Face Inference Providers, yang
  juga hanya dipakai bila kuncinya diisi.
* **Bila semua AI cloud penuh**, gambar tidak dikirim ke tempat lain: extension membacakan hasil pengenalan di perangkat
  Anda dan kuota Anda tidak terpakai. Model lokal BLIP (bila dinyalakan) berjalan di server NaraVisi sendiri.
* **Midtrans Sandbox** (hanya untuk mencoba pembayaran Premium): **mode uji**, tidak ada uang sungguhan yang ditagih.
  Server mengirim nomor pesanan, nama paket, nominal, serta **nama dan email akun Anda** ke Midtrans (data pelanggan
  transaksi). Data pembayaran yang Anda isi di halaman Midtrans tidak pernah melewati server NaraVisi.
* **GitHub Pages** hanya menampung situs informasi NaraVisi dan tidak menerima data dari extension.
* Fitur lokal pada bagian 1 **tidak** melibatkan pihak ketiga mana pun.

## 5. Hak Anda

* Menghapus satu atau semua Riwayat, dan menghapus akun beserta seluruh datanya, dari halaman Profil/Riwayat.
* Mematikan fitur lokal maupun Baca berurutan kapan saja di Pengaturan.

## 6. Izin extension

| Izin | Untuk apa |
|---|---|
| `activeTab`, `scripting` | memasang panel NaraVisi dan penghitung gambar di halaman |
| `storage` | sesi masuk dan pengaturan (tidak bisa dibaca situs web) |
| `tts` | pemandu suara |
| `offscreen` | dokumen tersembunyi untuk SVG → JPEG dan fitur lokal (benda, warna, tulisan, kode QR) |
| `<all_urls>` | mengambil gambar dari halaman yang sedang Anda baca |

Pertanyaan tentang privasi dapat disampaikan kepada pengelola NaraVisi melalui kontak di halaman proyek.
