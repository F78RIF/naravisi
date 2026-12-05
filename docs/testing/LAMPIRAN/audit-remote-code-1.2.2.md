# Audit kode jarak jauh (remote code) — NaraVisi 1.2.2

Temuan: **TB-08**. Chrome Web Store menolak NaraVisi **1.2.1** pada **5 Desember 2026** dengan alasan
*"Pelanggaran: Menyertakan kode yang dihosting dari jarak jauh dalam item Manifes V3"* (Kebijakan Konten).
Aturan MV3: semua JS/WASM yang dieksekusi wajib ada di dalam paket; yang boleh diunduh saat berjalan hanya **data**.

Dokumen ini mencatat audit paket toko 1.2.1 yang ditolak, perbaikannya, dan hasil audit 1.2.2.
Audit dibuat dengan skrip `scripts/audit-remote-code.mjs` (`npm run audit:remote-code`), bukan dengan tangan.

## 1. Cara audit

| Langkah | Perintah / alat |
|---|---|
| Buka ZIP toko (pembaca ZIP bawaan skrip, tanpa unzip) | `node scripts/audit-remote-code.mjs dist/naravisi-extension-1.2.1-edge.zip --toko` |
| Semua URL `http(s)://` di `.js .mjs .cjs .html .json .css` (termasuk `vendor/`) | regex URL, lalu diklasifikasi: **KODE / DATA / DOKUMEN / NAMESPACE / CONTOH / TIDAK DIKENAL** |
| Nama host CDN kode walau tanpa skema | `cdn.jsdelivr.net, fastly.jsdelivr.net, unpkg.com, cdnjs.cloudflare.com, esm.sh, cdn.skypack.dev, ga.jspm.io, jspm.dev, raw.githubusercontent.com, ajax.googleapis.com, www.gstatic.com, …` |
| Konstruksi kode dinamis | `import(`, `importScripts(`, `new Worker(`, `<script src=http`, `eval(`, `new Function(` |
| Manifest | CSP `extension_pages` (hanya `'self'` + `'wasm-unsafe-eval'`), `update_url`, field `key` di paket toko, skrip manifest ada di paket |
| Uji perilaku (bukan hanya statis) | `cd e2e && npm run test:tanpa-cdn` — semua host diblokir kecuali huggingface.co/hf.co; net-log seluruh browser |

Skrip **gagal** (kode keluar 1) bila ada URL kategori KODE atau TIDAK DIKENAL, import/importScripts/Worker/script ke
http(s), `eval`/`new Function` di kode NaraVisi sendiri, CSP yang mengizinkan sumber skrip luar, atau `key` di paket toko.

## 2. Temuan pada paket 1.2.1 yang ditolak (`naravisi-extension-1.2.1-edge.zip`)

Hasil skrip: **GAGAL (4 URL KODE)**, 21 URL ditemukan.

