# Memasang NaraVisi dari berkas ZIP

Panduan ini untuk pengguna dan pendamping. Semua langkah bisa dilakukan dengan keyboard dan pembaca layar (NVDA).
Butuh **Google Chrome** di Windows, macOS, atau Linux.

## Bagian A — Memasang (sekitar 5 menit)

1. **Unduh** berkas `naravisi-extension-<versi>.zip` dari halaman Releases proyek ini (bagian *Assets*).
2. **Ekstrak** ZIP: buka folder Unduhan, pilih berkas ZIP, tekan **Shift+F10** (menu konteks) → **Extract All…** →
   **Extract**. Akan muncul folder `naravisi-extension-<versi>`. Pindahkan folder itu ke tempat yang tidak akan
   terhapus, misalnya `Dokumen\NaraVisi`. **Jangan hapus folder ini** setelah memasang: Chrome memakainya terus.
3. Di Chrome, tekan **Ctrl+L**, ketik `chrome://extensions`, tekan **Enter**.
4. Nyalakan **Developer mode** (mode pengembang): tekan **Tab** sampai NVDA membacakan *"Developer mode, toggle
   button"*, lalu tekan **Spasi**.
5. Tekan **Tab** sampai *"Load unpacked"*, tekan **Enter**. Di jendela pemilih folder, pilih folder hasil ekstrak
   (yang berisi `manifest.json`), lalu **Select Folder**.
6. Tab **Selamat datang NaraVisi** terbuka dan sambutan dibacakan. Tekan **Tab** untuk **Daftar** atau **Masuk**.

Selesai. NaraVisi sudah tersambung ke server; alamatnya sudah terisi di dalam paket.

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
| "Tidak dapat terhubung ke server NaraVisi" | Periksa internet. Bila tetap, server sedang mati; NaraVisi masih membacakan "Deskripsi sederhana (tanpa AI)" dari perangkat Anda. |
| Chrome menampilkan pemberitahuan "Disable developer mode extensions" | Normal untuk extension yang dipasang dari ZIP. Pilih **Cancel / Keep** agar NaraVisi tetap aktif. |
| Folder hasil ekstrak terhapus | Ulangi Bagian A. Akun dan riwayat Anda tetap aman di server. |

## Bagian D — Memperbarui ke versi baru

1. Unduh ZIP versi baru, ekstrak, dan **ganti isi folder lama** dengan isi folder baru (nama folder boleh sama).
2. Buka `chrome://extensions`, cari kartu NaraVisi, tekan tombol **Reload** (ikon panah melingkar).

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
di `ALLOWED_ORIGINS` server.

```powershell
# 1) SEKALI SAJA: buat kunci di LUAR folder repo (skrip menolak lokasi di dalam repo dan menolak menimpa kunci lama)
npm run extension:kunci -- "$env:USERPROFILE\naravisi-rahasia\naravisi-extension.pem"

# 2) Setiap rilis: pustaka + ZIP untuk server production
npm install
npm run build:extension -- --api https://<nama>.duckdns.org --key "$env:USERPROFILE\naravisi-rahasia\naravisi-extension.pem"
```

Keluaran mencetak `ID` dan baris `ALLOWED_ORIGINS=chrome-extension://<ID>` untuk `.env.production` di server, serta
perintah `gh release create …` yang **Anda jalankan sendiri** untuk mengunggah ZIP ke GitHub Releases (atau unggah
lewat web: repo → **Releases** → **Draft a new release** → seret ZIP ke *Attach binaries*).

**Menyimpan kunci dengan aman**

- Berkas `.pem` adalah kunci **privat**. Siapa pun yang memegangnya bisa membuat extension palsu dengan ID yang sama.
- Simpan di luar repo (mis. `%USERPROFILE%\naravisi-rahasia\`), lalu **cadangkan** ke tempat terenkripsi (pengelola
  kata sandi seperti Bitwarden/KeePassXC sebagai lampiran, atau flashdisk terenkripsi BitLocker). Kehilangan kunci =
  rilis berikutnya mendapat ID baru, dan semua pengguna harus memasang ulang + `ALLOWED_ORIGINS` diganti.
- Jangan pernah meng-commit, mengunggah ke server, mengirim lewat chat, atau menaruhnya di GitHub Secrets kecuali Anda
  memang membuat rilis lewat GitHub Actions. `.gitignore` sudah menolak `*.pem` dan `*.key`.
- Yang masuk ke `manifest.json` hanya kunci **publik** (field `"key"`), dan itu aman dibagikan.
- Melihat ID lagi kapan saja: `npm run extension:id -- "$env:USERPROFILE\naravisi-rahasia\naravisi-extension.pem"`.

Isi ZIP: tanpa sumber ikon SVG, tes, contoh, atau dokumen internal; lisensi pihak ketiga tetap ikut. Izin host tetap
`<all_urls>` (dibutuhkan untuk mengambil gambar dari situs/CDN mana pun, pengumuman jumlah gambar, dan Baca berurutan).
