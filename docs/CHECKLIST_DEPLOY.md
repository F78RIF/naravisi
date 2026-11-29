# Checklist Deploy NaraVisi (tindakan Anda)

Urutan sama dengan `deploy/README.md`. Centang setelah selesai. Jangan pernah menempel token/kunci di chat, issue,
commit, atau screenshot.

## Persiapan
- [ ] Akun Oracle Cloud Free Tier dibuat, **tidak** di-upgrade ke Pay As You Go
- [ ] VM `naravisi`: Ubuntu 24.04 aarch64, VM.Standard.A1.Flex 2 OCPU/12 GB, label *Always Free-eligible*, IP publik dicatat
- [ ] Kunci SSH privat disimpan di `%USERPROFILE%\.ssh\` (bukan di repo) dan izinnya dirapikan dengan `icacls`
- [ ] DuckDNS: nama dibuat, IP diisi, token dicatat di pengelola kata sandi
- [ ] Kunci extension dibuat di luar repo (`npm run extension:kunci -- …`), **dicadangkan**, ID dicatat
- [ ] Kunci Gemini, nama model, dan Server Key **Midtrans Sandbox** siap
- [ ] Repo sudah di-`git push` (Anda sendiri) dan repo **Public** (untuk `curl` setup & GitHub Pages)

## Server
- [ ] 1. SSH ke VM berhasil
- [ ] 2. Security List: ingress TCP 80 dan 443 dari `0.0.0.0/0` (tidak ada port lain)
- [ ] 3. `sudo bash setup-server.sh` selesai, lalu keluar-masuk SSH
- [ ] 4. `git clone … /srv/naravisi` dan `sudo bash deploy/scripts/setup-server.sh` sekali lagi
- [ ] 5. `/srv/naravisi/.env.production` diisi semua yang wajib, `chmod 600`
- [ ] 6. `bash deploy/scripts/compose.sh up -d --build` → semua *healthy* / *Up*
- [ ] 7. `bash deploy/scripts/certbot-init.sh --staging` lalu tanpa `--staging`
- [ ] 8. `https://<domain>/api/v1/health` → `status: ok`, `ai.ok: true`; header HSTS & CSP ada
- [ ] 9. Midtrans Sandbox: Payment Notification URL = `https://<domain>/api/v1/payments/notification`
- [ ] 10. ZIP dibuat dengan `--api https://<domain> --key …`; `ALLOWED_ORIGINS` = ID yang dicetak; `compose.sh up -d backend`

## Rilis & halaman publik
- [ ] ZIP diunggah ke GitHub Releases (`gh release create …` atau lewat web) bersama `RILIS-<versi>.md`
- [ ] Email kontak diisi di `site/kontak.html` (ganti **[ISI SENDIRI]**), di-commit & di-push
- [ ] GitHub Pages: Settings → Pages → Source **GitHub Actions**, workflow *GitHub Pages* hijau, situs terbuka

## Uji akhir dari laptop
- [ ] Pasang ZIP (Load unpacked), popup menunjukkan "Server terhubung"
- [ ] Daftar, **Alt+Shift+K** → panah → **Enter** di situs berita: deskripsi terdengar
- [ ] Premium dengan simulator QRIS **Sandbox** → status Premium
- [ ] Dashboard Admin `https://<domain>/admin/` bisa dibuka dengan akun Admin
- [ ] Screenshot bukti (health, panel, Premium, Admin) disimpan ke `docs/testing/LAMPIRAN/manual/` — tanpa isi `.env`

## Perawatan
- [ ] Cadangan harian muncul di `/srv/naravisi-backups` (cek `/srv/naravisi-logs/backup.log` keesokan hari)
- [ ] Cadangan disalin ke laptop sesekali (`scp …`)
- [ ] Pembaruan berikutnya dengan `bash deploy/scripts/update.sh`
- [ ] Email dari Oracle diperhatikan (peringatan VM menganggur / batas Always Free)
