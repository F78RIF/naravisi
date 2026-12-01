# Kebijakan Privasi NaraVisi

Berlaku untuk extension NaraVisi versi 1.2.1 (Microsoft Edge & Google Chrome) dan server NaraVisi. Pembaruan terakhir: 1 Desember 2026 (cache deskripsi tanpa gambar).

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

## 3. Pihak ketiga

* **Google Gemini** (bila server memakai `CAPTION_PROVIDER=gemini`): gambar yang Anda pilih diteruskan server ke Google
  untuk dideskripsikan. Pada tingkat gratis Google AI Studio, **data tersebut dapat dipakai Google untuk meningkatkan
  produknya**. Pengelola server bisa memilih model lokal BLIP agar gambar tidak keluar dari server.
* **OpenRouter** dan **Hugging Face Inference Providers** (bila pengelola server mengisi kuncinya di `CAPTION_CHAIN`):
  cadangan AI cloud gratis yang dipakai bila Gemini gagal. Gambar yang Anda pilih dikirim ke penyedia itu, dan bisa
  diteruskan ke penyedia model di belakangnya, untuk dideskripsikan. Ketentuan data masing-masing penyedia berlaku
  (model gratis bisa mencatat permintaan). Tanpa kunci, penyedia ini tidak pernah dipakai.
* **Ringkasnya, pihak yang mungkin menerima gambar yang Anda pilih:** server NaraVisi, Google (Gemini), OpenRouter
  beserta penyedia modelnya, dan Hugging Face beserta penyedia modelnya. Hanya yang diaktifkan pengelola server yang dipakai.
  Penyedia dicoba berurutan: bila penyedia pertama gagal (mis. kuota habis), gambar yang sama dikirim ke penyedia
  berikutnya. BLIP berjalan di server NaraVisi sendiri.
* **Midtrans** (hanya untuk pembayaran Premium, mode Sandbox/simulasi).
* **Penyedia hosting**: server NaraVisi berjalan di **Back4app Containers** (atau Microsoft Azure sebagai cadangan, atau laptop
  pengelola lewat **ngrok** saat demo). Akun, riwayat teks, dan transaksi disimpan di basis data MySQL online
  (**TiDB Cloud**) dengan koneksi terenkripsi TLS. File gambar tidak disimpan di mana pun.
* Fitur lokal pada bagian 1 **tidak** melibatkan pihak ketiga mana pun.

## 4. Hak Anda

* Menghapus satu atau semua Riwayat, dan menghapus akun beserta seluruh datanya, dari halaman Profil/Riwayat.
* Mematikan fitur lokal maupun Baca berurutan kapan saja di Pengaturan.

## 5. Izin extension

| Izin | Untuk apa |
|---|---|
| `activeTab`, `scripting` | memasang panel NaraVisi dan penghitung gambar di halaman |
| `storage` | sesi masuk dan pengaturan (tidak bisa dibaca situs web) |
| `tts` | pemandu suara |
| `offscreen` | dokumen tersembunyi untuk SVG → JPEG dan fitur lokal (benda, warna, tulisan, kode QR) |
| `<all_urls>` | mengambil gambar dari halaman yang sedang Anda baca |

Pertanyaan tentang privasi dapat disampaikan kepada pengelola NaraVisi melalui kontak di halaman proyek.
