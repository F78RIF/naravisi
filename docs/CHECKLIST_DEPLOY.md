# Checklist Deploy NaraVisi (tindakan Anda)

Urutannya sama dengan `docs/DEPLOY_GRATIS.md`: **TiDB → Render → Midtrans → extension → Edge Add-ons → Releases**.
Semuanya gratis dan tanpa kartu kredit. Centang setelah selesai. Jangan pernah menempel token atau kunci di chat,
issue, commit, atau screenshot. Hugging Face Spaces Docker kini butuh akun PRO, jadi hanya menjadi opsi
(DEPLOY_GRATIS bagian 12). Jalur lama Oracle Cloud butuh kartu kredit dan tidak dipakai.

## 1. Bahan
- [ ] Kunci Gemini (AI Studio) + nama model
- [ ] Server Key **Midtrans Sandbox**
- [ ] `JWT_SECRET` acak 64 karakter, sandi Admin ≥ 12 karakter (di pengelola sandi)
- [ ] Kunci extension `.pem` di luar repo (`npm run extension:kunci -- …`), **dicadangkan**
- [ ] Repo GitHub sudah di-`git push` (Anda sendiri), publik

## 2. Database — TiDB Cloud Starter
- [ ] Cluster Starter dibuat (tanpa spending limit), region **Singapore (ap-southeast-1)**
- [ ] Host, port 4000, user `xxxx.root`, dan sandi dicatat; `CREATE DATABASE naravisi;` dijalankan

## 3. Server — Render (Blueprint)
- [ ] dashboard.render.com → **New → Blueprint** → repo `naravisi` → `render.yaml` terbaca (web service Docker, Free, Singapore)
- [ ] Variabel `sync: false` diisi: `JWT_SECRET`, `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`,
      `MYSQL_DATABASE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `MIDTRANS_SERVER_KEY`,
      `ALLOWED_ORIGINS` (boleh diisi sementara, diperbarui setelah build extension)
- [ ] Logs: `PUBLIC_URL diambil dari RENDER_EXTERNAL_URL`, `Mode : production`, `MySQL … (TLS)`,
      `Skema MySQL dibuat otomatis`, `Akun Admin … dibuat`
- [ ] `https://NAMA.onrender.com/api/v1/health` → `status: ok`, `ai.ok: true`
- [ ] `https://NAMA.onrender.com/` → "Server NaraVisi berjalan"
- [ ] Metrics → Memory jauh di bawah 512 MB (catat angkanya: ______ MB idle / ______ MB saat deskripsi)
- [ ] Alamat server dicatat: `https://______________.onrender.com`

## 4. Midtrans Sandbox
- [ ] Settings → Payment → Notification URL = `https://NAMA.onrender.com/api/v1/payments/notification`

## 5. Extension & rilis
- [ ] `npm run build:extension -- --api https://NAMA.onrender.com --key …` → ID dicatat → `ALLOWED_ORIGINS` di Render diisi
- [ ] `npm run build:extension -- --api https://NAMA.onrender.com --toko` → `dist\naravisi-extension-1.2.0-edge.zip`
- [ ] ZIP dipasang sendiri: daftar, Alt+Shift+K, deskripsi berhasil (sekali saat server tidur: "Server sedang dinyalakan")
- [ ] Edge Add-ons: Partner Center terdaftar, listing diisi dari `docs/EDGE_ADDONS.md`, akun penguji dibuat (`npm run db:penguji`), paket dikirim
- [ ] Edge Add-ons disetujui → ID Edge ditambahkan ke `ALLOWED_ORIGINS` → tautan listing dicatat: ______________
- [ ] GitHub Releases `v1.2.0`: ZIP (bukan `-edge`, bukan `.pem`) + `RILIS-1.2.0.md`
- [ ] GitHub Pages aktif; `privasi.html` terbuka

## 6. Masa uji pengguna
- [ ] (Opsional) ping `https://NAMA.onrender.com/api/v1/health` tiap 10 menit (cron-job.org / UptimeRobot),
      sebaiknya hanya 07.00–22.00. Tidak ada layanan gratis lain di workspace Render yang sama (jatah 750 jam/bulan)
- [ ] Screenshot Ringkasan pemakaian Admin **sebelum** uji pengguna
- [ ] ≥ 5 penguji menjalankan `docs/testing/UJI_PENGGUNA.md`; Google Form diekspor; tabel rekap diisi
- [ ] Screenshot Ringkasan pemakaian **sesudah** uji pengguna
- [ ] Ping **dimatikan** setelah masa uji selesai

## 7. Cadangan demo (ngrok)
- [ ] ngrok terpasang, authtoken disimpan, domain statis diklaim: ______________
- [ ] `scripts\start-online-ngrok.ps1 -Domain …` → health publik ok; `scripts\stop-online-ngrok.ps1` menghentikan semua
- [ ] Alamat ngrok dicoba sekali di Pengaturan extension sebelum hari demo

## 8. Uji akhir & bukti
- [ ] `docs/testing/BLACKBOX_NaraVisi.md` bagian 6: DP-01..DP-15 diisi (ganti [BELUM DIUJI])
- [ ] Dari HP dengan data seluler: `/api/v1/health` terbuka
- [ ] `.docx` pengujian dibuat ulang (`scripts/md_ke_docx.py`), lalu commit & push sendiri

## 9. Perawatan
- [ ] Render: cek Events & Logs sesekali; perhatikan email peringatan (jam instans hampir habis, deploy gagal)
- [ ] TiDB: *Usage* dipantau (5 GiB / 50 juta RU per bulan)
- [ ] Pembaruan server: `git push` ke GitHub (dijalankan sendiri) → Render build & deploy ulang otomatis
