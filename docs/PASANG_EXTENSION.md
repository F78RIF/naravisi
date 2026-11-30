# Memasang NaraVisi

Panduan ini untuk pengguna dan pendamping. Semua langkah bisa dilakukan dengan keyboard dan pembaca layar (NVDA atau
Narator). Pilih **satu** cara:

| Cara | Untuk | Kelebihan |
|---|---|---|
| **A1. Microsoft Edge Add-ons** (disarankan) | Microsoft Edge di Windows/macOS | sekali klik, diperbarui otomatis, tanpa mode pengembang |
| **A2. Berkas ZIP** | Google Chrome atau Edge | bisa dipakai sebelum listing Edge disetujui |

## Bagian A1 — Dari Microsoft Edge Add-ons (sekitar 2 menit)

1. Buka Microsoft Edge, tekan **Ctrl+L**, tempel tautan listing NaraVisi (ada di halaman proyek / diberikan pengelola),
   tekan **Enter**.
2. Tekan **Tab** sampai tombol **Get** / **Dapatkan**, tekan **Enter**.
3. Muncul dialog "Add NaraVisi to Microsoft Edge?". Tekan **Tab** ke **Add extension** / **Tambahkan ekstensi**, **Enter**.
4. Tab **Selamat datang NaraVisi** terbuka dan sambutan dibacakan. Tekan **Tab** untuk **Daftar** atau **Masuk**.

Selesai. Alamat server sudah terisi di dalam paket.

## Bagian A2 — Dari berkas ZIP (sekitar 5 menit)

1. **Unduh** `naravisi-extension-<versi>.zip` dari halaman **Releases** proyek (bagian *Assets*).
2. **Ekstrak**: pilih berkas ZIP di folder Unduhan, tekan **Shift+F10** → **Extract All…** → **Extract**. Pindahkan folder
   hasil ekstrak ke tempat yang tidak akan terhapus, misalnya `DokumenNaraVisi`. **Jangan hapus folder ini.**
3. Buka halaman extension: Chrome → **Ctrl+L**, ketik `chrome://extensions`; Edge → `edge://extensions`. Tekan **Enter**.
4. Nyalakan **Developer mode** / **Mode pengembang**: **Tab** sampai sakelarnya dibacakan, tekan **Spasi**.
5. **Tab** ke **Load unpacked** / **Muat yang belum dikemas**, **Enter**, pilih folder hasil ekstrak (yang berisi
   `manifest.json`), lalu **Select Folder**.
6. Tab **Selamat datang NaraVisi** terbuka dan sambutan dibacakan. Tekan **Tab** untuk **Daftar** atau **Masuk**.

Pertama kali dipakai setelah lama tidak ada yang memakai, server gratis bisa "tidur". NaraVisi akan mengatakan
**"Server sedang dinyalakan, tunggu sebentar"** lalu mencoba lagi sendiri (paling lama sekitar 1,5 menit).

## Bagian B — Memakai

| Tombol | Fungsi |
|---|---|
| **Alt+Shift+K** | pindai gambar di halaman dan buka Panel NaraVisi |
| ↑ / ↓ | pilih gambar |
| **Enter** | dengarkan deskripsi gambar |
| Spasi · R · S | jeda/lanjut · ulang · berhenti |
| L | laporkan deskripsi yang keliru |
| Esc | tutup panel |
| **Alt+Shift+V** | buka menu NaraVisi (profil, riwayat, pengaturan, Premium) |

Akun Gratis: 10 deskripsi per hari (direset pukul 00.00 WITA). Premium Bulanan Rp15.000 — **pembayaran masih mode
uji Midtrans Sandbox**, jadi tidak ada uang sungguhan yang ditagih.

## Bagian C — Kalau ada masalah

| Masalah | Yang dilakukan |
|---|---|
| Alt+Shift+K tidak bereaksi | Buka `chrome://extensions/shortcuts`, cari NaraVisi, atur ulang pintasan "Pindai gambar pada halaman ini". Pintasan bisa bentrok dengan extension lain. |
| "Server sedang dinyalakan, tunggu sebentar" | Normal di server gratis yang sedang tidur. Tunggu; NaraVisi mencoba lagi otomatis. Bila setelah ±1,5 menit muncul "belum menyala", tekan Enter lagi. |
| "Tidak dapat terhubung ke server NaraVisi" | Periksa internet. Bila tetap, server sedang mati; NaraVisi masih membacakan "Deskripsi sederhana (tanpa AI)" dari perangkat Anda. |
| Browser menampilkan pemberitahuan "Disable developer mode extensions" | Normal untuk extension yang dipasang dari ZIP (Bagian A2). Pilih **Cancel / Keep** agar NaraVisi tetap aktif. |
| Folder hasil ekstrak terhapus | Ulangi Bagian A. Akun dan riwayat Anda tetap aman di server. |

