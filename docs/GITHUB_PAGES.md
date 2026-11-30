# Menyalakan halaman publik NaraVisi di GitHub Pages

Halaman publik (beranda, cara pakai, harga, Kebijakan Privasi, Syarat & Ketentuan, kontak) ada di folder `site/`.
Semuanya HTML + CSS biasa: tanpa JavaScript, tanpa skrip/font/analitik pihak ketiga (dijaga oleh CSP di setiap halaman),
huruf Atkinson Hyperlegible disimpan lokal. Audit axe-core (WCAG 2.x A/AA + best-practice): **0 pelanggaran** di 6
halaman, mode terang dan gelap.

Alamat setelah aktif: **https://f78rif.github.io/naravisi/**

## Langkah (sekali saja, di browser)

GitHub Pages hanya bisa menyajikan folder akar atau `/docs` secara langsung, jadi `site/` diterbitkan lewat workflow
resmi `.github/workflows/pages.yml` (hanya mengunggah `site/`, tanpa rahasia, tanpa membuat commit).

1. Pastikan repo **Public** (GitHub Pages gratis untuk repo publik): repo → **Settings → General → Danger Zone →
   Change visibility** bila masih privat. Periksa dulu tidak ada rahasia di riwayat (`python -I scripts/pindai_rahasia.py`).
2. **Push** commit yang memuat `site/` dan `.github/workflows/pages.yml` (Anda sendiri: `git push`).
3. Repo → **Settings → Pages** → bagian *Build and deployment* → **Source: GitHub Actions**.
4. Repo → tab **Actions** → workflow **GitHub Pages** → **Run workflow** (atau tunggu: workflow otomatis berjalan
   setiap ada perubahan di `site/` pada cabang `main`).
5. Setelah centang hijau, buka **https://f78rif.github.io/naravisi/**.

## Sebelum diumumkan

- ~~Isi email di `site/kontak.html`~~ — sudah diisi (2026-11-30).
- Buat rilis pertama agar tombol **Unduh** tidak kosong: lihat `docs/PASANG_EXTENSION.md` bagian *Untuk pengelola*
  (`gh release create …` atau unggah ZIP lewat web). Tombol mengarah ke `https://github.com/F78RIF/naravisi/releases/latest`.
- Periksa isi Kebijakan Privasi masih sesuai konfigurasi server (penyedia di `CAPTION_CHAIN`).

## Mengubah halaman

Sunting berkas di `site/` (semua halaman memakai `site/gaya.css` yang sama), lalu commit & push; workflow menerbitkan
ulang otomatis. Untuk melihat di laptop sebelum push:

```powershell
cd site
python -m http.server 8765 --bind 127.0.0.1
# buka http://127.0.0.1:8765/
```

Bila nama akun/repo GitHub berubah, ganti alamat `github.com/F78RIF/naravisi` di `site/*.html`.
