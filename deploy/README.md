# Deploy NaraVisi gratis: Oracle Cloud Always Free + DuckDNS + HTTPS

Panduan ini untuk **Anda** (pemilik proyek). Semua perintah siap disalin. Perintah di laptop memakai **Windows
PowerShell**; perintah di server ditulis setelah Anda masuk lewat SSH. Tidak ada langkah yang dijalankan otomatis
dari luar: Anda yang login, Anda yang menjalankan.

```
Laptop/pengguna ──HTTPS 443──▶ nginx (Let's Encrypt, header keamanan, rate limit)
                                   │ jaringan "edge"
                                   ▼
                               backend :3000 (Node.js 22) ──jaringan "app"──▶ ai-service :8000 (Python) ──▶ Gemini / OpenRouter / HF (internet)
                                   │ jaringan "data" (internal, tanpa internet)
                                   ▼
                               mysql :3306 (MySQL 8.4)
Host VM: ufw/iptables (22, 80, 443) · fail2ban (SSH) · swap · cron: DuckDNS tiap 5 menit, cadangan MySQL harian 02.30
Port ke internet: hanya 80 & 443 (nginx) dan 22 (SSH). backend, ai-service, mysql tidak punya port ke luar.
```

| Komponen | Layanan gratis |
|---|---|
| Server | Oracle Cloud **Always Free**: VM Ampere A1 (ARM64), Ubuntu 24.04 |
| Domain | **DuckDNS** `<nama>.duckdns.org` |
| HTTPS | **Let's Encrypt** (diperpanjang otomatis) |
| AI | Gemini tingkat gratis (+ cadangan BLIP di CPU VM, atau rantai cloud gratis) |
| Pembayaran | Midtrans **SANDBOX** (`MIDTRANS_IS_PRODUCTION=false` dipaksa; tidak ada uang sungguhan) |
| Extension | ZIP di GitHub Releases, halaman publik di GitHub Pages |

> ⚠️ **Tetap di sumber daya "Always Free".**
> - **Jangan upgrade akun ke *Pay As You Go*.** Selama akun Free Tier, Oracle tidak menagih; sumber daya berbayar
>   tidak bisa dibuat.
> - Total semua VM Ampere A1: **maks. 4 OCPU & 24 GB RAM**. Total block volume (boot + tambahan): **maks. 200 GB**.
>   Satu VM 2 OCPU/12 GB atau 4 OCPU/24 GB sudah cukup; jangan membuat VM kedua yang melewati batas.
> - Pilih Image & Shape yang berlabel **"Always Free-eligible"**. Jangan menambah Load Balancer berbayar, Block Volume
>   performa tinggi, atau IP publik *reserved* tambahan.
> - VM Always Free yang **menganggur lama** (CPU sangat rendah selama 7 hari) bisa direklamasi Oracle. NaraVisi yang
>   dipakai cukup untuk tetap aktif; periksa email dari Oracle.
> - Batas bisa berubah. Cek ulang di <https://www.oracle.com/cloud/free/> sebelum mulai.

---

## Daftar isi