## Bagian D — Memperbarui ke versi baru

Dari Edge Add-ons: otomatis, tidak perlu apa-apa. Dari ZIP:


1. Unduh ZIP versi baru, ekstrak, dan **ganti isi folder lama** dengan isi folder baru (nama folder boleh sama).
2. Buka `chrome://extensions` (Edge: `edge://extensions`), cari kartu NaraVisi, tekan tombol **Reload** (ikon panah melingkar).

Karena setiap rilis memakai kunci yang sama, ID extension tidak berubah, sehingga Anda tidak perlu masuk ulang.

## Bagian E — Privasi singkat

- Gambar hanya dikirim ke server bila Anda menekan **Enter** (atau menyalakan *Baca berurutan* setelah persetujuan).
- Benda, warna, tulisan, dan kode QR dibaca **di komputer Anda**; gambar tidak dikirim untuk fitur itu.
- NaraVisi meminta izin "membaca data di semua situs" karena harus mengambil gambar dari situs mana pun yang Anda buka;
  yang dikirim ke server hanya gambar yang Anda pilih.
- Lengkapnya: halaman Kebijakan Privasi di situs proyek dan `docs/KEBIJAKAN_PRIVASI.md`.

---

## Untuk pengelola: membuat ZIP rilis

Dijalankan di laptop pengelola (bukan di server). Kunci extension membuat **ID extension tetap**; ID inilah yang diisi
di `ALLOWED_ORIGINS` server (Back4app → aplikasi `naravisi` → **Settings → Environment Variables**, lalu **Redeploy**). ID dari Edge Add-ons **berbeda** dan ditambahkan juga, dipisah koma.

```powershell
# 1) SEKALI SAJA: buat kunci di LUAR folder repo (skrip menolak lokasi di dalam repo dan menolak menimpa kunci lama)
npm run extension:kunci -- "E:\kunci-naravisi\naravisi-extension.pem"

# 2) Setiap rilis: pustaka + ZIP untuk server production
npm install
npm run build:extension -- --api https://NAMA.b4a.run --key "E:\kunci-naravisi\naravisi-extension.pem"

# Paket Microsoft Edge Add-ons (tanpa kunci; Edge memberi ID sendiri) — lihat docs/EDGE_ADDONS.md
npm run build:extension -- --api https://NAMA.b4a.run --toko

# Cadangan demo lewat ngrok (scripts/start-online-ngrok.ps1)
npm run build:extension -- --api https://nama-anda.ngrok-free.app --key "E:\kunci-naravisi\naravisi-extension.pem"
```

Keluaran mencetak `ID` dan baris `ALLOWED_ORIGINS=chrome-extension://<ID>` untuk `.env.production` di server, serta
perintah `gh release create …` yang **Anda jalankan sendiri** untuk mengunggah ZIP ke GitHub Releases (atau unggah
lewat web: repo → **Releases** → **Draft a new release** → seret ZIP ke *Attach binaries*).

**Menyimpan kunci dengan aman**

- Berkas `.pem` adalah kunci **privat**. Siapa pun yang memegangnya bisa membuat extension palsu dengan ID yang sama.
- Simpan di luar repo (mis. `E:\kunci-naravisi\`), lalu **cadangkan** ke tempat terenkripsi (pengelola
  kata sandi seperti Bitwarden/KeePassXC sebagai lampiran, atau flashdisk terenkripsi BitLocker). Kehilangan kunci =
  rilis berikutnya mendapat ID baru, dan semua pengguna harus memasang ulang + `ALLOWED_ORIGINS` diganti.
- Jangan pernah meng-commit, mengunggah ke server, mengirim lewat chat, atau menaruhnya di GitHub Secrets kecuali Anda
  memang membuat rilis lewat GitHub Actions. `.gitignore` sudah menolak `*.pem` dan `*.key`.
- Yang masuk ke `manifest.json` hanya kunci **publik** (field `"key"`), dan itu aman dibagikan.
- Melihat ID lagi kapan saja: `npm run extension:id -- "E:\kunci-naravisi\naravisi-extension.pem"`.

Isi ZIP: tanpa sumber ikon SVG, tes, contoh, atau dokumen internal; lisensi pihak ketiga tetap ikut. Izin host tetap
`<all_urls>` (dibutuhkan untuk mengambil gambar dari situs/CDN mana pun, pengumuman jumlah gambar, dan Baca berurutan).
