# Pemeriksaan Render — pemakaian RAM server (BLIP mati)

Render Free menyediakan **512 MB RAM** untuk kontainer. Targetnya di bawah **450 MB**, baik saat idle maupun selama
satu permintaan deskripsi. Kontainer berisi backend Node.js dan ai-service Python
(`deploy/huggingface/Dockerfile`, dengan `ENABLE_BLIP_FALLBACK=false`).

## Pengaturan hemat memori di image

| Pengaturan | Letak | Fungsi |
|---|---|---|
| `uvicorn --workers 1` | `deploy/huggingface/start.sh` | hanya satu proses Python (setiap worker tambahan berarti satu salinan aplikasi lagi) |
| `NODE_OPTIONS="--max-old-space-size=192"` | `Dockerfile` (ENV) | heap V8 backend dibatasi 192 MB, jadi GC bekerja sebelum RAM kontainer habis |
| `MALLOC_ARENA_MAX=2` | `Dockerfile` (ENV) | glibc tidak membuat banyak arena malloc per thread (sumber umum RSS membengkak di kontainer) |
| BLIP/torch tidak dipasang | `Dockerfile` (ARG bawaan `false`) | tanpa torch & transformers; cadangan AI lewat `CAPTION_CHAIN` cloud |
| Impor malas | `ai-service/app/gemini.py`, `providers.py` | `google-genai` baru dimuat saat deskripsi pertama; torch tidak pernah dimuat |

## Hasil ukur — 30 November 2026

Berkas: [`ukur-ram-lokal.txt`](ukur-ram-lokal.txt). Dibuat dengan
`node scripts/ukur-ram-server.mjs --lokal --out docs/testing/LAMPIRAN/pemeriksaan-render/ukur-ram-lokal.txt`.

| Keadaan | RAM (jumlah pohon proses) | Target | Hasil |
|---|---:|---:|---|
| Idle (puncak selama 20 detik) | **154 MB** | < 450 MB | LULUS |
| Selama 1 deskripsi Gemini (puncak) | **167 MB** | < 450 MB | LULUS |
| 3 detik sesudah deskripsi | 161 MB | — | — |

Rinciannya: ai-service ±72–79 MB, backend ±64–70 MB, dan sisanya `conhost.exe`/peluncur venv milik Windows (±18 MB),
yang tidak ada di kontainer Linux. Deskripsi berhasil (HTTP 201, provider `gemini`), lalu akun uji sementara dihapus.

**Batasan pengukuran.** Docker dan WSL tidak terpasang di laptop pengembang, jadi angka di atas berasal dari proses
Windows asli dengan pengaturan yang sama seperti image (working set seluruh pohon proses), **bukan** dari
`docker stats`. Di kontainer Linux biasanya ada tambahan beberapa MB untuk `tini` dan `bash` `start.sh`, dan
uvicorn[standard] memuat uvloop/httptools. Selisih itu masih jauh di bawah sisa ±280 MB menuju target.

## Uji asap entrypoint image (`start.sh`) — 30 November 2026

Docker tidak terpasang, jadi image **tidak dibangun** (`docker build` [BELUM DIUJI]). Sebagai gantinya, entrypoint image
`deploy/huggingface/start.sh` dijalankan di Git Bash dengan variabel yang sama seperti image dan Render:
`APP_ENV=production`, `PORT=10000`, `RENDER_EXTERNAL_URL`, `NODE_OPTIONS`, `MALLOC_ARENA_MAX`, BLIP mati, dan MySQL
lokal (Laragon, `DB_SSL=false`). Nilai rahasia diganti dengan nilai uji buatan. Lalu dijalankan
`node scripts/uji-asap-server.mjs --url http://127.0.0.1:10000`. Hasilnya ada di [`uji-asap-startsh.txt`](uji-asap-startsh.txt).

## Pindai rahasia

[`pindai-rahasia.log`](pindai-rahasia.log) (`python -I scripts/pindai_rahasia.py`): 298 berkas dilacak dan 101 commit
dipindai. Tidak ada `.env` yang dilacak. Ada 1 temuan lama di riwayat `5ec5bd1`, yaitu nilai palsu tes
`kunci-sandbox-palsu-uji` (bukan kunci sungguhan, sudah dicatat di `pemeriksaan-deploy/`). `render.yaml` tidak berisi
nilai rahasia (semua `sync: false`, diperiksa `backend/test/render.test.js`).

## Ukur di kontainer — [BELUM DIUJI]

Jalankan di komputer yang punya Docker (atau di Render: menu **Metrics → Memory**):

```bash
docker build -f deploy/huggingface/Dockerfile -t naravisi .
docker run -d --name nv-ukur -p 7860:7860 --env-file <berkas-env-uji> naravisi
node scripts/ukur-ram-server.mjs --docker nv-ukur --url http://localhost:7860 \
  --out docs/testing/LAMPIRAN/pemeriksaan-render/ukur-ram-docker.txt
docker rm -f nv-ukur
```

`<berkas-env-uji>` berisi variabel yang sama dengan daftar di `render.yaml`. Untuk uji lokal, pakai MySQL lokal dengan
`DB_SSL=false` dan `PUBLIC_URL=https://contoh.invalid`. Jangan meng-commit berkas ini.