| # | Berkas | URL | Kelas | Dipakai saat berjalan? | Tindakan 1.2.2 |
|---|---|---|---|---|---|
| 1 | `vendor/tesseract/tesseract.esm.min.js` | `https://cdn.jsdelivr.net/npm/tesseract.js@v…/dist/worker.min.js` | **KODE** (worker JS) | Tidak — NaraVisi memberi `workerPath` lokal. Tetap ada di bundel sebagai nilai bawaan | Ditambal → `/vendor/tesseract/worker.min.js` |
| 2 | `vendor/tesseract/worker.min.js` | `https://cdn.jsdelivr.net/npm/tesseract.js-core@v…` | **KODE** (inti JS + WASM) | Tidak — `corePath` lokal | Ditambal → `/vendor/tesseract` |
| 3 | `vendor/tesseract/worker.min.js` | `https://cdn.jsdelivr.net/npm/@tesseract.js-data/…/4.0.0` | DATA (traineddata), host CDN | Tidak — `langPath` lokal | Ditambal → `/vendor/tessdata` |
| 4 | `vendor/transformers/transformers.min.js` | `` https://cdn.jsdelivr.net/npm/onnxruntime-web@${…}/dist/ `` | **KODE** (`ort-wasm*.mjs` + `.wasm`) | Tidak — `wasmPaths` lokal diisi sebelum sesi ONNX dibuat; nilai bawaan diisi saat modul dimuat | Ditambal → `/vendor/transformers/` |
| 5 | `vendor/transformers/transformers.min.js`, `offscreen/model-offline.js` | `https://huggingface.co/` | DATA (bobot `.onnx`, tokenizer, config) | Ya, hanya setelah pengguna menyetujui unduhan Florence-2 (PF-10) | Tetap (DATA diizinkan) |
| 6 | `shared/config.js` | alamat API server (`…/api/v1`) | DATA (JSON) | Ya | Tetap |
| 7 | `vendor/transformers/transformers.min.js` | `huggingface.co/docs/…` (2), `github.com/huggingface/transformers.js/issues/new/choose`, `gist.github.com/hollance/…`, `developer.mozilla.org/…/Cache`, `web.dev/cross-origin-isolation-guide/` | DOKUMEN (teks pesan galat) | Tidak pernah diunduh | Tetap |
| 8 | `vendor/jsqr/jsQR.js` | `http://en.wikipedia.org/wiki/Bresenham…` | DOKUMEN (komentar) | Tidak | Tetap |
| 9 | `content/content.js`, `shared/icons.js` | `http://www.w3.org/2000/svg` | NAMESPACE (xmlns SVG) | Tidak (pengenal) | Tetap |
| 10 | `shared/config.js`, `pages/pengaturan.js`, `shared/qr.js` | `http://localhost:3000/api/v1`, `https://nama.hf.space`, `https://nama-anda.b4a.run`, `https://bank.co.id@jahat.com` | CONTOH (komentar / teks bantuan) | Tidak | Tetap |
| 11 | `vendor/mediapipe/vision_bundle.mjs` | `type.googleapis.com/mediapipe.tasks…` (tanpa skema) | Nama tipe protobuf, bukan alamat | Tidak | Tetap (bukan host CDN kode) |

Kesimpulan: kode NaraVisi sendiri **tidak pernah** memuat kode dari CDN (semua jalur sudah lokal sejak 1.1), tetapi
bundel pihak ketiga masih membawa alamat jsDelivr sebagai **nilai bawaan**. Pemindai statis toko tidak bisa
membedakan nilai bawaan yang tidak dipakai dari pemuatan sungguhan, sehingga paket ditolak.

### 2.1 Konstruksi kode dinamis (1.2.1 dan 1.2.2 sama)

| Berkas | Konstruksi | Argumen / sumber | Penilaian |
|---|---|---|---|
| `offscreen/baca-teks.js`, `deteksi-objek.js`, `florence.js`, `model-offline.js` | `import(…)` | `chrome.runtime.getURL('vendor/…')` — berkas di paket | Lokal |
| `vendor/mediapipe/vision_bundle.mjs` | `importScripts` / `<script>` buatan | `wasmLoaderPath` = `vendor/mediapipe/wasm/vision_wasm_internal.js` di paket | Lokal |
| `vendor/tesseract/tesseract.esm.min.js` | `new Worker(workerPath)`; Blob+`importScripts` hanya bila `workerBlobURL: true` | NaraVisi memakai `workerBlobURL: false` dan `workerPath` lokal | Lokal |
| `vendor/tesseract/worker.min.js` | `importScripts(corePath)`, `new Function("return this")` | `corePath` lokal; `new Function` hanya polyfill `globalThis` dengan teks tetap | Lokal, tanpa teks dari luar |
| `vendor/transformers/*.{js,mjs}` | `import(wasmPaths.mjs)`, `new Worker`, `new Function` (embind Emscripten) | `wasmPaths` lokal; `new Function` membangun pemanggil dari tanda tangan fungsi di dalam modul WASM yang dibundel | Lokal, tanpa teks dari luar |
| kode NaraVisi (`background.js`, `content/`, `pages/`, `popup/`, `shared/`, `offscreen/`) | `eval`, `new Function` | — | **Tidak ada** |