0. [Persiapan (sekali): VM, DuckDNS, kunci extension](#0-persiapan-sekali)
1. [SSH ke VM](#1-ssh-ke-vm)
2. [Security List Oracle: buka 80/443](#2-security-list-oracle-buka-80443)
3. [Jalankan setup-server.sh](#3-jalankan-setup-serversh)
4. [git clone repo](#4-git-clone-repo)
5. [Isi /srv/naravisi/.env.production](#5-isi-srvnaravisienvproduction)
6. [docker compose up -d](#6-docker-compose-up--d)
7. [Sertifikat HTTPS (certbot)](#7-sertifikat-https-certbot)
8. [Cek https://&lt;domain&gt;/api/v1/health](#8-cek-httpsdomainapiv1health)
9. [URL notifikasi Midtrans Sandbox](#9-url-notifikasi-midtrans-sandbox)
10. [Build extension dengan domain, ALLOWED_ORIGINS, restart backend](#10-build-extension-allowed_origins-restart-backend)
11. [Uji dari laptop](#11-uji-dari-laptop)
12. [Backup & update](#12-backup--update)
13. [Kalau error](#kalau-error)

Daftar centang singkat: [`docs/CHECKLIST_DEPLOY.md`](../docs/CHECKLIST_DEPLOY.md).

---

## 0. Persiapan (sekali)

**a. Akun & VM Oracle.** <https://www.oracle.com/cloud/free/> → *Start for free*. Pilih **Home Region** terdekat
(mis. Singapore) — tidak bisa diganti, dan VM Always Free hanya di Home Region. Lalu **Compute → Instances → Create
instance**:

| Isian | Nilai |
|---|---|
| Name | `naravisi` |
| Image | **Canonical Ubuntu 24.04** (aarch64), label *Always Free-eligible* |
| Shape | **Ampere → VM.Standard.A1.Flex**, **2 OCPU, 12 GB** (boleh sampai 4 OCPU/24 GB) |
| Networking | VCN baru, subnet publik, **Assign a public IPv4 address: Yes** |
| SSH keys | **Generate a key pair** → **Save private key** (simpan, mis. `C:\Users\<Anda>\.ssh\naravisi-oracle.key`) |
| Boot volume | bawaan (±47 GB) |

Catat **Public IP address**. Bila muncul *Out of capacity*, lihat [Kalau error](#kalau-error).

**b. DuckDNS.** <https://www.duckdns.org> → masuk (GitHub/Google) → isi nama (mis. `naravisi-saya`) → **add domain** →
isi *current ip* dengan IP VM → **update ip**. Catat **token** (rahasia) di bagian atas halaman.

**c. Kunci & ID extension (di laptop, folder repo).** Kunci ini membuat ID extension tetap. Simpan **di luar repo**:

```powershell
cd E:\NaraVisi_Final\naravisi
npm install
npm run extension:kunci -- "E:\kunci-naravisi\naravisi-extension.pem"
```

Keluarannya berisi `ALLOWED_ORIGINS=chrome-extension://<ID>` — catat untuk langkah 5. Cadangkan berkas `.pem`
(lihat `docs/PASANG_EXTENSION.md` bagian *Menyimpan kunci dengan aman*). Kunci ini **tidak** pernah dikirim ke server.

**d. Kunci layanan.** Siapkan: kunci Gemini (<https://aistudio.google.com/apikey>), nama model Flash/Flash-Lite,
**Server Key Midtrans Sandbox** (<https://dashboard.sandbox.midtrans.com> → Settings → Access Keys).

## 1. SSH ke VM

PowerShell di laptop. Windows menolak kunci yang bisa dibaca pengguna lain, jadi rapikan izinnya sekali:

```powershell
$kunci = "$env:USERPROFILE\.ssh\naravisi-oracle.key"
icacls $kunci /inheritance:r
icacls $kunci /grant:r "$($env:USERNAME):(R)"
ssh -i $kunci ubuntu@<IP-PUBLIK>
```

Ketik `yes` saat ditanya *fingerprint* pertama kali. Prompt berubah menjadi `ubuntu@naravisi:~$`.

## 2. Security List Oracle: buka 80/443

Konsol Oracle → Instance `naravisi` → klik nama **subnet** → **Security Lists** → *Default Security List* →
**Add Ingress Rules** (dua kali):

| Source CIDR | IP Protocol | Destination Port Range |
|---|---|---|
| `0.0.0.0/0` | TCP | `80` |
| `0.0.0.0/0` | TCP | `443` |

Port 22 sudah ada. **Jangan** membuka 3000, 8000, atau 3306.

## 3. Jalankan setup-server.sh

Di VM (repo publik):

```bash
curl -fsSLO https://raw.githubusercontent.com/F78RIF/naravisi/main/deploy/scripts/setup-server.sh
sudo bash setup-server.sh
exit
```

(Repo privat? Dari PowerShell laptop: `scp -i $kunci deploy\scripts\setup-server.sh ubuntu@<IP-PUBLIK>:~/` lalu
jalankan `sudo bash setup-server.sh` di VM.)

Skrip ini: memperbarui sistem + pembaruan keamanan otomatis, memasang Docker + compose plugin, firewall **hanya 22/80/443**
(ufw; di image Oracle yang memakai iptables-persistent, dipakai iptables agar aturan bawaan Oracle tidak terhapus),
**fail2ban** untuk SSH (5 gagal → diblokir 1 jam), **swap 4 GB** (`sudo SWAP_GB=2 bash setup-server.sh` untuk 2 GB),
folder `/srv/naravisi`, dan cron DuckDNS (tiap 5 menit) + cadangan MySQL (02.30). Setelah selesai **keluar** (`exit`)
lalu SSH lagi (langkah 1) agar grup `docker` berlaku.

## 4. git clone repo

```bash
git clone https://github.com/F78RIF/naravisi.git /srv/naravisi
cd /srv/naravisi
sudo bash deploy/scripts/setup-server.sh   # sekali lagi (cepat, aman diulang): kini aturan firewall Oracle ikut dipasang
docker compose version                     # harus v2.x
```

### Repo privat: clone dengan fine-grained Personal Access Token (read-only)

Token **hanya** diketik di VM saat diminta; tidak disimpan di repo, di `.env.production`, atau di konfigurasi git.

1. **Buat token** (browser, akun GitHub Anda): <https://github.com/settings/personal-access-tokens/new>
   - *Token name*: `naravisi-vm-clone` · *Expiration*: **7 days**
   - *Repository access*: **Only select repositories** → `F78RIF/naravisi`
   - *Permissions → Repository permissions*: **Contents: Read-only** (Metadata: Read-only otomatis). Tidak ada yang lain.
   - **Generate token** → salin (diawali `github_pat_`). Jangan ditempel ke chat, dokumen, atau commit.
2. **Clone di VM** tanpa menyimpan token:

   ```bash
   git config --global --unset credential.helper 2>/dev/null; true   # pastikan git tidak menyimpan kredensial
   git clone https://github.com/F78RIF/naravisi.git /srv/naravisi
   # Username: F78RIF
   # Password: <tempel token, tidak terlihat saat diketik> lalu Enter
   ```

3. **Pastikan token tidak tertinggal** di VM:

   ```bash
   cd /srv/naravisi
   git remote -v                                   # harus https://github.com/F78RIF/naravisi.git (TANPA token di URL)
   ls ~/.git-credentials 2>/dev/null && rm -f ~/.git-credentials
   history | grep -n github_pat_ && history -c     # bila token pernah diketik di baris perintah
   ```

4. **Hapus token** setelah clone selesai: <https://github.com/settings/personal-access-tokens> → `naravisi-vm-clone` →
   **Delete**. Untuk `git pull`/`update.sh` berikutnya buat token baru dengan cara yang sama lalu hapus lagi (atau
   jadikan repo publik setelah pemindaian `python -I scripts/pindai_rahasia.py` bersih).

## 5. Isi /srv/naravisi/.env.production

Buat nilai acak dulu (salin keluarannya):

```bash
openssl rand -hex 32   # untuk JWT_SECRET
openssl rand -hex 24   # untuk MYSQL_ROOT_PASSWORD
openssl rand -hex 24   # untuk MYSQL_PASSWORD
```

```bash
cd /srv/naravisi
cp .env.production.example .env.production
chmod 600 .env.production
nano .env.production      # isi; simpan Ctrl+O lalu Enter, keluar Ctrl+X
```

| Wajib diisi | Isi |
|---|---|
| `DOMAIN` | `naravisi-saya.duckdns.org` |
| `LETSENCRYPT_EMAIL` | email Anda |
| `DUCKDNS_SUBDOMAIN`, `DUCKDNS_TOKEN` | `naravisi-saya` dan token DuckDNS |
| `MYSQL_ROOT_PASSWORD`, `MYSQL_PASSWORD` | dua nilai `openssl rand -hex 24` |
| `JWT_SECRET` | nilai `openssl rand -hex 32` |
| `ALLOWED_ORIGINS` | `chrome-extension://<ID>` dari langkah 0c |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | akun Admin awal; sandi **≥ 12 karakter** (Dashboard Admin terbuka di internet) |
| `MIDTRANS_SERVER_KEY` | Server Key **Sandbox** |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | kunci & nama model Gemini |

Baris lain boleh kosong (memakai bawaan aman). VM 1 OCPU/6 GB atau lebih kecil: isi `ENABLE_BLIP_FALLBACK=false`
dan `CAPTION_CHAIN=gemini,openrouter,hf` (+ kunci OpenRouter/HF) agar tetap ada cadangan tanpa memuat BLIP.
**Jangan** menyalin, memotret, atau meng-commit berkas ini. Server menolak start dan menyebut variabel yang kurang
bila ada yang kosong (mode production), SQLite tidak bisa dipakai, dan halaman simulasi pembayaran tidak aktif.

## 6. docker compose up -d

```bash
cd /srv/naravisi
bash deploy/scripts/duckdns-update.sh             # harus "DuckDNS OK"
bash deploy/scripts/compose.sh up -d --build      # build pertama 15–30 menit (torch ARM64)
bash deploy/scripts/compose.sh ps                 # mysql, ai-service, backend: healthy; nginx: Up
```

`deploy/scripts/compose.sh` = `docker compose --env-file .env.production -f deploy/docker-compose.prod.yml`. Saat start,
backend membuat tabel, paket Premium, dan akun Admin, lalu menjalankan migrasi skema berversi (tabel `skema_versi`).
ai-service mengunduh BLIP + MarianMT (±1,3 GB) sekali ke volume `ai-models`; Gemini sudah bisa dipakai sebelumnya.

Melihat log: `bash deploy/scripts/compose.sh logs -f --tail 100 backend` (ganti `backend` dengan `ai-service`, `nginx`, `mysql`).

## 7. Sertifikat HTTPS (certbot)

Sebelum ada sertifikat, nginx hanya melayani HTTP untuk verifikasi Let's Encrypt.

```bash
bash deploy/scripts/certbot-init.sh --staging   # uji dulu (tidak terkena batas Let's Encrypt)
bash deploy/scripts/certbot-init.sh             # sertifikat asli
```

Skrip memeriksa DuckDNS menunjuk ke IP VM dan port 80 terjangkau, meminta sertifikat, lalu memuat ulang nginx.
Perpanjangan **otomatis** (layanan `certbot` mengecek tiap 12 jam; nginx memuat ulang tiap 12 jam).

## 8. Cek https://&lt;domain&gt;/api/v1/health

Dari PowerShell laptop:

```powershell
Invoke-RestMethod https://naravisi-saya.duckdns.org/api/v1/health
curl.exe -sI https://naravisi-saya.duckdns.org/api/v1/health    # lihat header: Strict-Transport-Security, Content-Security-Policy
```

Harus menjawab `status: ok` dengan `ai.ok: true`. Dashboard Admin: `https://naravisi-saya.duckdns.org/admin/`.

## 9. URL notifikasi Midtrans Sandbox

<https://dashboard.sandbox.midtrans.com> (pastikan tulisan **Sandbox**) → **Settings → Configuration**:

| Isian | Nilai |
|---|---|
| Payment Notification URL | `https://naravisi-saya.duckdns.org/api/v1/payments/notification` |

**Save**. Notifikasi diverifikasi tiga lapis (tanda tangan → nominal database → Status API Midtrans), jadi notifikasi
palsu tidak bisa mengaktifkan Premium.

## 10. Build extension, ALLOWED_ORIGINS, restart backend

Di laptop (PowerShell, folder repo):

```powershell
npm run build:extension -- --api https://naravisi-saya.duckdns.org --key "E:\kunci-naravisi\naravisi-extension.pem"
```

Hasil: `dist\naravisi-extension-1.1.0.zip` + `dist\RILIS-1.1.0.md`, dan baris `ALLOWED_ORIGINS=chrome-extension://<ID>`.
Bila ID itu **berbeda** dari yang sudah diisi di langkah 5, perbarui di VM lalu buat ulang container backend:

```bash
nano /srv/naravisi/.env.production                 # perbaiki ALLOWED_ORIGINS
bash deploy/scripts/compose.sh up -d backend        # "up -d" (bukan restart) agar variabel baru terbaca
```

Unggah ZIP ke GitHub Releases (perintah `gh release create …` dicetak oleh build, atau lewat web), lalu nyalakan
halaman publik: `docs/GITHUB_PAGES.md`.

## 11. Uji dari laptop

1. Pasang ZIP sesuai `docs/PASANG_EXTENSION.md` (Load unpacked folder hasil ekstrak).
2. Popup → titik hijau **"Server terhubung"**; Pengaturan → Koneksi server menunjukkan alamat domain.
3. Daftar akun baru → buka situs berita → **Alt+Shift+K** → panah → **Enter**: deskripsi terdengar, sisa kuota 9.
4. Premium → Beli → bayar dengan **simulator QRIS Sandbox** (`docs/testing/PANDUAN_UJI_MANUAL.md` bagian 3) → status Premium.
5. `https://<domain>/admin/` → masuk Admin → pengguna baru tampil.
6. Coba 12 kali login salah dari satu perangkat: setelah beberapa kali muncul pesan "terlalu banyak percobaan" (rate limit nginx + kunci 15 menit backend).

## 12. Backup & update

```bash
cd /srv/naravisi
bash deploy/scripts/backup-mysql.sh                     # cadangan manual (otomatis tiap hari 02.30, disimpan 7 hari)
ls -l /srv/naravisi-backups                             # daftar cadangan
bash deploy/scripts/restore-mysql.sh <berkas.sql.gz>    # pulihkan (wajib ketik PULIHKAN; membuat cadangan pengaman dulu)
bash deploy/scripts/update.sh                           # cadangan → git pull → build → up -d → cek /health
tail -n 20 /srv/naravisi-logs/backup.log /srv/naravisi-logs/duckdns.log
```

Salin cadangan ke laptop sesekali (dari PowerShell):
`scp -i $kunci ubuntu@<IP-PUBLIK>:/srv/naravisi-backups/naravisi-*.sql.gz .` — berkas berisi data pengguna, simpan aman.

---

## Kalau error

| Gejala | Penyebab & perbaikan |
|---|---|
| **Out of capacity** saat membuat VM A1 | Kapasitas ARM gratis sedang penuh. Coba Availability Domain lain, kurangi ke 1 OCPU/6 GB lalu naikkan nanti (*Edit → Shape*), atau ulangi beberapa jam kemudian (pagi hari sering berhasil). Jangan pindah ke shape berbayar. |
| `ssh: Connection timed out` | IP salah, VM belum *Running*, atau port 22 dihapus dari Security List. |
| `Permissions for '…key' are too open` | Jalankan dua perintah `icacls` di langkah 1. |
| `permission denied … docker.sock` | Belum keluar-masuk SSH setelah setup. `exit`, lalu SSH lagi. |
| **Port tertutup** (`curl http://<domain>/healthz` gagal dari laptop) | Cek Security List (langkah 2) **dan** firewall VM: `sudo ufw status` atau `sudo iptables -L INPUT -n --line-numbers` (80/443 harus ACCEPT sebelum REJECT; jalankan ulang `sudo bash deploy/scripts/setup-server.sh`). Cek `bash deploy/scripts/compose.sh ps` (nginx Up). |
| **certbot gagal** | `nslookup <domain>` harus = IP VM (`bash deploy/scripts/duckdns-update.sh`), port 80 terbuka, `DOMAIN` & `LETSENCRYPT_EMAIL` benar. Terlalu banyak percobaan → tunggu 1 jam; pakai `--staging` untuk mencoba. |
| Browser: sertifikat tidak dipercaya | Masih sertifikat `--staging`. Jalankan `bash deploy/scripts/certbot-init.sh` tanpa `--staging`. |
| **Kehabisan RAM** (container restart terus, `dmesg` menyebut *Out of memory*) | `free -h` (swap aktif?). Turunkan `AI_MEM_LIMIT` atau pakai `ENABLE_BLIP_FALLBACK=false` + `CAPTION_CHAIN=gemini,openrouter,hf`, lalu `bash deploy/scripts/compose.sh up -d --build`. Build pertama butuh swap. |
| **ai-service tidak siap** (`unhealthy`, backend menunggu) | `bash deploy/scripts/compose.sh logs --tail 100 ai-service`. "Konfigurasi production belum lengkap" → isi variabel yang disebut. `fallback_state: failed` + `NOT_ENOUGH_MEMORY` → lihat baris RAM. Unduhan BLIP pertama bisa >10 menit: tunggu. |
| backend keluar dengan daftar "- … kosong" | Mode production menolak konfigurasi tidak lengkap. Isi variabel yang disebut di `.env.production`, lalu `compose.sh up -d`. |
| Extension: "Tidak dapat terhubung" / CORS | `ALLOWED_ORIGINS` harus sama persis dengan ID extension (langkah 10), lalu `compose.sh up -d backend`. |
| 429 *Too Many Requests* | Rate limit nginx (login 10/menit, deskripsi 30/menit per IP). Tunggu satu menit. |
| Disk penuh | `docker system df`, `docker image prune -f`; cadangan lama otomatis dihapus setelah 7 hari. |
| Midtrans tidak mengaktifkan Premium | URL notifikasi (langkah 9) tepat, Server Key Sandbox benar. Log: `compose.sh logs backend | grep pembayaran`. Tombol **Cek status** di halaman Premium juga bertanya langsung ke Midtrans. |

## Berkas terkait

| Berkas | Fungsi |
|---|---|
| `.env.production.example` | semua variabel production (kosong + komentar) |
| `deploy/docker-compose.prod.yml` | mysql, ai-service, backend, nginx, certbot; jaringan internal; batas memori |
| `deploy/docker/*.Dockerfile` | image backend (Node 22) & ai-service (Python 3.12, opsi tanpa BLIP), non-root, healthcheck |
| `deploy/nginx/` | HTTP→HTTPS, header keamanan, rate limit, batas body 8 MB |
| `deploy/scripts/setup-server.sh` | persiapan VM sekali jalan |
| `deploy/scripts/compose.sh` | penyingkat docker compose production |
| `deploy/scripts/certbot-init.sh` | sertifikat pertama |
| `deploy/scripts/duckdns-update.sh` | perbarui IP DuckDNS (cron) |
| `deploy/scripts/backup-mysql.sh`, `restore-mysql.sh` | cadangan harian 7 hari & pemulihan |
| `deploy/scripts/update.sh` | pembaruan aman ke versi terbaru |
| `deploy/oracle/firewall.sh` | firewall iptables untuk image Oracle |
| `scripts/cek_deploy.py` | pemeriksaan statis berkas deploy (dijalankan di laptop) |
