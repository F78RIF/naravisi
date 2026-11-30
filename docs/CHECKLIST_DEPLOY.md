# Checklist Deploy NaraVisi (tindakan Anda)

Urutan sama dengan `docs/DEPLOY_GRATIS.md` (server gratis tanpa kartu kredit). Centang setelah selesai. Jangan pernah
menempel token/kunci di chat, issue, commit, atau screenshot. Jalur lama Oracle Cloud (`deploy/README.md`) butuh
verifikasi kartu kredit, jadi tidak dipakai.

## 1. Bahan
- [ ] Kunci Gemini (AI Studio) + nama model
- [ ] Server Key **Midtrans Sandbox**
- [ ] `JWT_SECRET` acak 64 karakter, sandi Admin ≥ 12 karakter (di pengelola sandi)
- [ ] Kunci extension `.pem` di luar repo (`npm run extension:kunci -- …`), **dicadangkan**
- [ ] Repo GitHub sudah di-`git push` (Anda sendiri), publik

## 2. Database
- [ ] TiDB Cloud Starter dibuat (tanpa spending limit), region Singapore
- [ ] Host, port 4000, user `xxxx.root`, sandi dicatat; `CREATE DATABASE naravisi;` dijalankan

## 3. Server (pilih satu)
- [ ] **A. Hugging Face**: Space Docker CPU basic **Public** berhasil dibuat (bila diminta PRO → lewati ke B)
  - [ ] Secrets & Variables diisi (DEPLOY_GRATIS 4.1)
  - [ ] `npm run hf:siapkan` → `git push space main` dari `dist\hf-space` (token write)
  - [ ] Logs: `Mode : production`, `MySQL … (TLS)`, `Skema MySQL dibuat otomatis`, `Akun Admin … dibuat`
- [ ] **B. Render**: Web Service Free, Dockerfile `deploy/huggingface/Dockerfile`, context `.`, health `/api/v1/health`, env diisi
- [ ] `https://<server>/api/v1/health` → `status: ok`, `ai.ok: true`
- [ ] `https://<server>/` → "Server NaraVisi berjalan"
- [ ] Midtrans Sandbox → Payment Notification URL = `https://<server>/api/v1/payments/notification`

## 4. Extension & rilis
- [ ] `npm run build:extension -- --api https://<server> --key …` → ID dicatat → `ALLOWED_ORIGINS` diisi
- [ ] `npm run build:extension -- --api https://<server> --toko` → `dist\naravisi-extension-1.2.0-edge.zip`
- [ ] GitHub Releases `v1.2.0`: ZIP (bukan `-edge`, bukan `.pem`) + `RILIS-1.2.0.md`
- [ ] GitHub Pages aktif; `privasi.html` terbuka
- [ ] Edge Add-ons: Partner Center terdaftar, listing diisi dari `docs/EDGE_ADDONS.md`, akun penguji dibuat (`npm run db:penguji`), paket dikirim
- [ ] Edge Add-ons disetujui → ID Edge ditambahkan ke `ALLOWED_ORIGINS` → tautan listing dicatat: ______________

## 5. Cadangan demo (ngrok)
- [ ] ngrok terpasang, authtoken disimpan, domain statis diklaim: ______________
- [ ] `scripts\start-online-ngrok.ps1 -Domain …` → health publik ok; `scripts\stop-online-ngrok.ps1` menghentikan semua
- [ ] ZIP versi ngrok dibuat (`--api https://<domain-ngrok>`) dan dicoba sekali sebelum hari demo

## 6. Uji akhir & bukti
- [ ] `docs/testing/BLACKBOX_NaraVisi.md` bagian 6: DP-01..DP-13 diisi (ganti [BELUM DIUJI])
- [ ] Dari HP dengan data seluler: `/api/v1/health` terbuka
- [ ] Screenshot Ringkasan pemakaian Admin **sebelum** uji pengguna
- [ ] ≥ 5 penguji menjalankan `docs/testing/UJI_PENGGUNA.md`; Google Form diekspor; tabel rekap diisi
- [ ] Screenshot Ringkasan pemakaian **sesudah** uji pengguna
- [ ] `.docx` pengujian dibuat ulang (`scripts/md_ke_docx.py`), lalu commit & push sendiri

## 7. Perawatan
- [ ] Space/Render: cek Logs sesekali; email peringatan layanan diperhatikan
- [ ] TiDB: *Usage* dipantau (5 GiB / 50 juta RU per bulan)
- [ ] Pembaruan server: `npm run hf:siapkan` → commit → `git push space main` (HF) atau push GitHub (Render auto-deploy)