Manifest 1.2.1 dan 1.2.2: CSP `extension_pages` = `script-src 'self' 'wasm-unsafe-eval'; object-src 'self';`
(tidak ada sumber skrip luar), tanpa `update_url`, paket toko tanpa field `key`.

## 3. Perbaikan (1.2.2)

1. **`scripts/tambal-vendor.mjs`** (dijalankan otomatis sebagai langkah terakhir `npm run vendor`): empat tambalan di
   atas. Setiap pola harus cocok **tepat 1×**; bila pustaka diperbarui dan kodenya berubah, build gagal (tidak diam-diam
   membiarkan alamat CDN). Idempoten. Setelah ditambal, berkas diperiksa lagi: tidak boleh ada host CDN kode tersisa.
   Dites di `e2e/unit/tambal-vendor.test.mjs` (5 tes).
2. **Jalur lokal eksplisit** dengan `chrome.runtime.getURL`:
   - ONNX Runtime/Transformers.js (`offscreen/model-offline.js`): `env.backends.onnx.wasm.wasmPaths = { mjs, wasm }`
     → `vendor/transformers/ort-wasm-simd-threaded.asyncify.{mjs,wasm}`. `allowRemoteModels` tetap `true` hanya
     untuk DATA dari huggingface.co (dijaga penjaga `fetch`: hanya setelah izin pengguna).
   - Tesseract.js (`offscreen/baca-teks.js`): `workerPath`, `corePath`, `langPath` lokal, `workerBlobURL: false`.
     `corePath` menunjuk langsung ke `tesseract-core-simd-lstm.js` (berakhiran `.js`), sehingga worker **tidak**
     memilih varian lain (simd/lstm/biasa) — satu-satunya varian yang mungkin dipakai ada di paket. Data bahasa
     `ind` & `eng` (tessdata_fast 4.1.0) ada di `vendor/tessdata`.
   - MediaPipe (`offscreen/deteksi-objek.js`): fileset = hasil `FilesetResolver.forVisionTasks(
     chrome.runtime.getURL('vendor/mediapipe/wasm'))` untuk browser ber-SIMD; model `vendor/models/*.tflite` lokal.
3. **`scripts/audit-remote-code.mjs`** + `npm run audit:remote-code`; dipanggil otomatis oleh
   `scripts/paket_extension.py` untuk **setiap** ZIP (toko dan rilis). Audit gagal → ZIP dihapus dan build gagal.
   Dites di `e2e/unit/audit-remote-code.test.mjs` (7 tes) dan `e2e/unit/paket-extension.test.mjs`.
4. **Uji perilaku** `e2e/tanpa-cdn.mjs` (`npm run test:tanpa-cdn`).

## 4. Hasil

### 4.1 Audit statis folder `extension/` setelah `npm run vendor` (5 Des 2026)

`node scripts/audit-remote-code.mjs extension` → **BERSIH**: 16 URL (DATA 3, DOKUMEN 7, NAMESPACE 2, CONTOH 4),
KODE 0, TIDAK DIKENAL 0; CSP ✔; WASM dibundel: `vendor/mediapipe/wasm/vision_wasm_internal.wasm`,
`vendor/tesseract/tesseract-core-simd-lstm.wasm`, `vendor/transformers/ort-wasm-simd-threaded.asyncify.wasm`.

### 4.2 Uji e2e dengan CDN diblokir (5 Des 2026, Chromium Playwright, folder `extension/`)

Resolver Chromium: `MAP * ~NOTFOUND`, kecuali `huggingface.co, *.huggingface.co, hf.co, *.hf.co, localhost`.

