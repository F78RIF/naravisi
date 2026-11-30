---
title: NaraVisi
emoji: 🔊
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
short_description: Server API deskripsi gambar bersuara untuk tunanetra
---

# Server NaraVisi (Hugging Face Space)

Berkas ini menjadi `README.md` di **repo Space** (bukan repo GitHub). Bagian di antara `---` di atas adalah
konfigurasi Space: `sdk: docker` dan `app_port: 7860` wajib ada.

Space ini menjalankan **server API** NaraVisi: backend Node.js (port 7860) + layanan AI Python (hanya di dalam
kontainer, 127.0.0.1:8000). Pengguna tidak membuka halaman ini; mereka memasang **extension NaraVisi** di Microsoft Edge
atau Google Chrome, lalu menekan **Alt+Shift+K** di halaman web.

- Status server: `https://<nama-space>.hf.space/api/v1/health`
- Dashboard Admin: `https://<nama-space>.hf.space/admin/`
- Pembayaran Premium: Midtrans **Sandbox** (uji coba, tanpa uang sungguhan)
- Data (akun, riwayat, transaksi) disimpan di MySQL online (TiDB Cloud / Aiven), bukan di disk Space.

## Variabel & rahasia (Settings → Variables and secrets)

Isi sebagai **Secret** (bukan Variable) untuk semua yang bersifat rahasia. Panduan lengkap: `docs/DEPLOY_GRATIS.md`
di repo GitHub NaraVisi.

| Nama | Jenis | Contoh / keterangan |
|---|---|---|
| `JWT_SECRET` | Secret | teks acak ≥ 32 karakter |
| `ALLOWED_ORIGINS` | Variable | `chrome-extension://<ID ZIP>,chrome-extension://<ID Edge Add-ons>` |
| `MIDTRANS_SERVER_KEY` | Secret | Server Key **Sandbox** (`SB-Mid-server-…`) |
| `MYSQL_HOST` / `MYSQL_PORT` | Secret | host & port dari TiDB Cloud (4000) atau Aiven |
| `MYSQL_USER` / `MYSQL_PASSWORD` / `MYSQL_DATABASE` | Secret | kredensial database online |
| `DB_SSL_CA` | Secret | hanya Aiven: isi `ca.pem` (TiDB Cloud tidak perlu) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Secret | akun Admin awal (sandi ≥ 12 karakter) |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Secret / Variable | kunci & model dari Google AI Studio |
| `PUBLIC_URL` | Variable (opsional) | kosong = otomatis `https://<SPACE_HOST>` |

Bawaan yang sudah diatur di Dockerfile: `APP_ENV=production`, `PORT=7860`, `DB_DRIVER=mysql`, `DB_SSL=true`,
`TRUST_PROXY=1`, `CAPTION_PROVIDER=gemini`, `MIDTRANS_IS_PRODUCTION=false`, `ENABLE_BLIP_FALLBACK=false`.
