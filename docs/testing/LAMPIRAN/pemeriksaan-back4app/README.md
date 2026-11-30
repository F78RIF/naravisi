# Pemeriksaan Back4app Containers — RAM server (256 MB, BLIP mati)

Back4app Containers Free: **256 MB RAM, 0.25 CPU**, alamat `*.b4a.run`, PORT diisi `8080`. Target aman: puncak
**< 230 MB** (±90% dari 256 MB), baik idle maupun selama satu permintaan deskripsi.

## Pengaturan image (berlaku untuk `/Dockerfile` dan `deploy/huggingface/Dockerfile`, isinya identik)

| Pengaturan | Nilai | Dicek oleh |
|---|---|---|
| Heap V8 backend | `NODE_OPTIONS="--max-old-space-size=128"` | `backend/test/render.test.js` (≤ 128) |
| Worker uvicorn | `--workers 1` (`start.sh`) | `backend/test/render.test.js` |
| Arena malloc glibc | `MALLOC_ARENA_MAX=2` | `backend/test/render.test.js` |
| BLIP/torch | tidak dipasang (`ARG ENABLE_BLIP_FALLBACK=false`) | `backend/test/render.test.js` |
| PORT | dibaca dari env (`${PORT:-7860}`); Back4app: `PORT=8080`, image meng-EXPOSE 8080 | `backend/test/render.test.js` (`loadConfig` → port 8080) |

## Hasil ukur — 30 November 2026 (±22.57 WITA)

Dua kali dijalankan: `node scripts/ukur-ram-server.mjs --lokal --out …` → [`ukur-ram-lokal.txt`](ukur-ram-lokal.txt),
[`ukur-ram-lokal-2.txt`](ukur-ram-lokal-2.txt).

| Keadaan | Ukur 1 | Ukur 2 | Target | Hasil |
|---|---:|---:|---:|---|
| Idle (puncak 20 dtk) | **154 MB** | **154 MB** | < 230 MB | LULUS |
| Selama 1 permintaan deskripsi (puncak) | **167 MB** | **167 MB** | < 230 MB | LULUS |
| 3 detik sesudahnya | 169 MB | 162 MB | — | — |

Rincian: ai-service ±72–79 MB, backend ±64–70 MB, sisanya `conhost.exe`/peluncur venv milik Windows (±18 MB) yang
tidak ada di kontainer Linux.

**Catatan jujur.** Pada kedua pengukuran, permintaan deskripsi berakhir **HTTP 504 `AI_TIMEOUT`** setelah ±25,6 detik:
Google Gemini tidak menjawab dalam batas backend (`AI_TIMEOUT_MS` bawaan 25000). Gangguan yang sama tercatat sejak
±21.00 WITA (lihat `../pemeriksaan-render/`), sedangkan pukul 20.47 WITA deskripsi berhasil dengan pengaturan yang
sama. Angka "selama deskripsi" tetap mewakili beban saat permintaan Gemini sedang berjalan (gambar didekode, klien
`google-genai` dimuat, koneksi HTTPS terbuka), tetapi **belum** termasuk memproses jawaban yang berhasil. Ulangi
setelah Gemini normal. Untuk Back4app disarankan `AI_TIMEOUT_MS=45000` (CPU 0.25).

**Batasan.** Docker dan WSL tidak terpasang di laptop pengembang, jadi angka di atas dari proses Windows asli dengan
pengaturan yang sama seperti image, **bukan** dari kontainer. Ukur di kontainer & di Back4app: **[BELUM DIUJI]**
(DP-14: dasbor Back4app → Metrics).