| Langkah | Hasil |
|---|---|
| Pemblokiran aktif (`fetch` ke cdn.jsdelivr.net dari service worker) | gagal terhubung (`Failed to fetch`) — blokir bekerja |
| PF-06 OCR Tesseract ind+eng | **Lulus** — "Selamat datang di perpustakaan" (muat 159 ms, baca 89 ms) |
| PF-05 deteksi objek MediaPipe (4 foto `examples/gambar/pf05`) | **Lulus** — rambu berhenti; jam; sepeda; lampu lalu lintas |
| PF-10 Florence-2 (unduh bobot dari huggingface.co lalu deskripsi `foto-pantai.png`) | **Lulus** — WebGPU, muat 24,8 dtk, inferensi 39,3 dtk; teks Indonesia dihasilkan |
| Net-log seluruh browser | **Lulus** — permintaan http(s) dari extension hanya `huggingface.co`×141 dan `us.aws.cdn.hf.co`×24 (bobot model); permintaan ke CDN kode: **0**. Lalu lintas Chromium sendiri (bukan extension, mis. pembaruan komponen) dicatat terpisah |

Hasil 5/5 langkah lulus.

### 4.3 Audit ZIP 1.2.2 (5 Des 2026)

Dibuat dengan alamat uji `https://proyek-naravisi.vercel.app` (alamat Vercel final dipasang pemilik proyek saat build
ulang; audit berjalan otomatis lagi saat itu):

```
npm run build:extension -- --api https://proyek-naravisi.vercel.app --toko
npm run build:extension -- --api https://proyek-naravisi.vercel.app --key "E:\kunci-naravisi\naravisi-extension.pem"
node scripts/audit-remote-code.mjs dist/naravisi-extension-1.2.2-edge.zip --toko
```

| Paket | Isi | Audit |
|---|---|---|
| `naravisi-extension-1.2.2-edge.zip` (toko) | 70 berkas, 16,3 MB, versi 1.2.2, **tanpa** `key` | **BERSIH** — 19 URL (DATA 3, DOKUMEN 9, NAMESPACE 2, CONTOH 5), KODE 0, TIDAK DIKENAL 0; CSP ✔; `update_url` ✔; `key` ✔ (tidak ada); `background.js` ✔ |
| `naravisi-extension-1.2.2.zip` (GitHub Release) | 70 berkas, 16,3 MB, versi 1.2.2, `key` → ID `lmiclmfijkhmammedbldehbpbbfmhhme` | **BERSIH** — sama (19 URL, KODE 0) |

Tambahan URL dibanding folder (4.1): alamat API tertanam (DATA) dan tautan kebijakan privasi
`https://f78rif.github.io/naravisi/privasi.html` di tab sambutan & Pengaturan (DOKUMEN, dibuka pengguna di tab baru).
Konstruksi dinamis yang tersisa (`import()`, `importScripts`, `new Worker`, `new Function`) hanya di bundel pihak
ketiga dan seluruhnya menunjuk berkas paket (lihat 2.1); `new Function` tidak dapat berjalan karena CSP tanpa
`unsafe-eval`.

### 4.4 Uji e2e dengan CDN diblokir pada ZIP toko (5 Des 2026)

`node e2e/tanpa-cdn.mjs --zip dist/naravisi-extension-1.2.2-edge.zip` — paket yang akan diunggah, bukan folder sumber:

| Langkah | Hasil |
|---|---|
| Pemblokiran aktif | `Failed to fetch` ke cdn.jsdelivr.net |
| PF-06 OCR | **Lulus** — "Selamat datang di perpustakaan" (muat 467 ms, baca 93 ms) |
| PF-05 deteksi objek | **Lulus** — rambu berhenti; jam; sepeda; lampu lalu lintas |
| PF-10 Florence-2 | **Lulus** — WebGPU, muat 75,8 dtk, inferensi 46,3 dtk; "Lukisan perahu di dalam air, hitam dan putih, …" |
| Net-log | **Lulus** — extension: `huggingface.co`×141, `us.aws.cdn.hf.co`×24; CDN kode: **0** |

Hasil 5/5 langkah lulus.
