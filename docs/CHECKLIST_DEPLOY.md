# Checklist Deploy NaraVisi (tindakan Anda)

Urutannya sama dengan `docs/DEPLOY_GRATIS.md`: **TiDB → Back4app Containers → Midtrans → extension → Edge Add-ons →
Releases**. Semuanya gratis dan tanpa kartu kredit. Centang setelah selesai. Jangan pernah menempel token atau kunci
di chat, issue, commit, atau screenshot. Render (`render.yaml`) kini meminta kartu dan Hugging Face Spaces Docker
butuh PRO, jadi keduanya tidak dipakai. Cadangan: Azure for Students (email kampus) dan ngrok.

## 1. Bahan
- [ ] Kunci Gemini (AI Studio) + nama model
- [ ] Server Key **Midtrans Sandbox**
- [ ] `JWT_SECRET` acak 64 karakter, sandi Admin ≥ 12 karakter (di pengelola sandi)
- [ ] Kunci extension `.pem` di luar repo (`npm run extension:kunci -- …`), **dicadangkan**
- [ ] Repo GitHub sudah di-`git push` (Anda sendiri), publik

## 2. Database — TiDB Cloud Starter
- [ ] Cluster Starter dibuat (tanpa spending limit), region **Singapore (ap-southeast-1)**
- [ ] Host, port 4000, user `xxxx.root`, dan sandi dicatat; `CREATE DATABASE naravisi;` dijalankan

## 3. Server — Back4app Containers
- [ ] back4app.com → **Build new app → Containers as a Service** → GitHub → repo `naravisi`
- [ ] App Name `naravisi`, Branch `main`, Root Directory `/`, Auto Deploy aktif, Port `8080`
- [ ] Environment Variables diisi: `PORT=8080`, `PUBLIC_URL`, `NODE_ENV=production`, `ENABLE_BLIP_FALLBACK=false`,
      `MIDTRANS_IS_PRODUCTION=false`, `JWT_SECRET`, `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`,
      `MYSQL_DATABASE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `MIDTRANS_SERVER_KEY`,
      `ALLOWED_ORIGINS` (boleh sementara, diperbarui setelah build extension), `AI_TIMEOUT_MS=45000` (disarankan)
- [ ] `PUBLIC_URL` = alamat `https://NAMA.b4a.run` yang tampil di dasbor (ganti bila tadi diisi sementara) → **Redeploy**
- [ ] Logs: `backend berjalan … di port 8080`, `Mode : production`, `MySQL … (TLS)`, `Skema MySQL dibuat otomatis`,
      `Akun Admin … dibuat`
- [ ] `https://NAMA.b4a.run/api/v1/health` → `status: ok`, `ai.ok: true`
- [ ] `https://NAMA.b4a.run/` → "Server NaraVisi berjalan"
- [ ] `node scripts/uji-asap-server.mjs --url https://NAMA.b4a.run` → semua LULUS
- [ ] Metrics memori < 230 MB (catat: ______ MB idle / ______ MB saat deskripsi)
- [ ] Alamat server dicatat: `https://______________.b4a.run`

## 4. Midtrans Sandbox
- [ ] Settings → Payment → Notification URL = `https://NAMA.b4a.run/api/v1/payments/notification`

## 5. Extension & rilis
- [ ] `npm run build:extension -- --api https://NAMA.b4a.run --key …` → ID dicatat → `ALLOWED_ORIGINS` di Back4app → Redeploy
- [ ] `npm run build:extension -- --api https://NAMA.b4a.run --toko` → `dist\naravisi-extension-1.2.0-edge.zip`
- [ ] ZIP dipasang sendiri: daftar, Alt+Shift+K, deskripsi berhasil
- [ ] Edge Add-ons: Partner Center terdaftar, listing diisi dari `docs/EDGE_ADDONS.md`, akun penguji dibuat (`npm run db:penguji`), paket dikirim
- [x] ID Edge `ldajlhlkmlflljoikincpiaglgelkibf` ditambahkan ke `ALLOWED_ORIGINS` → Redeploy (2026-12-06, sebelum Publish)
- [ ] Edge Add-ons disetujui → tautan listing dicatat: ______________
- [ ] GitHub Releases `v1.2.0`: ZIP (bukan `-edge`, bukan `.pem`) + `RILIS-1.2.0.md`
- [ ] GitHub Pages aktif; `privasi.html` terbuka

## 6. Masa uji pengguna
- [ ] (Opsional, bila DP-03 menunjukkan server tidur) ping `https://NAMA.b4a.run/api/v1/health` tiap 10 menit
      (cron-job.org / UptimeRobot), sebaiknya hanya 07.00–22.00
- [ ] Screenshot Ringkasan pemakaian Admin **sebelum** uji pengguna
- [ ] ≥ 5 penguji menjalankan `docs/testing/UJI_PENGGUNA.md`; Google Form diekspor; tabel rekap diisi
- [ ] Screenshot Ringkasan pemakaian **sesudah** uji pengguna
- [ ] Ping **dimatikan** setelah masa uji selesai

## 7. Cadangan
- [ ] (Bila Back4app bermasalah) Azure for Students dengan email kampus → Container Apps (DEPLOY_GRATIS bagian 12)
- [ ] ngrok terpasang, authtoken disimpan, domain statis diklaim: ______________
- [ ] `scripts\start-online-ngrok.ps1 -Domain …` → health publik ok; `scripts\stop-online-ngrok.ps1` menghentikan semua
- [ ] Alamat ngrok dicoba sekali di Pengaturan extension sebelum hari demo

## 8. Uji akhir & bukti
- [ ] `docs/testing/BLACKBOX_NaraVisi.md` bagian 6: DP-01..DP-16 diisi (ganti [BELUM DIUJI])
- [ ] Dari HP dengan data seluler: `/api/v1/health` terbuka
- [ ] `.docx` pengujian dibuat ulang (`scripts/md_ke_docx.py`), lalu commit & push sendiri

## 9. Perawatan
- [ ] Back4app: cek Logs & Metrics sesekali; perhatikan email peringatan (jatah bulanan, deploy gagal)
- [ ] TiDB: *Usage* dipantau (5 GiB / 50 juta RU per bulan)
- [ ] Pembaruan server: `git push` ke GitHub (dijalankan sendiri) → Back4app build & deploy ulang otomatis
