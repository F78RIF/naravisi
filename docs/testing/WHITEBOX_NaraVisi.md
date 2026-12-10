# Dokumen Pengujian White Box — NaraVisi

## 1. Identitas dokumen

| Butir | Keterangan |
|---|---|
| Nama aplikasi | NaraVisi — extension Chrome pendeskripsi gambar untuk pengguna tunanetra |
| Versi | 1.2.1; F6 dianalisis ulang (429 → istirahat) & F11 (cache) ditambahkan pada commit `9a49f50`; analisis F1–F7 pada 1.1.0 (commit `8904872`), F8–F9 & coverage baru pada commit `3b96eb6` + tes white box 30 Nov; F8 dianalisis ulang & F10 ditambahkan pada commit `f962bcb` (Render); F13 & F1 revisi pada commit `8a121ce` (proxy); F14 (Midtrans Snap) 1 Des 2026 sore; **1.2.2** (5 Des 2026): F15–F18 untuk Vercel (commit `e6698eb`) dan persetujuan data (commit `25f655c`) |
| Tanggal pengujian | 29 November 2026; diperbarui 30 November 2026 (F8, F9, F10, T-06..T-10, coverage 5.0) dan 1 Desember 2026 (F6 revisi, F11, F12, F13, F1 revisi, F14, T-11..T-15, coverage 5.0a & 5.0b) dan **5 Desember 2026** (F15–F18, T-16..T-17, coverage 5.0c) |
| Penguji | Ahmad Rafif Rafi |
| Mata kuliah | Implementasi dan Pengujian Perangkat Lunak (IPPL) — tahap 100% |
| Jenis pengujian | White Box: basis path testing (McCabe) + code coverage |
| Lingkungan | Windows 11 Home Single Language 10.0.26200 · Node.js v26.13.0 (`node --test`) · Python 3.12.10 + pytest 9.1.1 · SQLite di memori (skema sama dengan MySQL) · Midtrans **Sandbox** (dipalsukan di tingkat HTTP/klien untuk tes unit) |

Dokumen pasangan: `docs/testing/BLACKBOX_NaraVisi.md`. Log mentah: `docs/testing/LAMPIRAN/`.

## 2. Metode

**Basis path testing.** Untuk setiap fungsi:

1. Kode dipecah menjadi **node** (kumpulan pernyataan berurutan yang diakhiri satu keputusan atau satu aksi) dan
   **edge** (perpindahan kendali). Kondisi majemuk (`a || b`, `a && b`) dipecah menjadi satu node per kondisi
   sederhana, sesuai aturan Pressman. `throw`/`return` diarahkan ke satu node "Selesai".
2. Digambar **flowchart** (bentuk) dan **flow graph** (lingkaran bernomor) dengan Mermaid.
3. **Cyclomatic Complexity** dihitung dengan tiga cara:
   - V(G) = E − N + 2 (E = jumlah edge, N = jumlah node),
   - V(G) = P + 1 (P = jumlah node predikat/keputusan),
   - V(G) = jumlah region (area tertutup pada flow graph + 1 area luar; setiap node keputusan biner menutup satu region).
4. Disusun **jalur independen** sebanyak V(G). Independensi diperiksa dengan menghitung rank vektor-edge jalur
   (eliminasi Gauss); rank harus sama dengan V(G).
5. Setiap jalur diberi **kasus uji**. Jalur yang belum punya tes dibuatkan tes unit baru **tanpa mengubah kode
   aplikasi**. Jalur yang secara logika tidak mungkin dicapai ditandai *tidak layak (infeasible)* beserta alasannya.

**Aturan yang dipakai saat menggambar graf** (agar konsisten):
- Ekspresi yang hanya **memilih nilai** (operator `?:` untuk mengisi variabel, `??`, `?.`) tidak dihitung sebagai
  node keputusan karena tidak mengubah alur; cabangnya tetap ikut terukur di *branch coverage* bagian 5.
- Pemanggilan fungsi lain (mis. `v.email`, `verifyPassword`) dianggap satu pernyataan, kecuali bila disebut
  "digambar langsung" (F5: `assertNotLastAdmin`).
- `try/catch` digambar sebagai keputusan "terjadi galat?".

**Pengecekan otomatis.** Semua angka E, N, P, V(G), rank jalur, cakupan edge, dan keberadaan nama tes di log
dihitung oleh skrip, bukan diisi tangan. Skrip menolak dokumen bila (a) suatu jalur tidak sah di graf, (b) rank ≠ V(G),
(c) ada edge yang tidak dilalui jalur layak kecuali edge milik jalur infeasible, atau (d) nama tes tidak ditemukan sebagai
"lulus" di log `LAMPIRAN/`.

**Kode bukti nama tes:** **B:berkas** = `backend/test/<berkas>.test.js`, **BVA** = `backend/test/batasNilai.test.js`,
**P:berkas** = `ai-service/tests/<berkas>.py`, **U:berkas** = `e2e/unit/<berkas>.test.mjs`.

## 3. Fungsi yang dianalisis

| # | Fungsi | Lokasi | Alasan dipilih | E | N | P | **V(G)** | Jalur diuji | Infeasible |
|---|---|---|---|---|---|---|---|---|---|
| F1 | `login` (revisi 1 Des: + batas per akun) | `backend/src/services/accountService.js:93` | cek sandi + batas 10 gagal (RF-05) | 19 | 15 | 5 | **6** | 6 lulus | 0 |
| F2 | `decodeImagePayload` | `backend/src/lib/image.js:41` | magic bytes & batas 5 MB (RF-09) | 38 | 25 | 14 | **15** | 14 lulus | 1 |
| F3 | `increment (dipanggil reserve)` | `backend/src/services/quotaService.js:37` | pemesanan kuota atomik & balapan (RF-09) | 14 | 11 | 4 | **5** | 5 lulus | 0 |
| F4 | `handleNotification` | `backend/src/services/paymentService.js:133` | webhook Midtrans: tanda tangan, nominal, Status API (RF-25) | 25 | 18 | 8 | **9** | 9 lulus | 0 |
| F5 | `deleteUser + assertNotLastAdmin` | `backend/src/services/adminService.js:109` | konfirmasi email & Admin terakhir (RF-30) | 17 | 12 | 6 | **7** | 7 lulus | 0 |
| F6 | `CaptionRouter.describe` (revisi 1 Des) | `ai-service/app/service.py:309` | alur Gemini → cadangan, 429 → istirahat (PF-04/PF-13) | 35 | 25 | 11 | **12** | 10 lulus | 2 |
| F7 | `urutkanBaris` | `extension/shared/ocr.js:31` | urutan atas→bawah, kiri→kanan (PF-06) | 10 | 8 | 3 | **4** | 4 lulus | 0 |
| F8 | `tandaServerTidur` | `extension/shared/config.js:166` | server online tidur / Render HTML loading → pesan & coba ulang (deploy, RNF-12) | 21 | 13 | 9 | **10** | 10 lulus | 0 |
| F9 | `mysqlSslFrom` | `backend/src/config.js:49` | TLS ke MySQL online TiDB/Aiven (deploy, RNF-07) | 28 | 20 | 9 | **10** | 10 lulus | 0 |
| F10 | `tungguServerBangun` | `extension/shared/config.js:231` | tunggu Render bangun: pesan sekali, jeda bertahap, batas ±90 dtk (deploy, RNF-12) | 12 | 9 | 4 | **5** | 5 lulus | 0 |
| F11 | bagian cache `descriptionService.describe` | `backend/src/services/descriptionService.js:61` | cache hash gambar: kapan AI dipanggil, kuota kembali, apa yang di-cache (PF-13) | 22 | 16 | 7 | **8** | 7 lulus | 1 |
| F12 | `GeminiCaptioner.describe_structured` | `ai-service/app/gemini.py:230` | JSON mode / mode teks Gemma, beralih otomatis (RF-10/PF-13) | 21 | 16 | 6 | **7** | 7 lulus | 0 |
| F13 | middleware header keamanan (HSTS) | `backend/src/app.js:35` | HSTS di belakang proxy, CORS, preflight (RNF-07) | 13 | 10 | 4 | **5** | 5 lulus | 0 |
| F14 | `create` (transaksi Premium) | `backend/src/services/paymentService.js:38` | Snap Midtrans Sandbox / simulasi; Snap ditolak → transaksi `gagal` (RF-24/25; temuan uji manual T-14) | 13 | 11 | 3 | **4** | 4 lulus | 0 |
| F15 | `caption` (AI langsung, mode direct) | `backend/src/services/ai/directAiClient.js:106` | rantai Gemini → cadangan dari Node, istirahat di DB lintas instance, batas waktu total (PF-04/PF-13, Vercel) | 29 | 21 | 9 | **10** | 9 lulus | 1 |
| F16 | gerbang persetujuan `requestDescription` + `hanyaPerangkat` | `extension/background.js:738`, `:810` | gambar tidak dikirim tanpa "Setuju" (RNF-13, Chrome Web Store) | 14 | 11 | 4 | **5** | 2 lulus, 3 [BELUM DIUJI] | 0 |
| F17 | `kompresKeBatas` | `extension/shared/kompres-gambar.js:24` | gambar dikecilkan sampai muat batas body Vercel (RF-09) | 14 | 11 | 4 | **5** | 5 lulus | 0 |
| F18 | `createHandler` → `handler` + `galatAwal` | `backend/api/index.js:32`, `:43` | cold start fungsi Vercel: 503 aman, bangun ulang (deploy, RNF-13) | 14 | 11 | 4 | **5** | 5 lulus | 0 |

Tes unit baru yang ditulis untuk jalur yang sebelumnya belum diuji (semua lulus, kode aplikasi tidak diubah):

| Berkas tes baru | Jumlah tes | Jalur yang sebelumnya **belum** punya tes |
|---|---|---|
| `backend/test/whitebox.test.js` | 41 | F3 J4 & J5 (baris 52–59 `quotaService.js` sebelumnya tidak tercakup), F4 J5 & J8 (status Midtrans tidak dikenal), F2 J10 (lolos perkiraan tetapi ditolak setelah decode); jalur lain F1–F5 dibuat eksplisit satu tes per jalur |
| `ai-service/tests/test_whitebox.py` | 8 + 10 | F6 J1 (rantai kosong), J6, J7, J8 (slot cadangan belum siap); 1 Des: kelas `TestCaptionRouterBasisPathRevisi` J1–J10 untuk F6 revisi |
| `backend/test/whitebox-cache.test.js` (1 Des) | 7 | F11 K1–K7; K6 (hasil BLIP tidak di-cache) dan K2/K7 (kuota kembali) tidak punya padanan di tes lain |
| `e2e/unit/whitebox-urutan.test.mjs` | 5 | F7 J1, J2, J4 dan nilai batas selisih tepat setengah tinggi |
| `backend/test/whitebox-midtrans.test.js` (1 Des sore) | 9 | F14 M4 (Snap menolak → transaksi `gagal`, 502, tetap Gratis) **belum pernah diuji**; `createTransaction` gagal karena 401 / jaringan / 201 tanpa `redirect_url` / 500 (baris 28–29 `midtransClient.js` sebelumnya tidak tercakup) |
| `backend/test/aiDirect.test.js`, `vercel.test.js`, `serverless.test.js` (5 Des) | 14 + 10 + 8 | F15 D1–D10; F18 V1–V4; V5 (`SERVER_BELUM_SIAP` + bangun ulang) ditambahkan saat analisis white box 5 Des 2026 |
| `e2e/unit/kompres-gambar.test.mjs` (5 Des) | 6 | F17 K1–K4; K5 (ukuran JPEG tidak menurun, edge 6 → 2) ditambahkan saat analisis white box 5 Des 2026 |

## 4. Analisis per fungsi

### F1 — Login: cek kata sandi + batas login gagal

- **Fungsi:** `login` · **Lokasi:** `backend/src/services/accountService.js:93` (baris 93–114) · **Kebutuhan:** RF-05, RNF-09
- **Revisi 1 Desember 2026** (temuan uji Back4app T-13): pembatas kedua per **akun** (20 gagal / 15 menit, kunci =
  hash SHA-256 email) ditambahkan di samping pembatas per (akun, IP) (10 gagal). Keduanya digabung di node 5
  (`max(...) > 0`) dan diperbarui bersama di node 10/11, jadi **struktur graf tidak berubah** (V(G) tetap 6). Isi node 4,
  10, 11 diperbarui; nomor baris di bawah mengikuti kode baru.

**1. Potongan kode** (nomor = nomor baris di berkas):

```js
93    async function login(body, { ip = '-' } = {}) {
94      const email = v.email(body);
95      const kataSandi = typeof body?.kata_sandi === 'string' ? body.kata_sandi : '';
96      if (!kataSandi) throw Errors.validation('kata_sandi', 'Kata sandi wajib diisi.');
97  
98      const akun = kunciAkun(email);
99      const key = `${akun}|${ip}`;
100     const wait = Math.max(loginLimiter.blockedFor(key), akunLimiter.blockedFor(akun));
101     if (wait > 0) throw Errors.tooManyAttempts(Math.ceil(wait / 60000));
102 
103     const user = await db.get('SELECT user_id, peran, status_akun, kata_sandi, tanggal_registrasi FROM users WHERE email = ?', [email]);
104     const ok = await verifyPassword(kataSandi, user?.kata_sandi ?? DUMMY_HASH);
105     if (!user || !ok) {
106       loginLimiter.fail(key);
107       akunLimiter.fail(akun);
108       throw Errors.invalidCredentials();
109     }
110     loginLimiter.reset(key);
111     akunLimiter.reset(akun);
112     if (user.status_akun !== 'aktif') throw Errors.accountDisabled();
113     return { token: issueToken(user), user: await profile(user.user_id) };
114   }
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 94–95 | email = v.email(body); kataSandi = … | proses |
| 2 | 96 | kataSandi kosong? | **keputusan** |
| 3 | 96 | throw 400 VALIDATION_ERROR | proses |
| 4 | 98–100 | akun = hash(email); key = akun/ip; wait = max(blockedFor(key), blockedFor(akun)) | proses |
| 5 | 101 | wait > 0? | **keputusan** |
| 6 | 101 | throw 429 TOO_MANY_ATTEMPTS | proses |
| 7 | 103–104 | user = SELECT users; ok = verifyPassword(…) | proses |
| 8 | 105 | user tidak ada? | **keputusan** |
| 9 | 105 | sandi salah (!ok)? | **keputusan** |
| 10 | 106–108 | loginLimiter.fail(key); akunLimiter.fail(akun); throw 401 | proses |
| 11 | 110–111 | loginLimiter.reset(key); akunLimiter.reset(akun) | proses |
| 12 | 112 | status_akun bukan aktif? | **keputusan** |
| 13 | 112 | throw 403 ACCOUNT_DISABLED | proses |
| 14 | 113 | return token + profil | proses |
| 15 | – | Selesai | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1["1. email = v.email(body), kataSandi = …"]
  N2{"2. kataSandi kosong?"}
  N3["3. throw 400 VALIDATION_ERROR"]
  N4["4. akun = hash(email), key = akun/ip, wait = max(blockedFor per IP, per akun)"]
  N5{"5. wait > 0?"}
  N6["6. throw 429 TOO_MANY_ATTEMPTS"]
  N7["7. user = SELECT users, ok = verifyPassword(…)"]
  N8{"8. user tidak ada?"}
  N9{"9. sandi salah (!ok)?"}
  N10["10. fail(key), fail(akun), throw 401"]
  N11["11. reset(key), reset(akun)"]
  N12{"12. status_akun bukan aktif?"}
  N13["13. throw 403 ACCOUNT_DISABLED"]
  N14["14. return token + profil"]
  N15(["Selesai"])
  S --> N1
  N1 --> N2
  N2 -->|ya| N3
  N2 -->|tidak| N4
  N3 --> N15
  N4 --> N5
  N5 -->|ya| N6
  N5 -->|tidak| N7
  N6 --> N15
  N7 --> N8
  N8 -->|ya| N10
  N8 -->|tidak| N9
  N9 -->|ya| N10
  N9 -->|tidak| N11
  N10 --> N15
  N11 --> N12
  N12 -->|ya| N13
  N12 -->|tidak| N14
  N13 --> N15
  N14 --> N15
```

**2b. Flow graph** (lingkaran = node bernomor, panah = edge)

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n9((9))
  n10((10))
  n11((11))
  n12((12))
  n13((13))
  n14((14))
  n15((15))
  n1 --> n2
  n2 -->|Y| n3
  n2 -->|T| n4
  n3 --> n15
  n4 --> n5
  n5 -->|Y| n6
  n5 -->|T| n7
  n6 --> n15
  n7 --> n8
  n8 -->|Y| n10
  n8 -->|T| n9
  n9 -->|Y| n10
  n9 -->|T| n11
  n10 --> n15
  n11 --> n12
  n12 -->|Y| n13
  n12 -->|T| n14
  n13 --> n15
  n14 --> n15
```

Keterangan edge: **Y** = kondisi benar, **T** = kondisi salah.

**3. Cyclomatic Complexity**

- Jumlah edge **E = 19**, jumlah node **N = 15**, node predikat (keputusan) **P = 5** (node 2, 5, 8, 9, 12).
- Cara 1: V(G) = E − N + 2 = 19 − 15 + 2 = **6**
- Cara 2: V(G) = P + 1 = 5 + 1 = **6**
- Cara 3: jumlah region = 5 region tertutup + 1 region luar = **6** — R1 (ditutup cabang node 2), R2 (ditutup cabang node 5), R3 (ditutup cabang node 8), R4 (ditutup cabang node 9), R5 (ditutup cabang node 12), R6 (region luar).
- **Ketiga cara memberi hasil sama: V(G) = 6.** Artinya minimal 6 jalur independen perlu diuji.

**4. Jalur independen (basis path)**

- **J1:** 1 → 2 → 3 → 15
- **J2:** 1 → 2 → 4 → 5 → 6 → 15
- **J3:** 1 → 2 → 4 → 5 → 7 → 8 → 10 → 15
- **J4:** 1 → 2 → 4 → 5 → 7 → 8 → 9 → 10 → 15
- **J5:** 1 → 2 → 4 → 5 → 7 → 8 → 9 → 11 → 12 → 13 → 15
- **J6:** 1 → 2 → 4 → 5 → 7 → 8 → 9 → 11 → 12 → 14 → 15

Rank vektor-edge dari 6 jalur di atas = 6 = V(G), jadi jalur-jalur ini saling independen (diperiksa dengan eliminasi Gauss). Semua edge dilalui oleh jalur yang layak dieksekusi.

**5. Kasus uji per jalur**

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| J1 | kata_sandi = "" | 400 VALIDATION_ERROR | ditolak 400 VALIDATION_ERROR | Lulus | B:whitebox "jalur 1: kata sandi kosong → 400 VALIDATION_ERROR (node 2 benar)" |
| J2 | 10× sandi salah dari IP sama, lalu sandi benar | 429 TOO_MANY_ATTEMPTS | ditolak 429 TOO_MANY_ATTEMPTS | Lulus | B:whitebox "jalur 2: sedang dikunci (10 gagal) → 429 TOO_MANY_ATTEMPTS walau sandi benar (node 5 benar)"; B:security "E-01: 10 login gagal berturut-turut → dikunci 15 menit, lalu bisa lagi" |
| J3 | email tidakada@uji.id | 401 INVALID_CREDENTIALS, hitungan gagal +1 | ditolak 401 INVALID_CREDENTIALS | Lulus | B:whitebox "jalur 3: email tidak terdaftar → 401 INVALID_CREDENTIALS (node 8 benar)" |
| J4 | email terdaftar, sandi salah | 401 INVALID_CREDENTIALS (pesan sama dengan J3) | ditolak 401 INVALID_CREDENTIALS | Lulus | B:whitebox "jalur 4: email ada, sandi salah → 401 INVALID_CREDENTIALS (node 8 salah, node 9 benar)" |
| J5 | sandi benar, status_akun = nonaktif | 403 ACCOUNT_DISABLED | ditolak 403 ACCOUNT_DISABLED | Lulus | B:whitebox "jalur 5: sandi benar, akun nonaktif → 403 ACCOUNT_DISABLED (node 12 benar)" |
| J6 | Admin uji, sandi benar | token JWT (3 bagian) + profil | token 3 bagian, email profil cocok | Lulus | B:whitebox "jalur 6: sandi benar, akun aktif → token + profil (node 12 salah)" |

### F2 — Validasi gambar: magic bytes & ukuran

- **Fungsi:** `decodeImagePayload` · **Lokasi:** `backend/src/lib/image.js:41` (baris 41–67) · **Kebutuhan:** RF-09

**1. Potongan kode** (nomor = nomor baris di berkas):

```js
41  export function decodeImagePayload(input, { maxBytes }) {
42    if (input === undefined || input === null || input === '') throw Errors.imageMissing();
43    if (typeof input !== 'string') throw Errors.imageInvalid();
44  
45    let b64 = input.trim();
46    if (b64.startsWith('data:')) {
47      const comma = b64.indexOf(',');
48      if (comma === -1 || !b64.slice(0, comma).includes(';base64')) throw Errors.imageInvalid();
49      b64 = b64.slice(comma + 1);
50    }
51    b64 = b64.replace(/\s+/g, '');
52  
53    // Tolak lebih awal sebelum decode: panjang base64 ≈ 4/3 ukuran byte.
54    if (Math.floor((b64.length * 3) / 4) > maxBytes + 3) throw Errors.imageTooLarge(maxBytes);
55    if (b64.length === 0 || b64.length % 4 !== 0 || !BASE64_RE.test(b64)) {
56      throw Errors.imageInvalid();
57    }
58  
59    const buffer = Buffer.from(b64, 'base64');
60    if (buffer.length === 0) throw Errors.imageInvalid();
61    if (buffer.length > maxBytes) throw Errors.imageTooLarge(maxBytes);
62  
63    const mime = sniffImageMime(buffer);
64    if (!mime) throw Errors.imageUnsupported();
65  
66    return { buffer, mime, base64: b64 };
67  }
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 42 | input === undefined? | **keputusan** |
| 2 | 42 | input === null? | **keputusan** |
| 3 | 42 | input === ''? | **keputusan** |
| 4 | 42 | throw 400 IMAGE_MISSING | proses |
| 5 | 43 | input bukan string? | **keputusan** |
| 6 | 43 | throw 400 IMAGE_INVALID | proses |
| 7 | 45–46 | b64 = input.trim(); diawali 'data:'? | **keputusan** |
| 8 | 47–48 | comma = indexOf(','); comma === -1? | **keputusan** |
| 9 | 48 | awalan tanpa ';base64'? | **keputusan** |
| 10 | 48 | throw 400 IMAGE_INVALID | proses |
| 11 | 49 | b64 = b64.slice(comma + 1) | proses |
| 12 | 51–54 | hapus spasi; perkiraan byte > maxBytes + 3? | **keputusan** |
| 13 | 54 | throw 413 IMAGE_TOO_LARGE | proses |
| 14 | 55 | panjang b64 = 0? | **keputusan** |
| 15 | 55 | panjang bukan kelipatan 4? | **keputusan** |
| 16 | 55 | tidak cocok pola base64? | **keputusan** |
| 17 | 56 | throw 400 IMAGE_INVALID | proses |
| 18 | 59–60 | buffer = Buffer.from(b64); buffer kosong? | **keputusan** |
| 19 | 60 | throw 400 IMAGE_INVALID | proses |
| 20 | 61 | buffer.length > maxBytes? | **keputusan** |
| 21 | 61 | throw 413 IMAGE_TOO_LARGE | proses |
| 22 | 63–64 | mime = sniffImageMime(buffer); tidak dikenal? | **keputusan** |
| 23 | 64 | throw 415 IMAGE_UNSUPPORTED | proses |
| 24 | 66 | return buffer, mime, base64 | proses |
| 25 | – | Selesai | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1{"1. input === undefined?"}
  N2{"2. input === null?"}
  N3{"3. input === ''?"}
  N4["4. throw 400 IMAGE_MISSING"]
  N5{"5. input bukan string?"}
  N6["6. throw 400 IMAGE_INVALID"]
  N7{"7. b64 = input.trim(), diawali 'data:'?"}
  N8{"8. comma = indexOf(','), comma === -1?"}
  N9{"9. awalan tanpa ',base64'?"}
  N10["10. throw 400 IMAGE_INVALID"]
  N11["11. b64 = b64.slice(comma + 1)"]
  N12{"12. hapus spasi, perkiraan byte > maxBytes + 3?"}
  N13["13. throw 413 IMAGE_TOO_LARGE"]
  N14{"14. panjang b64 = 0?"}
  N15{"15. panjang bukan kelipatan 4?"}
  N16{"16. tidak cocok pola base64?"}
  N17["17. throw 400 IMAGE_INVALID"]
  N18{"18. buffer = Buffer.from(b64), buffer kosong?"}
  N19["19. throw 400 IMAGE_INVALID"]
  N20{"20. buffer.length > maxBytes?"}
  N21["21. throw 413 IMAGE_TOO_LARGE"]
  N22{"22. mime = sniffImageMime(buffer), tidak dikenal?"}
  N23["23. throw 415 IMAGE_UNSUPPORTED"]
  N24["24. return buffer, mime, base64"]
  N25(["Selesai"])
  S --> N1
  N1 -->|ya| N4
  N1 -->|tidak| N2
  N2 -->|ya| N4
  N2 -->|tidak| N3
  N3 -->|ya| N4
  N3 -->|tidak| N5
  N4 --> N25
  N5 -->|ya| N6
  N5 -->|tidak| N7
  N6 --> N25
  N7 -->|ya| N8
  N7 -->|tidak| N12
  N8 -->|ya| N10
  N8 -->|tidak| N9
  N9 -->|ya| N10
  N9 -->|tidak| N11
  N10 --> N25
  N11 --> N12
  N12 -->|ya| N13
  N12 -->|tidak| N14
  N13 --> N25
  N14 -->|ya| N17
  N14 -->|tidak| N15
  N15 -->|ya| N17
  N15 -->|tidak| N16
  N16 -->|ya| N17
  N16 -->|tidak| N18
  N17 --> N25
  N18 -->|ya| N19
  N18 -->|tidak| N20
  N19 --> N25
  N20 -->|ya| N21
  N20 -->|tidak| N22
  N21 --> N25
  N22 -->|ya| N23
  N22 -->|tidak| N24
  N23 --> N25
  N24 --> N25
```

**2b. Flow graph** (lingkaran = node bernomor, panah = edge)

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n9((9))
  n10((10))
  n11((11))
  n12((12))
  n13((13))
  n14((14))
  n15((15))
  n16((16))
  n17((17))
  n18((18))
  n19((19))
  n20((20))
  n21((21))
  n22((22))
  n23((23))
  n24((24))
  n25((25))
  n1 -->|Y| n4
  n1 -->|T| n2
  n2 -->|Y| n4
  n2 -->|T| n3
  n3 -->|Y| n4
  n3 -->|T| n5
  n4 --> n25
  n5 -->|Y| n6
  n5 -->|T| n7
  n6 --> n25
  n7 -->|Y| n8
  n7 -->|T| n12
  n8 -->|Y| n10
  n8 -->|T| n9
  n9 -->|Y| n10
  n9 -->|T| n11
  n10 --> n25
  n11 --> n12
  n12 -->|Y| n13
  n12 -->|T| n14
  n13 --> n25
  n14 -->|Y| n17
  n14 -->|T| n15
  n15 -->|Y| n17
  n15 -->|T| n16
  n16 -->|Y| n17
  n16 -->|T| n18
  n17 --> n25
  n18 -->|Y| n19
  n18 -->|T| n20
  n19 --> n25
  n20 -->|Y| n21
  n20 -->|T| n22
  n21 --> n25
  n22 -->|Y| n23
  n22 -->|T| n24
  n23 --> n25
  n24 --> n25
```

Keterangan edge: **Y** = kondisi benar, **T** = kondisi salah.

**3. Cyclomatic Complexity**

- Jumlah edge **E = 38**, jumlah node **N = 25**, node predikat (keputusan) **P = 14** (node 1, 2, 3, 5, 7, 8, 9, 12, 14, 15, 16, 18, 20, 22).
- Cara 1: V(G) = E − N + 2 = 38 − 25 + 2 = **15**
- Cara 2: V(G) = P + 1 = 14 + 1 = **15**
- Cara 3: jumlah region = 14 region tertutup + 1 region luar = **15** — R1 (ditutup cabang node 1), R2 (ditutup cabang node 2), R3 (ditutup cabang node 3), R4 (ditutup cabang node 5), R5 (ditutup cabang node 7), R6 (ditutup cabang node 8), R7 (ditutup cabang node 9), R8 (ditutup cabang node 12), R9 (ditutup cabang node 14), R10 (ditutup cabang node 15), R11 (ditutup cabang node 16), R12 (ditutup cabang node 18), R13 (ditutup cabang node 20), R14 (ditutup cabang node 22), R15 (region luar).
- **Ketiga cara memberi hasil sama: V(G) = 15.** Artinya minimal 15 jalur independen perlu diuji.

**4. Jalur independen (basis path)**

- **J1:** 1 → 4 → 25
- **J2:** 1 → 2 → 4 → 25
- **J3:** 1 → 2 → 3 → 4 → 25
- **J4:** 1 → 2 → 3 → 5 → 6 → 25
- **J5:** 1 → 2 → 3 → 5 → 7 → 12 → 13 → 25
- **J6:** 1 → 2 → 3 → 5 → 7 → 12 → 14 → 17 → 25
- **J7:** 1 → 2 → 3 → 5 → 7 → 12 → 14 → 15 → 17 → 25
- **J8:** 1 → 2 → 3 → 5 → 7 → 12 → 14 → 15 → 16 → 17 → 25
- **J9:** 1 → 2 → 3 → 5 → 7 → 12 → 14 → 15 → 16 → 18 → 19 → 25 — *tidak layak dieksekusi (infeasible)*
- **J10:** 1 → 2 → 3 → 5 → 7 → 12 → 14 → 15 → 16 → 18 → 20 → 21 → 25
- **J11:** 1 → 2 → 3 → 5 → 7 → 12 → 14 → 15 → 16 → 18 → 20 → 22 → 23 → 25
- **J12:** 1 → 2 → 3 → 5 → 7 → 12 → 14 → 15 → 16 → 18 → 20 → 22 → 24 → 25
- **J13:** 1 → 2 → 3 → 5 → 7 → 8 → 10 → 25
- **J14:** 1 → 2 → 3 → 5 → 7 → 8 → 9 → 10 → 25
- **J15:** 1 → 2 → 3 → 5 → 7 → 8 → 9 → 11 → 12 → 14 → 15 → 16 → 18 → 20 → 22 → 24 → 25

Rank vektor-edge dari 15 jalur di atas = 15 = V(G), jadi jalur-jalur ini saling independen (diperiksa dengan eliminasi Gauss). Semua edge dilalui oleh jalur yang layak dieksekusi.

**5. Kasus uji per jalur**

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| J1 | undefined | 400 IMAGE_MISSING | IMAGE_MISSING | Lulus | B:whitebox "jalur 1–3: undefined / null / "" → IMAGE_MISSING (node 1, 2, 3 benar)" |
| J2 | null | 400 IMAGE_MISSING | IMAGE_MISSING | Lulus | B:whitebox "jalur 1–3: …" |
| J3 | "" (string kosong) | 400 IMAGE_MISSING | IMAGE_MISSING | Lulus | B:whitebox "jalur 1–3: …"; B:image "menolak gambar kosong" |
| J4 | 12345 (angka) | 400 IMAGE_INVALID | IMAGE_INVALID | Lulus | B:whitebox "jalur 4: bukan string → IMAGE_INVALID (node 5 benar)" |
| J5 | "A"×20, maxBytes 10 | 413 IMAGE_TOO_LARGE sebelum decode | IMAGE_TOO_LARGE | Lulus | B:whitebox "jalur 5: perkiraan ukuran … (node 12 benar)"; B:image "menolak gambar melebihi batas ukuran" |
| J6 | "   " (spasi saja) | 400 IMAGE_INVALID | IMAGE_INVALID | Lulus | B:whitebox "jalur 6: hanya spasi → panjang 0 → IMAGE_INVALID (node 14 benar)" |
| J7 | "abc" | 400 IMAGE_INVALID | IMAGE_INVALID | Lulus | B:whitebox "jalur 7: panjang bukan kelipatan 4 → IMAGE_INVALID (node 15 benar)" |
| J8 | "ab!d" | 400 IMAGE_INVALID | IMAGE_INVALID | Lulus | B:whitebox "jalur 8: karakter di luar alfabet base64 → IMAGE_INVALID (node 16 benar)"; B:image "menolak base64 rusak" |
| J9 | – (tidak ada masukan yang bisa) | 400 IMAGE_INVALID | Tidak layak dieksekusi: base64 sah & tidak kosong selalu ≥ 1 byte (dibuktikan pada AA==, AAA=, AAAA, +/==) | Tidak layak (infeasible) | B:whitebox "jalur 9 (tidak layak/infeasible): base64 sah dan tidak kosong tidak pernah menghasilkan 0 byte" |
| J10 | base64 12 byte "123456789012", maxBytes 10 | 413 IMAGE_TOO_LARGE (setelah decode) | IMAGE_TOO_LARGE | Lulus | B:whitebox "jalur 10: lolos perkiraan tetapi byte hasil decode > batas → IMAGE_TOO_LARGE (node 20 benar)"; BVA "BVA-09" |
| J11 | base64 "hello world!" | 415 IMAGE_UNSUPPORTED | IMAGE_UNSUPPORTED | Lulus | B:whitebox "jalur 11: base64 sah tetapi bukan gambar → IMAGE_UNSUPPORTED (node 22 benar)"; B:image "menolak format bukan gambar (mis. teks/SVG)" |
| J12 | PNG 1×1 base64 murni | mime image/png | image/png | Lulus | B:whitebox "jalur 12: base64 PNG murni → { buffer, mime: image/png } (node 7 salah, node 22 salah)"; B:image "menerima base64 PNG murni" |
| J13 | "data:image/png;base64" (tanpa koma) | 400 IMAGE_INVALID | IMAGE_INVALID | Lulus | B:whitebox "jalur 13: data URL tanpa koma → IMAGE_INVALID (node 8 benar)" |
| J14 | "data:image/png,<PNG>" | 400 IMAGE_INVALID | IMAGE_INVALID | Lulus | B:whitebox "jalur 14: data URL tanpa ";base64" → IMAGE_INVALID (node 9 benar)" |
| J15 | "data:image/png;base64,<PNG>" | prefiks dibuang, image/png | image/png, base64 tanpa prefiks | Lulus | B:whitebox "jalur 15: data URL sah → prefiks dibuang, PNG dikenali (node 7, 8, 9 ke cabang lanjut)"; B:image "menerima data URL dan membuang prefiksnya" |

### F3 — Pemesanan kuota harian (atomik, aman balapan)

- **Fungsi:** `increment (dipanggil reserve)` · **Lokasi:** `backend/src/services/quotaService.js:37` (baris 37–80) · **Kebutuhan:** RF-09, RF-26
- Fungsi yang dianalisis: `increment` (baris 37–60). `reserve` (baris 64–80) ditampilkan karena tes masuk lewat `reserve` dan `release` mengembalikan kuota bila AI gagal.

**1. Potongan kode** (nomor = nomor baris di berkas):

```js
37    async function increment(userId, date, max) {
38      const cond = max == null ? '' : ' AND jumlah_permintaan < ?';
39      const params = max == null ? [userId, date] : [userId, date, max];
40      const upd = await db.run(
41        `UPDATE kuota_harian SET jumlah_permintaan = jumlah_permintaan + 1 WHERE user_id = ? AND tanggal = ?${cond}`,
42        params,
43      );
44      if (upd.changes === 1) return true;
45  
46      const exists = await db.get('SELECT kuota_id FROM kuota_harian WHERE user_id = ? AND tanggal = ?', [userId, date]);
47      if (exists) return false; // baris ada tetapi sudah mencapai batas
48      try {
49        await db.run('INSERT INTO kuota_harian (user_id, tanggal, jumlah_permintaan) VALUES (?, ?, 1)', [userId, date]);
50        return true;
51      } catch (err) {
52        if (!err.isDuplicate) throw err;
53        // Permintaan lain membuat baris lebih dulu — coba naikkan sekali lagi.
54        const retry = await db.run(
55          `UPDATE kuota_harian SET jumlah_permintaan = jumlah_permintaan + 1 WHERE user_id = ? AND tanggal = ?${cond}`,
56          params,
57        );
58        return retry.changes === 1;
59      }
60    }
61  
62    // [RF-09] Mengirim gambar ke AI — kuota dipesan; release() mengembalikan bila AI gagal
63    /** UC-GBR-04 langkah 1: memeriksa & memesan kuota. Mengembalikan fungsi release(). */
64    async function reserve(userId, premium) {
65      const date = subscriptions.today();
66      const ok = await increment(userId, date, premium ? null : limit);
67      if (!ok) throw Errors.quotaExceeded(limit);
68      let released = false;
69      return {
70        date,
71        async release() {
72          if (released) return;
73          released = true;
74          await db.run(
75            'UPDATE kuota_harian SET jumlah_permintaan = jumlah_permintaan - 1 WHERE user_id = ? AND tanggal = ? AND jumlah_permintaan > 0',
76            [userId, date],
77          );
78        },
79      };
80    }
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 38–43 | cond & params sesuai batas; upd = UPDATE jumlah+1 WHERE jumlah < batas | proses |
| 2 | 44 | upd.changes === 1? | **keputusan** |
| 3 | 44 | return true | proses |
| 4 | 46–47 | exists = SELECT kuota_id; baris ada? | **keputusan** |
| 5 | 47 | return false (kuota penuh) | proses |
| 6 | 48–49 | try INSERT baris baru; galat? | **keputusan** |
| 7 | 50 | return true | proses |
| 8 | 52 | bukan galat duplikat? | **keputusan** |
| 9 | 52 | throw err | proses |
| 10 | 54–58 | retry = UPDATE jumlah+1; return retry.changes === 1 | proses |
| 11 | – | Selesai | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1["1. cond & params sesuai batas, upd = UPDATE jumlah+1 WHERE jumlah < batas"]
  N2{"2. upd.changes === 1?"}
  N3["3. return true"]
  N4{"4. exists = SELECT kuota_id, baris ada?"}
  N5["5. return false (kuota penuh)"]
  N6{"6. try INSERT baris baru, galat?"}
  N7["7. return true"]
  N8{"8. bukan galat duplikat?"}
  N9["9. throw err"]
  N10["10. retry = UPDATE jumlah+1, return retry.changes === 1"]
  N11(["Selesai"])
  S --> N1
  N1 --> N2
  N2 -->|ya| N3
  N2 -->|tidak| N4
  N3 --> N11
  N4 -->|ya| N5
  N4 -->|tidak| N6
  N5 --> N11
  N6 -->|tidak| N7
  N6 -->|ya| N8
  N7 --> N11
  N8 -->|ya| N9
  N8 -->|tidak| N10
  N9 --> N11
  N10 --> N11
```

**2b. Flow graph** (lingkaran = node bernomor, panah = edge)

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n9((9))
  n10((10))
  n11((11))
  n1 --> n2
  n2 -->|Y| n3
  n2 -->|T| n4
  n3 --> n11
  n4 -->|Y| n5
  n4 -->|T| n6
  n5 --> n11
  n6 -->|T| n7
  n6 -->|Y| n8
  n7 --> n11
  n8 -->|Y| n9
  n8 -->|T| n10
  n9 --> n11
  n10 --> n11
```

Keterangan edge: **Y** = kondisi benar, **T** = kondisi salah.

**3. Cyclomatic Complexity**

- Jumlah edge **E = 14**, jumlah node **N = 11**, node predikat (keputusan) **P = 4** (node 2, 4, 6, 8).
- Cara 1: V(G) = E − N + 2 = 14 − 11 + 2 = **5**
- Cara 2: V(G) = P + 1 = 4 + 1 = **5**
- Cara 3: jumlah region = 4 region tertutup + 1 region luar = **5** — R1 (ditutup cabang node 2), R2 (ditutup cabang node 4), R3 (ditutup cabang node 6), R4 (ditutup cabang node 8), R5 (region luar).
- **Ketiga cara memberi hasil sama: V(G) = 5.** Artinya minimal 5 jalur independen perlu diuji.

**4. Jalur independen (basis path)**

- **J1:** 1 → 2 → 3 → 11
- **J2:** 1 → 2 → 4 → 5 → 11
- **J3:** 1 → 2 → 4 → 6 → 7 → 11
- **J4:** 1 → 2 → 4 → 6 → 8 → 9 → 11
- **J5:** 1 → 2 → 4 → 6 → 8 → 10 → 11

Rank vektor-edge dari 5 jalur di atas = 5 = V(G), jadi jalur-jalur ini saling independen (diperiksa dengan eliminasi Gauss). Semua edge dilalui oleh jalur yang layak dieksekusi.

**5. Kasus uji per jalur**

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| J1 | baris hari ini ada, jumlah < 10 (UPDATE mengubah 1 baris) | kuota dipesan; hanya 1 query UPDATE | dipesan; query = [UPDATE] | Lulus | B:whitebox "jalur 1: baris hari ini ada & belum penuh → UPDATE berhasil, kuota dipesan (node 2 benar)"; B:describeQuotaHistory "deskripsi tersimpan ke riwayat dan kuota berkurang" |
| J2 | baris ada, jumlah = 10 | reserve melempar 429 QUOTA_EXCEEDED | 429 QUOTA_EXCEEDED; query = [UPDATE, SELECT] | Lulus | B:whitebox "jalur 2: baris ada tetapi sudah 10 → QUOTA_EXCEEDED (node 4 benar)"; B:describeQuotaHistory "UC-GBR-04 alt: kuota Gratis 10/hari, permintaan ke-11 ditolak tanpa memanggil AI" |
| J3 | belum ada baris hari ini | INSERT baris baru, kuota dipesan | query = [UPDATE, SELECT, INSERT] | Lulus | B:whitebox "jalur 3: permintaan pertama hari itu → INSERT baris baru (node 6 tanpa galat)" |
| J4 | INSERT gagal "disk penuh" | galat diteruskan apa adanya | galat /disk penuh/ diteruskan | Lulus | B:whitebox "jalur 4: INSERT gagal bukan karena duplikat → galat diteruskan (node 8 benar)" |
| J5 | INSERT gagal duplikat (permintaan lain lebih dulu); UPDATE ulang | UPDATE diulang sekali; berhasil bila changes = 1, QUOTA_EXCEEDED bila 0 | query = [UPDATE, SELECT, INSERT, UPDATE]; ulangan 0 → QUOTA_EXCEEDED | Lulus | B:whitebox "jalur 5: balapan — permintaan lain membuat baris lebih dulu (duplikat) → UPDATE diulang sekali (node 8 salah)"; B:describeQuotaHistory "permintaan serentak tidak bisa melewati batas kuota" |

### F4 — Verifikasi notifikasi Midtrans (webhook tiga lapis)

- **Fungsi:** `handleNotification` · **Lokasi:** `backend/src/services/paymentService.js:133` (baris 133–157) · **Kebutuhan:** RF-25

**1. Potongan kode** (nomor = nomor baris di berkas):

```js
133    async function handleNotification(body) {
134      // Mode simulasi tidak punya webhook: aktivasi simulasi lewat /pay/simulate (tanpa konfirmasi Midtrans).
135      if (!midtrans.enabled) throw Errors.forbidden();
136      // 1. Tanda tangan: notifikasi benar-benar dibuat oleh pemegang server key.
137      if (!midtrans.verifySignature(body)) throw Errors.invalidSignature();
138      // 2. Cocokkan dengan database: order harus ada dan nominalnya sama dengan harga yang tercatat saat pesanan dibuat.
139      const trx = await db.get('SELECT order_id, jumlah FROM transaksi WHERE order_id = ?', [String(body.order_id)]);
140      if (!trx) throw Errors.notFound('Transaksi');
141      if (!matches(trx, body)) {
142        console.warn(`[pembayaran] notifikasi ditolak: nominal ${body.gross_amount} ≠ ${trx.jumlah} untuk ${trx.order_id}`);
143        throw Errors.paymentMismatch();
144      }
145      if (!mapMidtransStatus(body)) return { diterima: true, diabaikan: true };
146      // 3. Konfirmasi ulang ke Status API Midtrans; status yang dipakai adalah jawaban Midtrans, bukan isi notifikasi.
147      const confirmed = await midtrans.getStatus(trx.order_id);
148      if (!confirmed) throw Errors.paymentUnconfirmed();
149      if (!matches(trx, confirmed)) {
150        console.warn(`[pembayaran] Status API tidak cocok dengan database untuk ${trx.order_id}`);
151        throw Errors.paymentMismatch();
152      }
153      const status = mapMidtransStatus(confirmed);
154      if (!status) return { diterima: true, diabaikan: true };
155      await applyStatus(trx.order_id, status, { metode: confirmed.payment_type ?? null });
156      return { diterima: true, status_pembayaran: status };
157    }
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 135 | Midtrans tidak aktif (mode simulasi)? | **keputusan** |
| 2 | 135 | throw 403 FORBIDDEN | proses |
| 3 | 137 | tanda tangan SHA-512 salah? | **keputusan** |
| 4 | 137 | throw 403 INVALID_SIGNATURE | proses |
| 5 | 139–140 | trx = SELECT transaksi; tidak ada? | **keputusan** |
| 6 | 140 | throw 404 NOT_FOUND | proses |
| 7 | 141 | order/nominal notifikasi ≠ database? | **keputusan** |
| 8 | 142–143 | catat; throw 400 PAYMENT_MISMATCH | proses |
| 9 | 145 | status notifikasi tidak dikenal? | **keputusan** |
| 10 | 145 | return diterima, diabaikan | proses |
| 11 | 147–148 | confirmed = Status API; kosong? | **keputusan** |
| 12 | 148 | throw 409 PAYMENT_UNCONFIRMED | proses |
| 13 | 149 | order/nominal Status API ≠ database? | **keputusan** |
| 14 | 150–151 | catat; throw 400 PAYMENT_MISMATCH | proses |
| 15 | 153–154 | status = map(confirmed); tidak dikenal? | **keputusan** |
| 16 | 154 | return diterima, diabaikan | proses |
| 17 | 155–156 | applyStatus(order, status); return status | proses |
| 18 | – | Selesai | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1{"1. Midtrans tidak aktif (mode simulasi)?"}
  N2["2. throw 403 FORBIDDEN"]
  N3{"3. tanda tangan SHA-512 salah?"}
  N4["4. throw 403 INVALID_SIGNATURE"]
  N5{"5. trx = SELECT transaksi, tidak ada?"}
  N6["6. throw 404 NOT_FOUND"]
  N7{"7. order/nominal notifikasi ≠ database?"}
  N8["8. catat, throw 400 PAYMENT_MISMATCH"]
  N9{"9. status notifikasi tidak dikenal?"}
  N10["10. return diterima, diabaikan"]
  N11{"11. confirmed = Status API, kosong?"}
  N12["12. throw 409 PAYMENT_UNCONFIRMED"]
  N13{"13. order/nominal Status API ≠ database?"}
  N14["14. catat, throw 400 PAYMENT_MISMATCH"]
  N15{"15. status = map(confirmed), tidak dikenal?"}
  N16["16. return diterima, diabaikan"]
  N17["17. applyStatus(order, status), return status"]
  N18(["Selesai"])
  S --> N1
  N1 -->|ya| N2
  N1 -->|tidak| N3
  N2 --> N18
  N3 -->|ya| N4
  N3 -->|tidak| N5
  N4 --> N18
  N5 -->|ya| N6
  N5 -->|tidak| N7
  N6 --> N18
  N7 -->|ya| N8
  N7 -->|tidak| N9
  N8 --> N18
  N9 -->|ya| N10
  N9 -->|tidak| N11
  N10 --> N18
  N11 -->|ya| N12
  N11 -->|tidak| N13
  N12 --> N18
  N13 -->|ya| N14
  N13 -->|tidak| N15
  N14 --> N18
  N15 -->|ya| N16
  N15 -->|tidak| N17
  N16 --> N18
  N17 --> N18
```

**2b. Flow graph** (lingkaran = node bernomor, panah = edge)

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n9((9))
  n10((10))
  n11((11))
  n12((12))
  n13((13))
  n14((14))
  n15((15))
  n16((16))
  n17((17))
  n18((18))
  n1 -->|Y| n2
  n1 -->|T| n3
  n2 --> n18
  n3 -->|Y| n4
  n3 -->|T| n5
  n4 --> n18
  n5 -->|Y| n6
  n5 -->|T| n7
  n6 --> n18
  n7 -->|Y| n8
  n7 -->|T| n9
  n8 --> n18
  n9 -->|Y| n10
  n9 -->|T| n11
  n10 --> n18
  n11 -->|Y| n12
  n11 -->|T| n13
  n12 --> n18
  n13 -->|Y| n14
  n13 -->|T| n15
  n14 --> n18
  n15 -->|Y| n16
  n15 -->|T| n17
  n16 --> n18
  n17 --> n18
```

Keterangan edge: **Y** = kondisi benar, **T** = kondisi salah.

**3. Cyclomatic Complexity**

- Jumlah edge **E = 25**, jumlah node **N = 18**, node predikat (keputusan) **P = 8** (node 1, 3, 5, 7, 9, 11, 13, 15).
- Cara 1: V(G) = E − N + 2 = 25 − 18 + 2 = **9**
- Cara 2: V(G) = P + 1 = 8 + 1 = **9**
- Cara 3: jumlah region = 8 region tertutup + 1 region luar = **9** — R1 (ditutup cabang node 1), R2 (ditutup cabang node 3), R3 (ditutup cabang node 5), R4 (ditutup cabang node 7), R5 (ditutup cabang node 9), R6 (ditutup cabang node 11), R7 (ditutup cabang node 13), R8 (ditutup cabang node 15), R9 (region luar).
- **Ketiga cara memberi hasil sama: V(G) = 9.** Artinya minimal 9 jalur independen perlu diuji.

**4. Jalur independen (basis path)**

- **J1:** 1 → 2 → 18
- **J2:** 1 → 3 → 4 → 18
- **J3:** 1 → 3 → 5 → 6 → 18
- **J4:** 1 → 3 → 5 → 7 → 8 → 18
- **J5:** 1 → 3 → 5 → 7 → 9 → 10 → 18
- **J6:** 1 → 3 → 5 → 7 → 9 → 11 → 12 → 18
- **J7:** 1 → 3 → 5 → 7 → 9 → 11 → 13 → 14 → 18
- **J8:** 1 → 3 → 5 → 7 → 9 → 11 → 13 → 15 → 16 → 18
- **J9:** 1 → 3 → 5 → 7 → 9 → 11 → 13 → 15 → 17 → 18

Rank vektor-edge dari 9 jalur di atas = 9 = V(G), jadi jalur-jalur ini saling independen (diperiksa dengan eliminasi Gauss). Semua edge dilalui oleh jalur yang layak dieksekusi.

**5. Kasus uji per jalur**

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| J1 | mode simulasi (tanpa server key) | 403 FORBIDDEN | 403 FORBIDDEN | Lulus | B:whitebox "jalur 1: mode simulasi (Midtrans tidak aktif) → 403 FORBIDDEN"; B:premiumAdmin "webhook Midtrans ditolak saat mode simulasi" |
| J2 | signature_key salah | 403 INVALID_SIGNATURE | 403 INVALID_SIGNATURE | Lulus | B:whitebox "jalur 2: tanda tangan salah → 403 INVALID_SIGNATURE"; B:premiumAdmin "notifikasi dengan tanda tangan salah → 403" |
| J3 | order_id tidak ada di database | 404 NOT_FOUND | 404 NOT_FOUND | Lulus | B:whitebox "jalur 3: order_id tidak ada di database → 404"; B:premiumAdmin "RF-25: order_id yang tidak ada di database → 404" |
| J4 | gross_amount 1000.00 (database 15000) | 400 PAYMENT_MISMATCH; Status API tidak dipanggil; status tidak berubah | 400 PAYMENT_MISMATCH, applyStatus tidak dipanggil | Lulus | B:whitebox "jalur 4: nominal notifikasi ≠ database → 400 PAYMENT_MISMATCH, Status API tidak dipanggil"; B:premiumAdmin "RF-25: nominal dimanipulasi ditolak…" |
| J5 | transaction_status "authorize" | diterima, diabaikan; status tidak berubah | {diterima: true, diabaikan: true} | Lulus | B:whitebox "jalur 5: status notifikasi tidak dikenal → diterima tetapi diabaikan" (tes baru) |
| J6 | Status API tidak mengenal order | 409 PAYMENT_UNCONFIRMED | 409 PAYMENT_UNCONFIRMED | Lulus | B:whitebox "jalur 6: Status API tidak mengenal transaksi → 409 PAYMENT_UNCONFIRMED"; B:premiumAdmin "RF-25: transaksi tidak dikenal Status API Midtrans → 409, tidak diaktifkan" |
| J7 | Status API gross_amount 5000.00 | 400 PAYMENT_MISMATCH | 400 PAYMENT_MISMATCH, applyStatus tidak dipanggil | Lulus | B:whitebox "jalur 7: nominal Status API ≠ database → 400 PAYMENT_MISMATCH"; B:premiumAdmin "RF-25: nominal notifikasi cocok tetapi Status API Midtrans berbeda → ditolak" |
| J8 | Status API transaction_status "refund" | diterima, diabaikan | {diterima: true, diabaikan: true} | Lulus | B:whitebox "jalur 8: status dari Status API tidak dikenal → diterima tetapi diabaikan" (tes baru) |
| J9 | notifikasi & Status API settlement Rp15.000 | status berhasil, Premium diaktifkan | {status_pembayaran: berhasil}, aktivasi dipanggil | Lulus | B:whitebox "jalur 9: semua lapis cocok → status dari Status API diterapkan (settlement → berhasil + aktivasi)"; B:premiumAdmin "notifikasi settlement valid → Premium (dan notifikasi ganda aman)" |

### F5 — Hapus pengguna & perlindungan Admin terakhir

- **Fungsi:** `deleteUser + assertNotLastAdmin` · **Lokasi:** `backend/src/services/adminService.js:109` (baris 109–145) · **Kebutuhan:** RF-30, RF-29
- `assertNotLastAdmin` (baris 109–117) dipanggil di baris 136; keputusan di dalamnya digambar langsung di flow graph `deleteUser` (node 8–10).

**1. Potongan kode** (nomor = nomor baris di berkas):

```js
109    async function assertNotLastAdmin(tx, userId) {
110      const lock = tx.driver === 'mysql' ? ' FOR UPDATE' : '';
111      const admins = await tx.all(
112        `SELECT user_id FROM users WHERE peran = 'admin' AND status_akun = 'aktif' ORDER BY user_id${lock}`,
113        [],
114      );
115      const ids = admins.map((a) => Number(a.user_id));
116      if (ids.includes(userId) && ids.length <= 1) throw Errors.lastAdmin();
117    }
118  
119    // [RF-30] Admin: hapus pengguna — ketik email; riwayat dihapus + transaksi dianonimkan dalam satu transaksi DB
120    // UC-ADM-04 / RF-30
121    async function deleteUser(adminId, userId, body) {
122      const id = v.id(userId, 'Pengguna');
123      if (id === adminId) throw Errors.validation('user_id', 'Anda tidak dapat menghapus akun sendiri.');
124      return db.transaction(async (tx) => {
125        const target = await tx.get('SELECT user_id, email FROM users WHERE user_id = ?', [id]);
126        if (!target) throw Errors.notFound('Pengguna');
127  
128        // Konfirmasi: Admin wajib mengetik email pengguna yang akan dihapus (huruf besar/kecil diabaikan).
129        const typed = typeof body?.konfirmasi_email === 'string' ? body.konfirmasi_email.trim().toLowerCase() : '';
130        if (!typed || typed !== String(target.email).toLowerCase()) {
131          throw Errors.validation(
132            'konfirmasi_email',
133            'Email konfirmasi tidak cocok. Ketik email pengguna yang akan dihapus untuk mengonfirmasi.',
134          );
135        }
136        await assertNotLastAdmin(tx, id);
137  
138        // Semua langkah di bawah berhasil bersama atau batal bersama (ROLLBACK).
139        const riwayat = await tx.run('DELETE FROM riwayat_deskripsi WHERE user_id = ?', [id]); // laporannya ikut terhapus
140        const transaksi = await tx.run('UPDATE transaksi SET user_id = NULL WHERE user_id = ?', [id]); // ADR-13
141        await tx.run('UPDATE laporan_deskripsi SET admin_id = NULL WHERE admin_id = ?', [id]); // laporan yang ia tinjau tetap ada
142        await tx.run('DELETE FROM users WHERE user_id = ?', [id]); // pengaturan, kuota, langganan: ON DELETE CASCADE
143        return { dihapus: true, riwayat_dihapus: riwayat.changes, transaksi_dianonimkan: transaksi.changes };
144      });
145    }
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 122–123 | id = v.id(userId); id === adminId? | **keputusan** |
| 2 | 123 | throw 400 (hapus diri sendiri) | proses |
| 3 | 124–126 | BEGIN; target = SELECT users; tidak ada? | **keputusan** |
| 4 | 126 | throw 404 NOT_FOUND | proses |
| 5 | 129–130 | typed = konfirmasi_email.trim().toLowerCase(); kosong? | **keputusan** |
| 6 | 131–134 | throw 400 konfirmasi_email | proses |
| 7 | 130 | typed ≠ email target? | **keputusan** |
| 8 | 136, 110–116 | admins = Admin aktif (FOR UPDATE); target termasuk? | **keputusan** |
| 9 | 116 | jumlah Admin aktif ≤ 1? | **keputusan** |
| 10 | 116 | throw 409 LAST_ADMIN | proses |
| 11 | 139–143 | hapus riwayat; anonimkan transaksi; hapus user; return | proses |
| 12 | – | Selesai (COMMIT / ROLLBACK) | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1{"1. id = v.id(userId), id === adminId?"}
  N2["2. throw 400 (hapus diri sendiri)"]
  N3{"3. BEGIN, target = SELECT users, tidak ada?"}
  N4["4. throw 404 NOT_FOUND"]
  N5{"5. typed = konfirmasi_email.trim().toLowerCase(), kosong?"}
  N6["6. throw 400 konfirmasi_email"]
  N7{"7. typed ≠ email target?"}
  N8{"8. admins = Admin aktif (FOR UPDATE), target termasuk?"}
  N9{"9. jumlah Admin aktif ≤ 1?"}
  N10["10. throw 409 LAST_ADMIN"]
  N11["11. hapus riwayat, anonimkan transaksi, hapus user, return"]
  N12(["Selesai (COMMIT / ROLLBACK)"])
  S --> N1
  N1 -->|ya| N2
  N1 -->|tidak| N3
  N2 --> N12
  N3 -->|ya| N4
  N3 -->|tidak| N5
  N4 --> N12
  N5 -->|ya| N6
  N5 -->|tidak| N7
  N6 --> N12
  N7 -->|ya| N6
  N7 -->|tidak| N8
  N8 -->|ya| N9
  N8 -->|tidak| N11
  N9 -->|ya| N10
  N9 -->|tidak| N11
  N10 --> N12
  N11 --> N12
```

**2b. Flow graph** (lingkaran = node bernomor, panah = edge)

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n9((9))
  n10((10))
  n11((11))
  n12((12))
  n1 -->|Y| n2
  n1 -->|T| n3
  n2 --> n12
  n3 -->|Y| n4
  n3 -->|T| n5
  n4 --> n12
  n5 -->|Y| n6
  n5 -->|T| n7
  n6 --> n12
  n7 -->|Y| n6
  n7 -->|T| n8
  n8 -->|Y| n9
  n8 -->|T| n11
  n9 -->|Y| n10
  n9 -->|T| n11
  n10 --> n12
  n11 --> n12
```

Keterangan edge: **Y** = kondisi benar, **T** = kondisi salah.

**3. Cyclomatic Complexity**

- Jumlah edge **E = 17**, jumlah node **N = 12**, node predikat (keputusan) **P = 6** (node 1, 3, 5, 7, 8, 9).
- Cara 1: V(G) = E − N + 2 = 17 − 12 + 2 = **7**
- Cara 2: V(G) = P + 1 = 6 + 1 = **7**
- Cara 3: jumlah region = 6 region tertutup + 1 region luar = **7** — R1 (ditutup cabang node 1), R2 (ditutup cabang node 3), R3 (ditutup cabang node 5), R4 (ditutup cabang node 7), R5 (ditutup cabang node 8), R6 (ditutup cabang node 9), R7 (region luar).
- **Ketiga cara memberi hasil sama: V(G) = 7.** Artinya minimal 7 jalur independen perlu diuji.

**4. Jalur independen (basis path)**

- **J1:** 1 → 2 → 12
- **J2:** 1 → 3 → 4 → 12
- **J3:** 1 → 3 → 5 → 6 → 12
- **J4:** 1 → 3 → 5 → 7 → 6 → 12
- **J5:** 1 → 3 → 5 → 7 → 8 → 11 → 12
- **J6:** 1 → 3 → 5 → 7 → 8 → 9 → 11 → 12
- **J7:** 1 → 3 → 5 → 7 → 8 → 9 → 10 → 12

Rank vektor-edge dari 7 jalur di atas = 7 = V(G), jadi jalur-jalur ini saling independen (diperiksa dengan eliminasi Gauss). Semua edge dilalui oleh jalur yang layak dieksekusi.

**5. Kasus uji per jalur**

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| J1 | pelaku = target = Admin uji | 400 VALIDATION_ERROR | 400 VALIDATION_ERROR | Lulus | B:whitebox "jalur 1: menghapus diri sendiri → 400 (node 1 benar)"; B:premiumAdmin "Admin tidak bisa menonaktifkan / menghapus diri sendiri" |
| J2 | user_id 987654 (tidak ada) | 404 NOT_FOUND | 404 NOT_FOUND | Lulus | B:whitebox "jalur 2: pengguna tidak ada → 404 (node 3 benar)" |
| J3 | konfirmasi_email "   " | 400, pengguna tetap ada | 400, pengguna tetap ada | Lulus | B:whitebox "jalur 3: konfirmasi email kosong → 400, data tetap (node 5 benar)"; B:premiumAdmin "RF-30: hapus wajib konfirmasi dengan mengetik email pengguna…" |
| J4 | konfirmasi_email orang.lain@uji.id | 400, pengguna tetap ada | 400, pengguna tetap ada | Lulus | B:whitebox "jalur 4: konfirmasi email salah → 400, data tetap (node 7 benar)" |
| J5 | pengguna biasa, email diketik HURUF BESAR | terhapus (huruf besar/kecil diabaikan) | dihapus: true; baris users hilang | Lulus | B:whitebox "jalur 5: target pengguna biasa (bukan Admin aktif) → terhapus (node 8 salah)"; B:premiumAdmin "UC-ADM-04: hapus pengguna → riwayat terhapus, transaksi tetap tanpa identitas (ADR-13)" |
| J6 | Admin kedua, masih ada Admin lain | terhapus | dihapus: true | Lulus | B:whitebox "jalur 6: target Admin, masih ada Admin aktif lain → terhapus (node 8 benar, node 9 salah)"; B:premiumAdmin "RF-30: Admin lain boleh dihapus selama masih ada Admin aktif" |
| J7 | target = satu-satunya Admin aktif | 409 LAST_ADMIN, tidak terhapus | 409 LAST_ADMIN, Admin tetap ada | Lulus | B:whitebox "jalur 7: target Admin aktif terakhir → 409 LAST_ADMIN, tidak terhapus (node 9 benar)"; B:premiumAdmin "saling menghapus → satu berhasil, satu LAST_ADMIN…" |

### F6 — Alur deskripsi AI: Gemini → cadangan berikutnya, 429 → istirahat (revisi 1 Desember 2026)

- **Fungsi:** `CaptionRouter.describe` · **Lokasi:** `ai-service/app/service.py:309` (baris 309–347) · **Kebutuhan:** PF-04, PF-13, RF-10
- **Revisi 1 Desember 2026:** ditambah logika tahan kuota habis. Node 7–8 melewati provider yang sedang istirahat tanpa
  memanggilnya, node 13–14 mengistirahatkan provider yang menjawab 429 dengan `retry_after`, dan node 18–19 memilih
  `MODEL_BUSY` bila ada provider yang kuotanya habis (agar backend mengembalikan kuota pengguna). V(G) naik dari 9 ke
  **12**. Analisis lama (V(G) = 9, 29 November 2026) digantikan; tesnya tetap dijalankan sebagai regresi
  (`TestCaptionRouterBasisPath`).
- Karena ada loop, dua kombinasi jalur dasar tidak bisa dicapai (J11, J12), sama seperti analisis sebelumnya.

**1. Potongan kode** (nomor = nomor baris di berkas):

```python
309     def describe(self, image: Image.Image, lang: str = "id", context: dict | None = None) -> CaptionResult:
310         errors: list[ProviderError] = []
311         result = None
312         for link in self.links:
313             svc = link.service if isinstance(link, FallbackSlot) else link
314             if svc is None:
315                 if errors:
316                     log.warning("Provider %s gagal (%s); cadangan %s belum siap (%s).", self._name(self.links[0]),
317                                 errors[0].code, link.name, link.state)
318                 link.retry_if_failed()
319                 continue
320             # [PF-13] Cadangan AI cloud gratis — provider yang sedang istirahat tidak dipanggil (hemat kuota & waktu)
321             rest = self.resting_seconds(svc.provider)
322             if rest:
323                 log.info("Provider %s istirahat %d dtk lagi; langsung ke berikutnya.", svc.provider, rest)
324                 errors.append(ProviderError("MODEL_BUSY", f"Kuota {svc.provider} sedang habis.", retry_after=rest))
325                 continue
326             try:
327                 result = svc.describe(image, lang, context)
328                 break
329             except ProviderError as err:
330                 if err.code not in FALLBACK_CODES:
331                     raise
332                 if err.code == "MODEL_BUSY" and err.retry_after:
333                     self.rest(svc.provider, err.retry_after)
334                 log.warning("Provider %s gagal (%s); mencoba cadangan berikutnya.", svc.provider, err.code)
335                 errors.append(err)
336         if result is None:
337             if errors:
338                 # [PF-13] Cadangan AI cloud gratis — ada yang kuotanya habis → MODEL_BUSY (429) agar backend mengembalikan
339                 # kuota pengguna & extension memakai hasil pengenalan di perangkat; selain itu galat provider pertama.
340                 busy = next((e for e in errors if e.code == "MODEL_BUSY"), None)
341                 raise busy or errors[0]  # main.py memetakannya ke 429/502/503/504 (bukan 500)
342             raise ProviderError("MODEL_UNAVAILABLE", "Belum ada layanan AI yang siap. Coba lagi sebentar lagi.")
343         if errors:
344             result.fallback = True
345             result.fallback_reason = errors[0].code
346         log.info("Deskripsi: provider=%s cadangan=%s jenis=%s %d ms", result.provider, result.fallback, result.jenis, result.latency_ms)
347         return result
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 310–311 | errors = [], result = None | proses |
| 2 | 312 | masih ada link di rantai? | **keputusan** |
| 3 | 313–314 | svc = link.service / link, svc None? | **keputusan** |
| 4 | 315 | errors tidak kosong? | **keputusan** |
| 5 | 316–317 | log: cadangan belum siap | proses |
| 6 | 318–319 | link.retry_if_failed(), continue | proses |
| 7 | 321–322 | rest = resting_seconds(provider), sedang istirahat? | **keputusan** |
| 8 | 323–325 | log, errors.append(MODEL_BUSY), continue | proses |
| 9 | 326–327 | try svc.describe(), ProviderError? | **keputusan** |
| 10 | 328 | break | proses |
| 11 | 330 | kode bukan FALLBACK_CODES? | **keputusan** |
| 12 | 331 | raise (galat apa adanya) | proses |
| 13 | 332 | MODEL_BUSY dan retry_after terisi? | **keputusan** |
| 14 | 333 | self.rest(provider, retry_after) | proses |
| 15 | 334–335 | log, errors.append(err) | proses |
| 16 | 336 | result is None? | **keputusan** |
| 17 | 337 | errors tidak kosong? | **keputusan** |
| 18 | 340–341 | busy = galat MODEL_BUSY pertama, ada? | **keputusan** |
| 19 | 341 | raise busy | proses |
| 20 | 341 | raise errors[0] | proses |
| 21 | 342 | raise MODEL_UNAVAILABLE | proses |
| 22 | 343 | errors tidak kosong? | **keputusan** |
| 23 | 344–345 | result.fallback = True, fallback_reason | proses |
| 24 | 346–347 | log, return result | proses |
| 25 | – | Selesai | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1["1. errors = [], result = None"]
  N2{"2. masih ada link di rantai?"}
  N3{"3. svc = link.service / link, svc None?"}
  N4{"4. errors tidak kosong?"}
  N5["5. log: cadangan belum siap"]
  N6["6. link.retry_if_failed(), continue"]
  N7{"7. rest = resting_seconds(provider), sedang istirahat?"}
  N8["8. log, errors.append(MODEL_BUSY), continue"]
  N9{"9. try svc.describe(), ProviderError?"}
  N10["10. break"]
  N11{"11. kode bukan FALLBACK_CODES?"}
  N12["12. raise (galat apa adanya)"]
  N13{"13. MODEL_BUSY dan retry_after terisi?"}
  N14["14. self.rest(provider, retry_after)"]
  N15["15. log, errors.append(err)"]
  N16{"16. result is None?"}
  N17{"17. errors tidak kosong?"}
  N18{"18. busy = galat MODEL_BUSY pertama, ada?"}
  N19["19. raise busy"]
  N20["20. raise errors[0]"]
  N21["21. raise MODEL_UNAVAILABLE"]
  N22{"22. errors tidak kosong?"}
  N23["23. result.fallback = True, fallback_reason"]
  N24["24. log, return result"]
  N25(["Selesai"])
  S --> N1
  N1 --> N2
  N2 -->|ya| N3
  N2 -->|tidak| N16
  N3 -->|ya| N4
  N3 -->|tidak| N7
  N4 -->|ya| N5
  N4 -->|tidak| N6
  N5 --> N6
  N6 -->|lanjut| N2
  N7 -->|ya| N8
  N7 -->|tidak| N9
  N8 -->|lanjut| N2
  N9 -->|tidak| N10
  N9 -->|ya| N11
  N10 --> N16
  N11 -->|ya| N12
  N11 -->|tidak| N13
  N12 --> N25
  N13 -->|ya| N14
  N13 -->|tidak| N15
  N14 --> N15
  N15 -->|lanjut| N2
  N16 -->|ya| N17
  N16 -->|tidak| N22
  N17 -->|ya| N18
  N17 -->|tidak| N21
  N18 -->|ya| N19
  N18 -->|tidak| N20
  N19 --> N25
  N20 --> N25
  N21 --> N25
  N22 -->|ya| N23
  N22 -->|tidak| N24
  N23 --> N24
  N24 --> N25
```

**2b. Flow graph** (lingkaran = node bernomor, panah = edge)

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n9((9))
  n10((10))
  n11((11))
  n12((12))
  n13((13))
  n14((14))
  n15((15))
  n16((16))
  n17((17))
  n18((18))
  n19((19))
  n20((20))
  n21((21))
  n22((22))
  n23((23))
  n24((24))
  n25((25))
  n1 --> n2
  n2 -->|Y| n3
  n2 -->|T| n16
  n3 -->|Y| n4
  n3 -->|T| n7
  n4 -->|Y| n5
  n4 -->|T| n6
  n5 --> n6
  n6 --> n2
  n7 -->|Y| n8
  n7 -->|T| n9
  n8 --> n2
  n9 -->|T| n10
  n9 -->|Y| n11
  n10 --> n16
  n11 -->|Y| n12
  n11 -->|T| n13
  n12 --> n25
  n13 -->|Y| n14
  n13 -->|T| n15
  n14 --> n15
  n15 --> n2
  n16 -->|Y| n17
  n16 -->|T| n22
  n17 -->|Y| n18
  n17 -->|T| n21
  n18 -->|Y| n19
  n18 -->|T| n20
  n19 --> n25
  n20 --> n25
  n21 --> n25
  n22 -->|Y| n23
  n22 -->|T| n24
  n23 --> n24
  n24 --> n25
```

Keterangan edge: **Y** = kondisi benar, **T** = kondisi salah.

**3. Cyclomatic Complexity**

- Jumlah edge **E = 35**, jumlah node **N = 25**, node predikat (keputusan) **P = 11** (node 2, 3, 4, 7, 9, 11, 13, 16, 17, 18, 22).
- Cara 1: V(G) = E − N + 2 = 35 − 25 + 2 = **12**
- Cara 2: V(G) = P + 1 = 11 + 1 = **12**
- Cara 3: jumlah region = 11 region tertutup (satu per node keputusan) + 1 region luar = **12**.
- **Ketiga cara memberi hasil sama: V(G) = 12.** Artinya minimal 12 jalur independen.

**4. Jalur independen (basis path)**

- **J1:** 1 → 2 → 16 → 17 → 21 → 25
- **J2:** 1 → 2 → 3 → 7 → 9 → 10 → 16 → 22 → 24 → 25
- **J3:** 1 → 2 → 3 → 7 → 9 → 11 → 13 → 15 → 2 → 3 → 7 → 9 → 10 → 16 → 22 → 23 → 24 → 25
- **J4:** 1 → 2 → 3 → 7 → 9 → 11 → 12 → 25
- **J5:** 1 → 2 → 3 → 7 → 9 → 11 → 13 → 15 → 2 → 16 → 17 → 18 → 20 → 25
- **J6:** 1 → 2 → 3 → 4 → 6 → 2 → 16 → 17 → 21 → 25
- **J7:** 1 → 2 → 3 → 7 → 9 → 11 → 13 → 15 → 2 → 3 → 4 → 5 → 6 → 2 → 16 → 17 → 18 → 20 → 25
- **J8:** 1 → 2 → 3 → 7 → 9 → 11 → 13 → 14 → 15 → 2 → 3 → 7 → 9 → 10 → 16 → 22 → 23 → 24 → 25
- **J9:** 1 → 2 → 3 → 7 → 8 → 2 → 3 → 7 → 9 → 10 → 16 → 22 → 23 → 24 → 25
- **J10:** 1 → 2 → 3 → 7 → 8 → 2 → 16 → 17 → 18 → 19 → 25
- **J11:** 1 → 2 → 16 → 22 → 23 → 24 → 25 — *tidak layak dieksekusi (infeasible)*
- **J12:** 1 → 2 → 16 → 17 → 18 → 20 → 25 — *tidak layak dieksekusi (infeasible)*

Rank vektor-edge dari 12 jalur = 12 = V(G) (eliminasi Gauss, skrip pemeriksa di luar repo); 10 jalur yang layak
dieksekusi saja sudah ber-rank 10 dan melalui **semua 35 edge**.

**5. Kasus uji per jalur** (`ai-service/tests/test_whitebox.py`, kelas `TestCaptionRouterBasisPathRevisi`; perilaku
yang sama juga diuji black box di `tests/test_kuota.py`, BB-KUO-01..07)

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| J1 | rantai kosong | MODEL_UNAVAILABLE | ProviderError MODEL_UNAVAILABLE | Lulus | P:test_whitebox "test_r_jalur_1_rantai_kosong" |
| J2 | [gemini berhasil, openrouter] | hasil gemini, fallback False; openrouter 0 panggilan | provider gemini, fallback False, openrouter 0× | Lulus | P:test_whitebox "test_r_jalur_2_pertama_berhasil" |
| J3 | [gemini MODEL_TIMEOUT (504), openrouter berhasil] | hasil openrouter, fallback MODEL_TIMEOUT; gemini **tidak** diistirahatkan | openrouter, MODEL_TIMEOUT, resting_seconds('gemini') = 0 | Lulus | P:test_whitebox "test_r_jalur_3_timeout_tanpa_istirahat_lalu_berikutnya" |
| J4 | [gemini MODEL_SAFETY, openrouter] | MODEL_SAFETY dilempar, openrouter tidak dipanggil | MODEL_SAFETY, openrouter 0× | Lulus | P:test_whitebox "test_r_jalur_4_safety_langsung_dilempar" |
| J5 | [gemini MODEL_TIMEOUT] | galat pertama (MODEL_TIMEOUT) dilempar | MODEL_TIMEOUT | Lulus | P:test_whitebox "test_r_jalur_5_satu_provider_timeout_galat_pertama" |
| J6 | [slot BLIP belum siap] | retry dipanggil, MODEL_UNAVAILABLE | retry 1×, MODEL_UNAVAILABLE | Lulus | P:test_whitebox "test_r_jalur_6_hanya_slot_belum_siap" |
| J7 | [gemini MODEL_TIMEOUT, slot BLIP belum siap] | log "belum siap", MODEL_TIMEOUT dilempar (tidak ada MODEL_BUSY) | log "belum siap", MODEL_TIMEOUT | Lulus | P:test_whitebox "test_r_jalur_7_timeout_lalu_slot_belum_siap" |
| J8 | [gemini MODEL_BUSY retry_after=30, openrouter berhasil] | hasil openrouter, alasan MODEL_BUSY; gemini istirahat 30 dtk | openrouter, MODEL_BUSY, resting_seconds('gemini') = 30 | Lulus | P:test_whitebox "test_r_jalur_8_429_diistirahatkan_lalu_berikutnya" |
| J9 | gemini sedang istirahat 20 dtk, [gemini, openrouter berhasil] | gemini **tidak** dipanggil; hasil openrouter, fallback MODEL_BUSY | gemini 0×, openrouter, MODEL_BUSY | Lulus | P:test_whitebox "test_r_jalur_9_sedang_istirahat_dilewati_tanpa_dipanggil" |
| J10 | gemini sedang istirahat 20 dtk, [gemini] | MODEL_BUSY tanpa memanggil gemini; setelah 21 dtk gemini dipanggil lagi | MODEL_BUSY, gemini 0×; jam +21 → provider gemini | Lulus | P:test_whitebox "test_r_jalur_10_satu_satunya_provider_istirahat_model_busy" |
| J11 | – (tidak ada masukan yang bisa) | – | Tidak layak dieksekusi: tanpa iterasi loop, result pasti None sehingga node 16 tidak bisa bernilai "tidak" | Tidak layak (infeasible) | – (semua edge-nya sudah dilalui jalur lain) |
| J12 | – (tidak ada masukan yang bisa) | – | Tidak layak dieksekusi: tanpa iterasi loop, errors pasti kosong sehingga node 17 tidak bisa bernilai "ya" | Tidak layak (infeasible) | – (semua edge-nya sudah dilalui jalur lain) |

### F7 — Pengurutan baris teks atas→bawah, kiri→kanan

- **Fungsi:** `urutkanBaris` · **Lokasi:** `extension/shared/ocr.js:31` (baris 31–42) · **Kebutuhan:** PF-06
- Prinsip yang sama dengan urutan gambar di panel (RF-07, `extension/content/content.js` `ROW_PX`/`cssReordered`); fungsi di content script itu berada di dalam closure dan tidak bisa diimpor tes unit tanpa mengubah kode, jadi diuji lewat E2E "layout grid dengan order CSS → urutan visual (atas→bawah, kiri→kanan)".

**1. Potongan kode** (nomor = nomor baris di berkas):

```js
31  export function urutkanBaris(baris) {
32    const sisa = [...(baris ?? [])].filter((b) => b?.bbox).sort((a, b) => tengahY(a.bbox) - tengahY(b.bbox));
33    const deret = [];
34    for (const b of sisa) {
35      const akhir = deret.at(-1);
36      // Sebaris bila pusat vertikalnya berjarak < setengah tinggi baris.
37      if (akhir && Math.abs(tengahY(akhir[0].bbox) - tengahY(b.bbox)) < Math.min(tinggi(akhir[0].bbox), tinggi(b.bbox)) / 2) {
38        akhir.push(b);
39      } else deret.push([b]);
40    }
41    return deret.flatMap((d) => d.sort((a, b) => a.bbox.x0 - b.bbox.x0));
42  }
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 32–33 | sisa = baris ber-bbox diurut pusat-Y; deret = [] | proses |
| 2 | 34 | masih ada baris b? | **keputusan** |
| 3 | 35–37 | akhir = deret terakhir; ada? | **keputusan** |
| 4 | 37 | selisih pusat-Y < setengah tinggi? | **keputusan** |
| 5 | 38 | akhir.push(b) — sebaris | proses |
| 6 | 39 | deret.push([b]) — baris baru | proses |
| 7 | 41 | return tiap deret diurut x0 (kiri→kanan) | proses |
| 8 | – | Selesai | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1["1. sisa = baris ber-bbox diurut pusat-Y, deret = []"]
  N2{"2. masih ada baris b?"}
  N3{"3. akhir = deret terakhir, ada?"}
  N4{"4. selisih pusat-Y < setengah tinggi?"}
  N5["5. akhir.push(b) — sebaris"]
  N6["6. deret.push([b]) — baris baru"]
  N7["7. return tiap deret diurut x0 (kiri→kanan)"]
  N8(["Selesai"])
  S --> N1
  N1 --> N2
  N2 -->|ya| N3
  N2 -->|tidak| N7
  N3 -->|ya| N4
  N3 -->|tidak| N6
  N4 -->|ya| N5
  N4 -->|tidak| N6
  N5 -->|lanjut| N2
  N6 -->|lanjut| N2
  N7 --> N8
```

**2b. Flow graph** (lingkaran = node bernomor, panah = edge)

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n1 --> n2
  n2 -->|Y| n3
  n2 -->|T| n7
  n3 -->|Y| n4
  n3 -->|T| n6
  n4 -->|Y| n5
  n4 -->|T| n6
  n5 --> n2
  n6 --> n2
  n7 --> n8
```

Keterangan edge: **Y** = kondisi benar, **T** = kondisi salah.

**3. Cyclomatic Complexity**

- Jumlah edge **E = 10**, jumlah node **N = 8**, node predikat (keputusan) **P = 3** (node 2, 3, 4).
- Cara 1: V(G) = E − N + 2 = 10 − 8 + 2 = **4**
- Cara 2: V(G) = P + 1 = 3 + 1 = **4**
- Cara 3: jumlah region = 3 region tertutup + 1 region luar = **4** — R1 (ditutup cabang node 2), R2 (ditutup cabang node 3), R3 (ditutup cabang node 4), R4 (region luar).
- **Ketiga cara memberi hasil sama: V(G) = 4.** Artinya minimal 4 jalur independen perlu diuji.

**4. Jalur independen (basis path)**

- **J1:** 1 → 2 → 7 → 8
- **J2:** 1 → 2 → 3 → 6 → 2 → 7 → 8
- **J3:** 1 → 2 → 3 → 6 → 2 → 3 → 4 → 6 → 2 → 7 → 8
- **J4:** 1 → 2 → 3 → 6 → 2 → 3 → 4 → 5 → 2 → 7 → 8

Rank vektor-edge dari 4 jalur di atas = 4 = V(G), jadi jalur-jalur ini saling independen (diperiksa dengan eliminasi Gauss). Semua edge dilalui oleh jalur yang layak dieksekusi.

**5. Kasus uji per jalur**

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| J1 | [], undefined, [null, tanpa bbox] | [] | [] untuk ketiganya | Lulus | U:whitebox-urutan "jalur 1: daftar kosong / tanpa bbox → loop tidak dijalankan, hasil kosong" |
| J2 | 1 baris "Halo" | ["Halo"] | ["Halo"] | Lulus | U:whitebox-urutan "jalur 2: satu baris → deret masih kosong (akhir tidak ada), baris jadi deret baru" |
| J3 | "Bawah" (y 100–120) lalu "Atas" (y 10–30) | ["Atas", "Bawah"] | ["Atas", "Bawah"] | Lulus | U:whitebox-urutan "jalur 3: dua baris berjauhan → deret baru; yang di atas dibaca dulu walau datang belakangan"; U:ocr "PF-06: baris diurutkan atas→bawah, lalu kiri→kanan untuk baris yang sejajar" |
| J4 | "Kanan" (x 200, pusat 22) lalu "Kiri" (x 0, pusat 20) | ["Kiri", "Kanan"] | ["Kiri", "Kanan"] | Lulus | U:whitebox-urutan "jalur 4: dua baris sejajar (selisih pusat < setengah tinggi) → satu deret, dibaca kiri→kanan" |

### F8 — Deteksi "server online sedang tidur" (ditambahkan 30 November 2026, dianalisis ulang untuk Render)

- **Fungsi:** `tandaServerTidur` · **Lokasi:** `extension/shared/config.js:166` (baris 166–180) · **Kebutuhan:** RNF-12 (deploy Render / Hugging Face)
- Dipanggil `apiFetch` (juga `cekHealth`). Bila bernilai benar, "Server sedang dinyalakan, tunggu sebentar" dibacakan, `/health` ditunggu dengan jeda bertahap, lalu permintaan diulang (maks. ±90 dtk). Versi sebelumnya (V(G) = 7) tidak mengenali halaman HTML "loading" Render, sehingga jawaban itu berakhir sebagai B-03 "bukan server NaraVisi". Versi ini menambah dua keputusan: server lokal tidak pernah dianggap tidur (dulu dicek di luar fungsi), dan khusus `*.onrender.com`/`*.hf.space` jawaban bukan JSON dianggap tidur. Fungsi tidak diekspor, jadi diuji lewat `apiFetch` dengan `Response` tiruan; jumlah pesan yang dibacakan menunjukkan nilai kembaliannya.

**1. Potongan kode** (nomor = nomor baris di berkas):

```js
166  function tandaServerTidur(res, data, apiBase) {
167    if (!bisaTidur(apiBase)) return false;
168    if (!res) return true;
169    const host = apiHost(apiBase);
170    if ([502, 503, 504].includes(res.status) && !data?.error?.code) return true;
171    if (isServerTidurHost(host) && bukanJson(data)) return true;
172    if (res.redirected && res.url) {
173      try {
174        return new URL(res.url).host !== host;
175      } catch {
176        return false;
177      }
178    }
179    return false;
180  }
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 167 | server lokal (`!bisaTidur`)? | **keputusan** |
| 2 | 168 | tidak ada jawaban (`!res`)? | **keputusan** |
| 3 | 170 | status 502/503/504? | **keputusan** |
| 4 | 170 | tanpa kode galat NaraVisi? | **keputusan** |
| 5 | 171 | host Render / Hugging Face? | **keputusan** |
| 6 | 171 | jawaban bukan JSON? | **keputusan** |
| 7 | 172 | dialihkan (`redirected`)? | **keputusan** |
| 8 | 172 | `res.url` terisi? | **keputusan** |
| 9 | 173–174 | `new URL(res.url)` berhasil? | **keputusan** (try/catch) |
| 10 | 168/170/171 | return true (tidur) | proses |
| 11 | 174 | return host tujuan ≠ host API | proses |
| 12 | 167/176/179 | return false (bukan tidur) | proses |
| 13 | – | Selesai | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1{"1. server lokal?"}
  N2{"2. tidak ada jawaban?"}
  N3{"3. status 502/503/504?"}
  N4{"4. tanpa kode galat NaraVisi?"}
  N5{"5. host Render / HF?"}
  N6{"6. bukan JSON?"}
  N7{"7. dialihkan?"}
  N8{"8. url terisi?"}
  N9{"9. new URL(url) berhasil?"}
  N10["10. return true"]
  N11["11. return host tujuan ≠ host API"]
  N12["12. return false"]
  N13(["Selesai"])
  S --> N1
  N1 -->|ya| N12
  N1 -->|tidak| N2
  N2 -->|ya| N10
  N2 -->|tidak| N3
  N3 -->|ya| N4
  N3 -->|tidak| N5
  N4 -->|ya| N10
  N4 -->|tidak| N5
  N5 -->|ya| N6
  N5 -->|tidak| N7
  N6 -->|ya| N10
  N6 -->|tidak| N7
  N7 -->|ya| N8
  N7 -->|tidak| N12
  N8 -->|ya| N9
  N8 -->|tidak| N12
  N9 -->|ya| N11
  N9 -->|galat| N12
  N10 --> N13
  N11 --> N13
  N12 --> N13
```

**2b. Flow graph**

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n9((9))
  n10((10))
  n11((11))
  n12((12))
  n13((13))
  n1 -->|Y| n12
  n1 -->|T| n2
  n2 -->|Y| n10
  n2 -->|T| n3
  n3 -->|Y| n4
  n3 -->|T| n5
  n4 -->|Y| n10
  n4 -->|T| n5
  n5 -->|Y| n6
  n5 -->|T| n7
  n6 -->|Y| n10
  n6 -->|T| n7
  n7 -->|Y| n8
  n7 -->|T| n12
  n8 -->|Y| n9
  n8 -->|T| n12
  n9 -->|Y| n11
  n9 -->|T| n12
  n10 --> n13
  n11 --> n13
  n12 --> n13
```

**3. Cyclomatic Complexity**

- **E = 21**, **N = 13**, node predikat **P = 9** (node 1–9).
- Cara 1: V(G) = E − N + 2 = 21 − 13 + 2 = **10**
- Cara 2: V(G) = P + 1 = 9 + 1 = **10**
- Cara 3: 9 region tertutup (satu per node keputusan) + 1 region luar = **10**
- **V(G) = 10** (sebelumnya 7).

**4. Jalur independen (basis path)**

- **J1:** 1 → 2 → 10 → 13
- **J2:** 1 → 2 → 3 → 4 → 10 → 13
- **J3:** 1 → 2 → 3 → 4 → 5 → 6 → 7 → 12 → 13
- **J4:** 1 → 2 → 3 → 5 → 6 → 7 → 12 → 13
- **J5:** 1 → 2 → 3 → 5 → 6 → 7 → 8 → 9 → 11 → 13
- **J6:** 1 → 2 → 3 → 5 → 6 → 7 → 8 → 12 → 13
- **J7:** 1 → 2 → 3 → 5 → 6 → 7 → 8 → 9 → 12 → 13
- **J8:** 1 → 12 → 13
- **J9:** 1 → 2 → 3 → 5 → 6 → 10 → 13
- **J10:** 1 → 2 → 3 → 5 → 7 → 12 → 13

Rank vektor-edge 10 jalur = 10 = V(G) (eliminasi Gauss dengan `fractions` Python); semua 21 edge dilalui. J1–J7
memakai host `nama-naravisi.hf.space` (node 5 benar; jawaban JSON → node 6 salah), sama seperti versi sebelumnya.

**5. Kasus uji per jalur**

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| J1 | fetch gagal tersambung | tidur → pesan 1×, diulang | `{ulang:true}`, pesan 1× | Lulus | U:whitebox-server "jalur 1: tidak tersambung (res = null) → tidur (node 2 benar)" |
| J2 | 503 bukan JSON | tidur | `{ulang:true}`, pesan 1× | Lulus | U:whitebox-server "jalur 2: 503 tanpa kode NaraVisi → tidur (node 3 & 4 benar)" |
| J3 | 503 `AI_UNAVAILABLE` (JSON) | bukan tidur, galat AI diteruskan | `AI_UNAVAILABLE`, pesan 0× | Lulus | U:whitebox-server "jalur 3: 503 DENGAN kode NaraVisi (JSON), tidak dialihkan…" |
| J4 | 200 JSON | bukan tidur | data asli, pesan 0× | Lulus | U:whitebox-server "jalur 4: 200 JSON biasa, tidak dialihkan…" |
| J5 | dialihkan ke huggingface.co / ke host sendiri | host lain → tidur; host sama → bukan | `{ulang:true}` lalu `{sama:true}` | Lulus | U:whitebox-server "jalur 5: dialihkan ke host lain → tidur; …host yang sama → bukan tidur" |
| J6 | `redirected` tanpa url | bukan tidur | data asli, pesan 0× | Lulus | U:whitebox-server "jalur 6: dialihkan tetapi url kosong…" |
| J7 | url `"bukan url"` | catch → bukan tidur | data asli, pesan 0× | Lulus | U:whitebox-server "jalur 7: dialihkan ke url tidak sah → catch…" |
| J8 | `http://localhost:3000`, tidak tersambung | bukan tidur → langsung `BACKEND_UNREACHABLE` | `BACKEND_UNREACHABLE`, pesan 0× | Lulus | U:whitebox-server "jalur 8: server lokal (bisaTidur salah)…" |
| J9 | `naravisi.onrender.com`, 200 HTML | tidur → pesan 1×, diulang | `{ulang:true}`, pesan 1× | Lulus | U:whitebox-server "jalur 9: Render (*.onrender.com) menjawab HTML 200 "loading" → tidur…" |
| J10 | `contoh-lain.id`, 200 HTML | bukan tidur → B-03 | `BAD_RESPONSE` "bukan server NaraVisi", pesan 0× | Lulus | U:whitebox-server "jalur 10: domain lain menjawab HTML 200 → bukan tidur…" |

### F9 — Konfigurasi TLS MySQL online (ditambahkan 30 November 2026)

- **Fungsi:** `mysqlSslFrom` · **Lokasi:** `backend/src/config.js:49` (baris 49–75) · **Kebutuhan:** RNF-07 (koneksi terenkripsi ke TiDB Cloud / Aiven)

**1. Potongan kode** (nomor = nomor baris di berkas):

```js
49  export function mysqlSslFrom(env) {
50    const raw = String(env.DB_SSL ?? '').trim();
51    if (FALSE_RE.test(raw)) return null;
52    if (!TRUE_RE.test(raw)) throw new Error(`DB_SSL harus true atau false, didapat "${env.DB_SSL}".`);
53    const rejectRaw = String(env.DB_SSL_REJECT_UNAUTHORIZED ?? '').trim();
54    const ssl = { minVersion: 'TLSv1.2', rejectUnauthorized: !/^(0|false|no|tidak)$/i.test(rejectRaw) };
55    let ca = String(env.DB_SSL_CA ?? '').trim();
56    if (!ca && env.DB_SSL_CA_FILE) {
57      try {
58        ca = readFileSync(env.DB_SSL_CA_FILE, 'utf8').trim();
59      } catch (err) {
60        throw new Error(`DB_SSL_CA_FILE tidak dapat dibaca (${env.DB_SSL_CA_FILE}): ${err.code || err.message}`);
61      }
62    }
63    if (ca) {
64      ca = ca.replace(/\\n/g, '\n');
65      if (!ca.includes('-----BEGIN CERTIFICATE-----')) {
66        const decoded = /^[A-Za-z0-9+/=\s]+$/.test(ca) ? Buffer.from(ca, 'base64').toString('utf8') : '';
67        if (!decoded.includes('-----BEGIN CERTIFICATE-----')) {
68          throw new Error('DB_SSL_CA bukan sertifikat PEM (harus memuat "-----BEGIN CERTIFICATE-----" atau base64-nya).');
69        }
70        ca = decoded.trim();
71      }
72      ssl.ca = ca;
73    }
74    return ssl;
75  }
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 50–51 | `DB_SSL` kosong/false? | **keputusan** |
| 2 | 52 | bukan nilai "true"? | **keputusan** |
| 3 | 53–55 | ssl dasar, ca = DB_SSL_CA | proses |
| 4 | 56 | ca kosong? | **keputusan** |
| 5 | 56 | DB_SSL_CA_FILE terisi? | **keputusan** |
| 6 | 57–58 | baca berkas berhasil? | **keputusan** (try/catch) |
| 7 | 60 | throw galat berkas | proses |
| 8 | 63 | ca terisi? | **keputusan** |
| 9 | 64–65 | ganti `\n`; tanpa "BEGIN CERTIFICATE"? | **keputusan** |
| 10 | 66 | hanya karakter base64? | **keputusan** |
| 11 | 66 | decoded = dekode base64 | proses |
| 12 | 66 | decoded = '' | proses |
| 13 | 67 | decoded tanpa "BEGIN CERTIFICATE"? | **keputusan** |
| 14 | 68 | throw bukan PEM | proses |
| 15 | 70 | ca = decoded | proses |
| 16 | 72 | ssl.ca = ca | proses |
| 17 | 74 | return ssl | proses |
| 18 | 51 | return null | proses |
| 19 | 52 | throw DB_SSL | proses |
| 20 | – | Selesai | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1{"1. DB_SSL kosong/false?"}
  N2{"2. bukan nilai true?"}
  N3["3. ssl dasar, ca = DB_SSL_CA"]
  N4{"4. ca kosong?"}
  N5{"5. DB_SSL_CA_FILE terisi?"}
  N6{"6. baca berkas berhasil?"}
  N7["7. throw galat berkas"]
  N8{"8. ca terisi?"}
  N9{"9. tanpa BEGIN CERTIFICATE?"}
  N10{"10. hanya karakter base64?"}
  N11["11. decoded = dekode base64"]
  N12["12. decoded = ''"]
  N13{"13. decoded tanpa BEGIN?"}
  N14["14. throw bukan PEM"]
  N15["15. ca = decoded"]
  N16["16. ssl.ca = ca"]
  N17["17. return ssl"]
  N18["18. return null"]
  N19["19. throw DB_SSL"]
  N20(["Selesai"])
  S --> N1
  N1 -->|ya| N18
  N1 -->|tidak| N2
  N2 -->|ya| N19
  N2 -->|tidak| N3
  N3 --> N4
  N4 -->|ya| N5
  N4 -->|tidak| N8
  N5 -->|ya| N6
  N5 -->|tidak| N8
  N6 -->|ya| N8
  N6 -->|galat| N7
  N8 -->|ya| N9
  N8 -->|tidak| N17
  N9 -->|ya| N10
  N9 -->|tidak| N16
  N10 -->|ya| N11
  N10 -->|tidak| N12
  N11 --> N13
  N12 --> N13
  N13 -->|ya| N14
  N13 -->|tidak| N15
  N15 --> N16
  N16 --> N17
  N17 --> N20
  N18 --> N20
  N19 --> N20
  N7 --> N20
  N14 --> N20
```

**2b. Flow graph**

```mermaid
flowchart TD
  n1((1)) -->|Y| n18((18))
  n1 -->|T| n2((2))
  n2 -->|Y| n19((19))
  n2 -->|T| n3((3))
  n3 --> n4((4))
  n4 -->|Y| n5((5))
  n4 -->|T| n8((8))
  n5 -->|Y| n6((6))
  n5 -->|T| n8
  n6 -->|Y| n8
  n6 -->|T| n7((7))
  n8 -->|Y| n9((9))
  n8 -->|T| n17((17))
  n9 -->|Y| n10((10))
  n9 -->|T| n16((16))
  n10 -->|Y| n11((11))
  n10 -->|T| n12((12))
  n11 --> n13((13))
  n12 --> n13
  n13 -->|Y| n14((14))
  n13 -->|T| n15((15))
  n15 --> n16
  n16 --> n17
  n17 --> n20((20))
  n18 --> n20
  n19 --> n20
  n7 --> n20
  n14 --> n20
```

**3. Cyclomatic Complexity**

- **E = 28**, **N = 20**, node predikat **P = 9** (node 1, 2, 4, 5, 6, 8, 9, 10, 13).
- Cara 1: V(G) = E − N + 2 = 28 − 20 + 2 = **10**
- Cara 2: V(G) = P + 1 = 9 + 1 = **10**
- Cara 3: 9 region tertutup + 1 region luar = **10**
- **V(G) = 10.**

**4. Jalur independen (basis path)** — awalan "1 → 2 → 3 → 4" ditulis "…4":

- **J1:** 1 → 18 → 20
- **J2:** 1 → 2 → 19 → 20
- **J3:** …4 → 5 → 8 → 17 → 20
- **J4:** …4 → 8 → 9 → 16 → 17 → 20
- **J5:** …4 → 5 → 6 → 8 → 9 → 16 → 17 → 20
- **J6:** …4 → 5 → 6 → 7 → 20
- **J7:** …4 → 8 → 9 → 10 → 11 → 13 → 15 → 16 → 17 → 20
- **J8:** …4 → 8 → 9 → 10 → 11 → 13 → 14 → 20
- **J9:** …4 → 8 → 9 → 10 → 12 → 13 → 14 → 20
- **J10:** …4 → 5 → 6 → 8 → 17 → 20

Rank vektor-edge 10 jalur = 10 = V(G) (eliminasi Gauss); semua 28 edge dilalui.

**5. Kasus uji per jalur**

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| J1 | `DB_SSL=false` | null | null | Lulus | B:whitebox-deploy "jalur 1: DB_SSL=false → null"; B:deploy "DB_SSL kosong/false → tanpa TLS…" |
| J2 | `DB_SSL=ya-dong` | galat "DB_SSL harus true atau false" | galat sesuai | Lulus | B:whitebox-deploy "jalur 2: DB_SSL tidak dikenal → galat" |
| J3 | `DB_SSL=true` | `{minVersion:'TLSv1.2', rejectUnauthorized:true}` | sama | Lulus | B:whitebox-deploy "jalur 3: TLS tanpa CA & tanpa berkas → TLS dasar" |
| J4 | CA PEM + berkas (tidak ada) | ca = PEM; berkas tidak dibaca | sama | Lulus | B:whitebox-deploy "jalur 4: DB_SSL_CA berisi PEM → dipakai; DB_SSL_CA_FILE diabaikan" |
| J5 | berkas PEM (CRLF) | ca = PEM | sama | Lulus | B:whitebox-deploy "jalur 5: DB_SSL_CA_FILE ada berisi PEM → dipakai" |
| J6 | berkas tidak ada | galat "DB_SSL_CA_FILE tidak dapat dibaca" | galat sesuai | Lulus | B:whitebox-deploy "jalur 6: DB_SSL_CA_FILE tidak ada → galat" |
| J7 | base64(PEM) | ca = PEM | sama | Lulus | B:whitebox-deploy "jalur 7: CA base64 dari PEM → didekode" |
| J8 | base64("abc") | galat "bukan sertifikat PEM" | galat sesuai | Lulus | B:whitebox-deploy "jalur 8: CA base64 yang BUKAN PEM → galat" |
| J9 | `sertifikat?!` | galat "bukan sertifikat PEM" | galat sesuai | Lulus | B:whitebox-deploy "jalur 9: CA berkarakter non-base64 → galat" |
| J10 | berkas berisi spasi saja | TLS dasar tanpa `ca` | sama | Lulus | B:whitebox-deploy "jalur 10: berkas CA kosong → TLS dasar tanpa ca" |

### F10 — Menunggu server online bangun (ditambahkan 30 November 2026)

- **Fungsi:** `tungguServerBangun` · **Lokasi:** `extension/shared/config.js:231` (baris 231–251) · **Kebutuhan:** RNF-12 (Render Free tidur setelah 15 menit, bangun ±1 menit)
- Dipanggil `apiFetch` saat F8 bernilai benar, dan sebelum `POST /descriptions` bila kontak terakhir > 10 menit lalu. Fungsi ini membacakan pesan **sekali**, lalu memeriksa `GET /health` dengan jeda bertahap `WAKE.jedaMs` (2, 3, 5, 8, 10, 10, … detik) sampai sehat atau batas waktu (bawaan ±90 dtk) terlewati. Diuji langsung (fungsi diekspor) dengan `fetch` tiruan dan batas diperkecil.

**1. Potongan kode** (nomor = nomor baris di berkas):

```js
231  export async function tungguServerBangun(apiBase, { onWaking, batas = Date.now() + WAKE.maxMs, umumkan = true } = {}) {
232    const notify = onWaking === undefined ? wakeNotifier : onWaking;
233    if (umumkan) {
234      try {
235        await notify?.(WAKE_TEXT);
236      } catch {
237        // pesan gagal dibacakan (mis. halaman ditutup) — tetap tunggu
238      }
239    }
240    for (let i = 0; ; i += 1) {
241      const sisa = batas - Date.now();
242      if ((await cekHealth(apiBase, Math.max(1, Math.min(WAKE.healthTimeoutMs, sisa)))).sehat) {
243        await catatKontak(apiBase);
244        return true;
245      }
246      const jeda = jedaKe(i);
247      if (Date.now() + jeda > batas) break;
248      await sleep(jeda);
249    }
250    throw galatBelumMenyala(apiBase);
251  }
```

Baris 232 (`?:`) dan 235 (`?.`) hanya memilih nilai, jadi **bukan** node (aturan bagian 2). Cabangnya tetap diuji
(tes "tambahan" di bawah).

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 233 | `umumkan`? | **keputusan** |
| 2 | 234–235 | membacakan pesan berhasil? | **keputusan** (try/catch) |
| 3 | 241–242 | `/health` sehat? | **keputusan** |
| 4 | 246–247 | jeda berikutnya melewati batas? | **keputusan** |
| 5 | 243–244 | catat kontak, return true | proses |
| 6 | 248 | tunggu `jeda` (lalu kembali ke node 3) | proses |
| 7 | 250 | throw `SERVER_STARTING` | proses |
| 8 | – | Selesai | akhir |
| 9 | 236–237 | galat pembaca diabaikan | proses |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1{"1. umumkan?"}
  N2{"2. pesan berhasil dibacakan?"}
  N9["9. abaikan galat pembaca"]
  N3{"3. /health sehat?"}
  N4{"4. jeda berikutnya melewati batas?"}
  N5["5. catat kontak, return true"]
  N6["6. tunggu jeda bertahap"]
  N7["7. throw SERVER_STARTING"]
  N8(["Selesai"])
  S --> N1
  N1 -->|ya| N2
  N1 -->|tidak| N3
  N2 -->|ya| N3
  N2 -->|galat| N9
  N9 --> N3
  N3 -->|ya| N5
  N3 -->|tidak| N4
  N4 -->|ya| N7
  N4 -->|tidak| N6
  N6 --> N3
  N5 --> N8
  N7 --> N8
```

**2b. Flow graph**

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n9((9))
  n1 -->|Y| n2
  n1 -->|T| n3
  n2 -->|Y| n3
  n2 -->|T| n9
  n9 --> n3
  n3 -->|Y| n5
  n3 -->|T| n4
  n4 -->|Y| n7
  n4 -->|T| n6
  n6 --> n3
  n5 --> n8
  n7 --> n8
```

**3. Cyclomatic Complexity**

- **E = 12**, **N = 9**, node predikat **P = 4** (node 1–4).
- Cara 1: V(G) = E − N + 2 = 12 − 9 + 2 = **5**
- Cara 2: V(G) = P + 1 = 4 + 1 = **5**
- Cara 3: 4 region tertutup (satu per node keputusan; region node 4 adalah putaran 3 → 4 → 6 → 3) + 1 region luar = **5**
- **V(G) = 5.**

**4. Jalur independen (basis path)**

- **J1:** 1 → 2 → 3 → 5 → 8
- **J2:** 1 → 3 → 5 → 8
- **J3:** 1 → 2 → 9 → 3 → 5 → 8
- **J4:** 1 → 2 → 3 → 4 → 6 → 3 → 5 → 8
- **J5:** 1 → 2 → 3 → 4 → 7 → 8

Rank vektor-edge 5 jalur = 5 = V(G) (eliminasi Gauss dengan `fractions` Python); semua 12 edge dilalui.

**5. Kasus uji per jalur**

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| J1 | `/health` sehat pada cek pertama | pesan 1× (pembaca bawaan), `true`, 1 cek | sesuai | Lulus | U:whitebox-server "jalur 1: umumkan, pembaca berhasil, sehat pada cek pertama → true…" |
| J2 | `umumkan: false` | tanpa pesan, `true` | sesuai | Lulus | U:whitebox-server "jalur 2: umumkan = false → tidak membacakan (node 1 salah)" |
| J3 | pembaca melempar `Error('tab ditutup')` | galat ditelan, tetap `true` | sesuai | Lulus | U:whitebox-server "jalur 3: pembaca pesan melempar galat → ditelan, tetap menunggu (node 2 galat)" |
| J4 | sehat pada cek ke-3 | jeda, cek lagi, `true` setelah 3 cek | sesuai | Lulus | U:whitebox-server "jalur 4: belum sehat, masih ada waktu → jeda lalu cek lagi…" |
| J5 | tidak pernah sehat, batas 25 ms | `SERVER_STARTING` | sesuai | Lulus | U:whitebox-server "jalur 5: tidak pernah sehat, batas terlewati → SERVER_STARTING (node 4 benar)" |
| (tambahan) | `onWaking` diberikan (cabang `?:` baris 232) | pembaca itu yang dipakai, pembaca bawaan tidak | sesuai | Lulus | U:whitebox-server "tambahan (pemilih nilai ?:, bukan node): onWaking diberikan…" |

Jeda bertahap juga diuji black box (BB-RND-07, U:api "jeda bertahap: pemeriksaan /health makin jarang…").

### F11 — Cache deskripsi per hash gambar (ditambahkan 1 Desember 2026)

- **Fungsi:** bagian cache di `descriptionService.describe` · **Lokasi:** `backend/src/services/descriptionService.js:61` (baris 61–76) · **Kebutuhan:** PF-13, RF-09, RNF-13
- Dipilih karena menentukan kapan AI dipanggil (kuota Gemini), kapan kuota pengguna dikembalikan, dan apa yang boleh
  disimpan. Kondisi gabungan di baris 75 (`key && !(result.fallback && result.provider === 'blip')`) dipecah
  menjadi tiga node keputusan (11, 12, 13) agar setiap sub-kondisi teruji (*condition coverage*). Ternary di baris
  62 dan 64 digambar sebagai keputusan dengan dua node proses.

**1. Potongan kode** (nomor = nomor baris di berkas):

```javascript
61      const started = performance.now();
62      const key = cache ? cacheKey(image.buffer, lang) : null;
63      // [PF-13] Cadangan AI cloud gratis — gambar yang sama → dari cache, provider AI tidak dipanggil
64      let result = key ? cache.get(key) : null;
65      const fromCache = Boolean(result);
66      if (!result) {
67        try {
68          // [RF-09] Mengirim gambar ke AI — memanggil layanan AI; gagal → kuota dikembalikan
69          result = await aiClient.caption({ imageBase64: image.base64, lang, context });
70        } catch (err) {
71          await reservation?.release();
72          throw err;
73        }
74        // Hasil BLIP cadangan (mutu lebih rendah) tidak di-cache agar lain kali dicoba lagi ke AI cloud.
75        if (key && !(result.fallback && result.provider === 'blip')) cache.set(key, result);
76      }
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 61 | started = performance.now() | proses |
| 2 | 62 | cache ada? | **keputusan** |
| 3 | 62 | key = cacheKey(hash SHA-256, lang) | proses |
| 4 | 62 | key = null | proses |
| 5 | 64 | key ada? | **keputusan** |
| 6 | 64 | result = cache.get(key) | proses |
| 7 | 64 | result = null | proses |
| 8 | 65–66 | fromCache = Boolean(result), result kosong? | **keputusan** |
| 9 | 67–69 | try aiClient.caption(), galat? | **keputusan** |
| 10 | 70–73 | reservation.release(), throw err | proses |
| 11 | 75 | key ada? | **keputusan** |
| 12 | 75 | result.fallback? | **keputusan** |
| 13 | 75 | result.provider === 'blip'? | **keputusan** |
| 14 | 75 | cache.set(key, result) | proses |
| 15 | 76→78 | lanjut: jenis, provider, riwayat, return | proses |
| 16 | – | Selesai | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1["1. started = performance.now()"]
  N2{"2. cache ada?"}
  N3["3. key = cacheKey(hash SHA-256, lang)"]
  N4["4. key = null"]
  N5{"5. key ada?"}
  N6["6. result = cache.get(key)"]
  N7["7. result = null"]
  N8{"8. fromCache = Boolean(result), result kosong?"}
  N9{"9. try aiClient.caption(), galat?"}
  N10["10. reservation.release(), throw err"]
  N11{"11. key ada?"}
  N12{"12. result.fallback?"}
  N13{"13. result.provider === 'blip'?"}
  N14["14. cache.set(key, result)"]
  N15["15. lanjut: jenis, provider, riwayat, return"]
  N16(["Selesai"])
  S --> N1
  N1 --> N2
  N2 -->|ya| N3
  N2 -->|tidak| N4
  N3 --> N5
  N4 --> N5
  N5 -->|ya| N6
  N5 -->|tidak| N7
  N6 --> N8
  N7 --> N8
  N8 -->|ya| N9
  N8 -->|tidak| N15
  N9 -->|ya| N10
  N9 -->|tidak| N11
  N10 --> N16
  N11 -->|ya| N12
  N11 -->|tidak| N15
  N12 -->|ya| N13
  N12 -->|tidak| N14
  N13 -->|ya| N15
  N13 -->|tidak| N14
  N14 --> N15
  N15 --> N16
```

**2b. Flow graph**

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n9((9))
  n10((10))
  n11((11))
  n12((12))
  n13((13))
  n14((14))
  n15((15))
  n16((16))
  n1 --> n2
  n2 -->|Y| n3
  n2 -->|T| n4
  n3 --> n5
  n4 --> n5
  n5 -->|Y| n6
  n5 -->|T| n7
  n6 --> n8
  n7 --> n8
  n8 -->|Y| n9
  n8 -->|T| n15
  n9 -->|Y| n10
  n9 -->|T| n11
  n10 --> n16
  n11 -->|Y| n12
  n11 -->|T| n15
  n12 -->|Y| n13
  n12 -->|T| n14
  n13 -->|Y| n15
  n13 -->|T| n14
  n14 --> n15
  n15 --> n16
```

Keterangan edge: **Y** = kondisi benar, **T** = kondisi salah.

**3. Cyclomatic Complexity**

- **E = 22**, **N = 16**, node predikat **P = 7** (node 2, 5, 8, 9, 11, 12, 13).
- Cara 1: V(G) = 22 − 16 + 2 = **8**
- Cara 2: V(G) = 7 + 1 = **8**
- Cara 3: 7 region tertutup + 1 region luar = **8**.
- **V(G) = 8.**

**4. Jalur independen**

- **K1:** 1 → 2 → 4 → 5 → 7 → 8 → 9 → 11 → 15 → 16
- **K2:** 1 → 2 → 4 → 5 → 7 → 8 → 9 → 10 → 16
- **K3:** 1 → 2 → 3 → 5 → 6 → 8 → 15 → 16
- **K4:** 1 → 2 → 3 → 5 → 6 → 8 → 9 → 11 → 12 → 14 → 15 → 16
- **K5:** 1 → 2 → 3 → 5 → 6 → 8 → 9 → 11 → 12 → 13 → 14 → 15 → 16
- **K6:** 1 → 2 → 3 → 5 → 6 → 8 → 9 → 11 → 12 → 13 → 15 → 16
- **K7:** 1 → 2 → 3 → 5 → 6 → 8 → 9 → 10 → 16
- **K8:** 1 → 2 → 4 → 5 → 6 → 8 → 15 → 16 — *tidak layak dieksekusi (infeasible)*

Rank vektor-edge 8 jalur = 8 = V(G); 7 jalur layak ber-rank 7 dan melalui semua 22 edge.

**5. Kasus uji per jalur** (`backend/test/whitebox-cache.test.js`; AI, kuota, dan riwayat dipalsukan)

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| K1 | cache mati, AI berhasil | AI dipanggil setiap kali, `cache:false` | AI 1× lalu 2× untuk gambar yang sama | Lulus | B:whitebox-cache "K1: cache mati (node 2 salah)…" |
| K2 | cache mati, AI `AI_BUSY` | kuota dikembalikan, galat diteruskan | AI_BUSY, release 1× | Lulus | B:whitebox-cache "K2: cache mati, AI gagal…" |
| K3 | cache berisi gambar yang sama | AI **tidak** dipanggil, `cache:true`, riwayat tetap disimpan | AI 0×, cache true, riwayat 1× | Lulus | B:whitebox-cache "K3: cache hit (node 8 salah)…" |
| K4 | cache kosong, Gemini berhasil | hasil disimpan ke cache | cache.entri = 1 | Lulus | B:whitebox-cache "K4: miss, AI berhasil tanpa cadangan…" |
| K5 | cache kosong, cadangan OpenRouter | disimpan ke cache | cache.entri = 1 | Lulus | B:whitebox-cache "K5: miss, cadangan OpenRouter…" |
| K6 | cache kosong, cadangan BLIP | **tidak** disimpan (mutu lebih rendah) | cache.entri = 0 | Lulus | B:whitebox-cache "K6: miss, cadangan BLIP…" |
| K7 | cache kosong, AI `AI_TIMEOUT` | kuota dikembalikan, galat tidak di-cache | AI_TIMEOUT, release 1×, cache.entri = 0 | Lulus | B:whitebox-cache "K7: miss, AI gagal…" |
| K8 | – (tidak ada masukan yang bisa) | – | Tidak layak dieksekusi: cache mati (node 2 salah) membuat key = null sehingga node 5 tidak bisa bernilai "ya" | Tidak layak (infeasible) | – (semua edge-nya sudah dilalui jalur lain) |

### F12 — Deskripsi Gemini: JSON mode / mode teks Gemma (ditambahkan 1 Desember 2026)

- **Fungsi:** `GeminiCaptioner.describe_structured` · **Lokasi:** `ai-service/app/gemini.py:230` (baris 230–263) · **Kebutuhan:** RF-10, PF-13
- Dipilih karena Langkah 2b menambah dua jalur baru: model `gemma-…` langsung memakai mode teks (node 6 → 7), dan
  model yang menolak JSON mode/system instruction dengan galat 400 dialihkan sekali ke mode teks (node 2 → 3).
  Galat lain dari `_call` (429, 504, jaringan) keluar sebagai `ProviderError` dan sudah dianalisis di F6.
- Beberapa model Gemini berurutan (`GEMINI_MODELS`) **tidak** menambah node di F6: setiap model menjadi satu mata
  rantai sendiri, dan kunci istirahatnya per model (`CaptionRouter.rest_key`). Jalur F6 J8–J10 berlaku per model
  (diuji di `tests/test_model_gemini.py`, BB-KUO-15..19).

**1. Potongan kode** (nomor = nomor baris di berkas):

```python
230     def describe_structured(self, image: Image.Image, context: dict | None = None, lang: str = "id") -> dict:
231         from google.genai import types
232 
233         buf = io.BytesIO()
234         image.convert("RGB").save(buf, format="JPEG", quality=85)
235         image_part = types.Part.from_bytes(data=buf.getvalue(), mime_type="image/jpeg")
236         try:
237             response = self._call(self._contents(image_part, context, lang), self._config())
238         except _TextModeNeeded:
239             log.warning("Model %s menolak JSON mode/system instruction; beralih ke mode teks.", self.name)
240             self.json_mode = False
241             response = self._call(self._contents(image_part, context, lang), self._config())
242 
243         if _blocked(response):
244             raise ProviderError("MODEL_SAFETY", MSG_SAFETY)
245 
246         raw = (getattr(response, "text", None) or "").strip()
247         if not self.json_mode:
248             return self._parse_text(raw)
249         try:
250             parsed = GeminiCaption.model_validate_json(raw)
251         except (ValidationError, ValueError) as exc:
252             if _truncated(response):
253                 # Model "berpikir" memakai jatah max_output_tokens yang sama; bila habis, JSON terpotong.
254                 log.warning("Jawaban Gemini terpotong (MAX_TOKENS, %d karakter); naikkan GEMINI_MAX_OUTPUT_TOKENS.", len(raw))
255             else:
256                 log.warning("Jawaban Gemini tidak valid (%d karakter): %s", len(raw), exc.__class__.__name__)
257             raise ProviderError("MODEL_BAD_OUTPUT", MSG_BAD_OUTPUT) from exc
258 
259         out = parsed.model_dump()
260         out["ringkasan"] = _LEADING_FILLER.sub("", out["ringkasan"].strip()).strip()
261         if not out["ringkasan"]:
262             raise ProviderError("MODEL_BAD_OUTPUT", MSG_BAD_OUTPUT)
263         return out
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 233–235 | siapkan JPEG & image_part | proses |
| 2 | 236–238 | try _call(isi sesuai mode), _TextModeNeeded? | **keputusan** |
| 3 | 239–241 | log, json_mode = False, _call ulang (mode teks) | proses |
| 4 | 243 | _blocked(response)? | **keputusan** |
| 5 | 244 | raise MODEL_SAFETY | proses |
| 6 | 246–247 | raw = response.text, mode teks? | **keputusan** |
| 7 | 248 | return _parse_text(raw) | proses |
| 8 | 249–251 | validasi JSON skema GeminiCaption, gagal? | **keputusan** |
| 9 | 252 | _truncated (MAX_TOKENS)? | **keputusan** |
| 10 | 254 | log: jawaban terpotong | proses |
| 11 | 256 | log: jawaban tidak valid | proses |
| 12 | 257 | raise MODEL_BAD_OUTPUT | proses |
| 13 | 259–261 | out = dump, buang pembuka, ringkasan kosong? | **keputusan** |
| 14 | 262 | raise MODEL_BAD_OUTPUT | proses |
| 15 | 263 | return out | proses |
| 16 | – | Selesai | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1["1. siapkan JPEG & image_part"]
  N2{"2. try _call(isi sesuai mode), _TextModeNeeded?"}
  N3["3. log, json_mode = False, _call ulang (mode teks)"]
  N4{"4. _blocked(response)?"}
  N5["5. raise MODEL_SAFETY"]
  N6{"6. raw = response.text, mode teks?"}
  N7["7. return _parse_text(raw)"]
  N8{"8. validasi JSON skema GeminiCaption, gagal?"}
  N9{"9. _truncated (MAX_TOKENS)?"}
  N10["10. log: jawaban terpotong"]
  N11["11. log: jawaban tidak valid"]
  N12["12. raise MODEL_BAD_OUTPUT"]
  N13{"13. out = dump, buang pembuka, ringkasan kosong?"}
  N14["14. raise MODEL_BAD_OUTPUT"]
  N15["15. return out"]
  N16(["Selesai"])
  S --> N1
  N1 --> N2
  N2 -->|ya| N3
  N2 -->|tidak| N4
  N3 --> N4
  N4 -->|ya| N5
  N4 -->|tidak| N6
  N5 --> N16
  N6 -->|ya| N7
  N6 -->|tidak| N8
  N7 --> N16
  N8 -->|ya| N9
  N8 -->|tidak| N13
  N9 -->|ya| N10
  N9 -->|tidak| N11
  N10 --> N12
  N11 --> N12
  N12 --> N16
  N13 -->|ya| N14
  N13 -->|tidak| N15
  N14 --> N16
  N15 --> N16
```

**2b. Flow graph**

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n9((9))
  n10((10))
  n11((11))
  n12((12))
  n13((13))
  n14((14))
  n15((15))
  n16((16))
  n1 --> n2
  n2 -->|Y| n3
  n2 -->|T| n4
  n3 --> n4
  n4 -->|Y| n5
  n4 -->|T| n6
  n5 --> n16
  n6 -->|Y| n7
  n6 -->|T| n8
  n7 --> n16
  n8 -->|Y| n9
  n8 -->|T| n13
  n9 -->|Y| n10
  n9 -->|T| n11
  n10 --> n12
  n11 --> n12
  n12 --> n16
  n13 -->|Y| n14
  n13 -->|T| n15
  n14 --> n16
  n15 --> n16
```

Keterangan edge: **Y** = kondisi benar, **T** = kondisi salah.

**3. Cyclomatic Complexity**

- **E = 21**, **N = 16**, node predikat **P = 6** (node 2, 4, 6, 8, 9, 13).
- Cara 1: V(G) = 21 − 16 + 2 = **7**
- Cara 2: V(G) = 6 + 1 = **7**
- Cara 3: 6 region tertutup + 1 region luar = **7**.
- **V(G) = 7.**

**4. Jalur independen**

- **G1:** 1 → 2 → 4 → 6 → 8 → 13 → 15 → 16
- **G2:** 1 → 2 → 3 → 4 → 6 → 7 → 16
- **G3:** 1 → 2 → 4 → 5 → 16
- **G4:** 1 → 2 → 4 → 6 → 7 → 16
- **G5:** 1 → 2 → 4 → 6 → 8 → 9 → 10 → 12 → 16
- **G6:** 1 → 2 → 4 → 6 → 8 → 9 → 11 → 12 → 16
- **G7:** 1 → 2 → 4 → 6 → 8 → 13 → 14 → 16

Rank vektor-edge 7 jalur = 7 = V(G); ketujuhnya layak dieksekusi dan melalui semua 21 edge.

**5. Kasus uji per jalur** (`ai-service/tests/test_whitebox.py`, kelas `TestGeminiDescribeBasisPath`)

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| G1 | model Gemini, JSON sah | dict terstruktur, 1 panggilan | jenis grafik, 1 panggilan | Lulus | P:test_whitebox "test_g1_json_mode_sukses" |
| G2 | model menolak JSON mode (400 "Developer instruction is not enabled"), lalu JSON | beralih ke mode teks, panggilan ke-2 berhasil | jenis foto, json_mode False, 2 panggilan | Lulus | P:test_whitebox "test_g2_tolak_json_mode_lalu_mode_teks" |
| G3 | finish_reason SAFETY | MODEL_SAFETY | MODEL_SAFETY | Lulus | P:test_whitebox "test_g3_filter_keamanan" |
| G4 | `gemma-4-31b-it`, jawaban teks biasa | mode teks langsung, jenis lainnya, keyakinan rendah | lainnya / rendah, 1 panggilan | Lulus | P:test_whitebox "test_g4_gemma_mode_teks_langsung" |
| G5 | JSON terpotong, finish_reason MAX_TOKENS | log "terpotong", MODEL_BAD_OUTPUT | sesuai | Lulus | P:test_whitebox "test_g5_json_terpotong_max_tokens" |
| G6 | `{rusak` | log "tidak valid", MODEL_BAD_OUTPUT | sesuai | Lulus | P:test_whitebox "test_g6_json_rusak" |
| G7 | ringkasan hanya "Gambar ini menunjukkan" | MODEL_BAD_OUTPUT | MODEL_BAD_OUTPUT | Lulus | P:test_whitebox "test_g7_ringkasan_hanya_pembuka" |

### F13 — Header keamanan & HSTS di belakang proxy (ditambahkan 1 Desember 2026)

- **Fungsi:** middleware pertama `createApp` · **Lokasi:** `backend/src/app.js:35` (baris 35–49) · **Kebutuhan:** RNF-07, RNF-10
- Dari temuan uji Back4app (T-13 a): HSTS dulu hanya bergantung pada `X-Forwarded-Proto`. Kini production dengan
  `PUBLIC_URL` https selalu mengirim HSTS (node 2), dan selain itu hanya `req.secure` (node 3), yang membaca
  `X-Forwarded-Proto` **hanya** dari proxy tepercaya (`TRUST_PROXY`). Kondisi `hstsSelalu || req.secure` dipecah menjadi
  dua node keputusan.

**1. Potongan kode** (nomor = nomor baris di berkas):

```javascript
35    const hstsSelalu = config.appEnv === 'production' && /^https:\/\//i.test(config.publicUrl || '');
36    app.use((req, res, next) => {
37      res.set('X-Content-Type-Options', 'nosniff');
38      res.set('Referrer-Policy', 'no-referrer');
39      // [RNF-07] HTTPS/TLS — selain itu HSTS dikirim bila permintaan HTTPS menurut Express: koneksi TLS langsung, atau
40      // X-Forwarded-Proto: https dari proxy TEPERCAYA (TRUST_PROXY). Header dari klien langsung diabaikan.
41      // http://localhost (pengembangan) tidak mendapat HSTS agar browser tidak terkunci ke https.
42      if (hstsSelalu || req.secure) res.set('Strict-Transport-Security', HSTS);
43      if (req.path.startsWith('/api/')) {
44        // Hanya origin dari ALLOWED_ORIGINS (bukan '*'); lihat http/cors.js.
45        res.set(corsHeaders(req.get('origin'), config.allowedOrigins));
46        if (req.method === 'OPTIONS') return res.sendStatus(204);
47      }
48      next();
49    });
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 37–38 | set nosniff & Referrer-Policy | proses |
| 2 | 42 | hstsSelalu (production + PUBLIC_URL https)? | **keputusan** |
| 3 | 42 | req.secure (TLS / X-Forwarded-Proto dari proxy tepercaya)? | **keputusan** |
| 4 | 42 | set Strict-Transport-Security | proses |
| 5 | 43 | path diawali /api/? | **keputusan** |
| 6 | 45 | set header CORS | proses |
| 7 | 46 | method OPTIONS? | **keputusan** |
| 8 | 46 | return 204 | proses |
| 9 | 48 | next() | proses |
| 10 | – | Selesai | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1["1. set nosniff & Referrer-Policy"]
  N2{"2. hstsSelalu (production + PUBLIC_URL https)?"}
  N3{"3. req.secure (TLS / X-Forwarded-Proto dari proxy tepercaya)?"}
  N4["4. set Strict-Transport-Security"]
  N5{"5. path diawali /api/?"}
  N6["6. set header CORS"]
  N7{"7. method OPTIONS?"}
  N8["8. return 204"]
  N9["9. next()"]
  N10(["Selesai"])
  S --> N1
  N1 --> N2
  N2 -->|ya| N4
  N2 -->|tidak| N3
  N3 -->|ya| N4
  N3 -->|tidak| N5
  N4 --> N5
  N5 -->|ya| N6
  N5 -->|tidak| N9
  N6 --> N7
  N7 -->|ya| N8
  N7 -->|tidak| N9
  N8 --> N10
  N9 --> N10
```

**2b. Flow graph**

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n9((9))
  n10((10))
  n1 --> n2
  n2 -->|Y| n4
  n2 -->|T| n3
  n3 -->|Y| n4
  n3 -->|T| n5
  n4 --> n5
  n5 -->|Y| n6
  n5 -->|T| n9
  n6 --> n7
  n7 -->|Y| n8
  n7 -->|T| n9
  n8 --> n10
  n9 --> n10
```

Keterangan edge: **Y** = kondisi benar, **T** = kondisi salah.

**3. Cyclomatic Complexity**

- **E = 13**, **N = 10**, node predikat **P = 4** (node 2, 3, 5, 7).
- Cara 1: V(G) = 13 − 10 + 2 = **5**
- Cara 2: V(G) = 4 + 1 = **5**
- Cara 3: 4 region tertutup + 1 region luar = **5**.
- **V(G) = 5.**

**4. Jalur independen**

- **H1:** 1 → 2 → 4 → 5 → 9 → 10
- **H2:** 1 → 2 → 3 → 5 → 9 → 10
- **H3:** 1 → 2 → 3 → 4 → 5 → 6 → 7 → 9 → 10
- **H4:** 1 → 2 → 3 → 5 → 6 → 7 → 8 → 10
- **H5:** 1 → 2 → 4 → 5 → 6 → 7 → 9 → 10

Rank vektor-edge 5 jalur = 5 = V(G); kelimanya layak dan melalui semua 13 edge.

**5. Kasus uji per jalur** (`backend/test/proxy.test.js`, blok "WB F13 …", adaptor Express asli)

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| H1 | production, `PUBLIC_URL=https://…`, GET `/` | HSTS, tanpa CORS | HSTS ada, CORS tidak ada | Lulus | B:proxy "H1: production https, bukan /api/…" |
| H2 | development, http biasa, GET `/` | tanpa HSTS, tanpa CORS | sesuai | Lulus | B:proxy "H2: development tanpa HTTPS…" |
| H3 | development, `TRUST_PROXY=1`, `X-Forwarded-Proto: https`, GET `/api/v1/health` dari origin extension | HSTS + CORS, 200 | sesuai | Lulus | B:proxy "H3: development, proxy tepercaya https…" |
| H4 | development, OPTIONS `/api/v1/auth/login` | 204, tanpa HSTS | sesuai | Lulus | B:proxy "H4: development, OPTIONS /api/…" |
| H5 | production https, GET `/api/v1/health` dari origin extension | HSTS + CORS, 200 | sesuai | Lulus | B:proxy "H5: production https, GET /api/…" |

### F14 — Membuat transaksi Premium: Midtrans Snap Sandbox / simulasi (ditambahkan 1 Desember 2026)

- **Fungsi:** `create` · **Lokasi:** `backend/src/services/paymentService.js:38` (baris 38–79) · **Kebutuhan:** RF-24, RF-25
- Dipilih karena temuan uji manual 1 Des 2026 (T-14, BLACKBOX BB-MID-01): server key **Production** dipakai terhadap
  endpoint Sandbox, Snap menolak, dan halaman pembayaran tidak terbuka. Jalur "Snap gagal" (node 8) belum pernah punya
  tes. Panggilan `midtrans.createTransaction` dianggap satu pernyataan; `try/catch` digambar sebagai keputusan
  "terjadi galat?" (node 6).

**1. Potongan kode** (nomor = nomor baris di berkas):

```javascript
38    async function create(user, body) {
39      const paketId = v.id(body?.paket_id, 'Paket');
40      const plan = await db.get('SELECT * FROM paket_premium WHERE paket_id = ? AND aktif = 1', [paketId]);
41      if (!plan) throw Errors.notFound('Paket');
42      const amount = Math.round(Number(plan.harga));
43      const orderId = `NV-${user.id}-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`.toUpperCase();
45      await db.run(
46        'INSERT INTO transaksi (user_id, paket_id, order_id, jumlah, status_pembayaran, waktu_transaksi) VALUES (?, ?, ?, ?, ?, ?)',
47        [user.id, paketId, orderId, amount, 'menunggu', toSqlDateTime(clock.now())],
48      );
50      let redirectUrl;
51      let token = null;
52      if (midtrans.enabled) {
53        try {
54          const snap = await midtrans.createTransaction({ orderId, amount, itemId: paketId,
58            itemName: `NaraVisi Premium ${plan.nama_paket}`, customer: { nama: user.nama, email: user.email },
60            finishUrl: `${config.publicUrl}/pay/finish` });
62          redirectUrl = snap.redirectUrl;
63          token = snap.token;
64        } catch (err) {
65          await db.run("UPDATE transaksi SET status_pembayaran = 'gagal' WHERE order_id = ?", [orderId]);
66          throw err;
67        }
68      } else {
69        redirectUrl = `${config.publicUrl}/pay/simulate/${orderId}`;
70      }
72      return { order_id: orderId, jumlah: amount, paket: mapPlan(plan), redirect_url: redirectUrl,
77               snap_token: token, mode_pembayaran: mode };
```

(Baris 54–61 dan 72–79 diringkas; baris kosong 44, 49, 71 tidak ditampilkan.)

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 39–40 | validasi `paket_id`, ambil paket aktif | proses |
| 2 | 41 | paket ada? | **keputusan** |
| 3 | 41 | throw 404 `NOT_FOUND` | proses |
| 4 | 42–51 | hitung nominal dari database, buat `order_id`, INSERT transaksi `menunggu` | proses |
| 5 | 52 | `midtrans.enabled` (ada server key)? | **keputusan** |
| 6 | 53–61 | panggil Snap `createTransaction` — terjadi galat? | **keputusan** |
| 7 | 62–63 | simpan `redirect_url` & token Snap | proses |
| 8 | 65–66 | UPDATE transaksi `gagal`, lempar ulang galat (502 `PAYMENT_GATEWAY_ERROR`) | proses |
| 9 | 69 | `redirect_url` halaman SIMULASI | proses |
| 10 | 72–79 | return data pembayaran | proses |
| 11 | – | Selesai | akhir |

**2a. Flowchart**

```mermaid
flowchart TD
  S([Mulai])
  N1["1. validasi paket_id, ambil paket"]
  N2{"2. paket ada?"}
  N3["3. throw 404"]
  N4["4. hitung nominal, INSERT transaksi 'menunggu'"]
  N5{"5. midtrans.enabled?"}
  N6{"6. Snap createTransaction galat?"}
  N7["7. simpan redirect_url & token"]
  N8["8. UPDATE 'gagal', throw 502"]
  N9["9. redirect halaman SIMULASI"]
  N10["10. return data pembayaran"]
  N11(["Selesai"])
  S --> N1
  N1 --> N2
  N2 -->|tidak| N3
  N2 -->|ya| N4
  N3 --> N11
  N4 --> N5
  N5 -->|ya| N6
  N5 -->|tidak| N9
  N6 -->|tidak| N7
  N6 -->|ya| N8
  N7 --> N10
  N8 --> N11
  N9 --> N10
  N10 --> N11
```

**2b. Flow graph**

```mermaid
flowchart TD
  n1((1))
  n2((2))
  n3((3))
  n4((4))
  n5((5))
  n6((6))
  n7((7))
  n8((8))
  n9((9))
  n10((10))
  n11((11))
  n1 --> n2
  n2 -->|T| n3
  n2 -->|Y| n4
  n3 --> n11
  n4 --> n5
  n5 -->|Y| n6
  n5 -->|T| n9
  n6 -->|T| n7
  n6 -->|Y| n8
  n7 --> n10
  n8 --> n11
  n9 --> n10
  n10 --> n11
```

Keterangan edge: **Y** = kondisi benar, **T** = kondisi salah (node 2: Y = paket ada; node 6: Y = terjadi galat).

**3. Cyclomatic Complexity**

- **E = 13**, **N = 11**, node predikat **P = 3** (node 2, 5, 6).
- Cara 1: V(G) = 13 − 11 + 2 = **4**
- Cara 2: V(G) = 3 + 1 = **4**
- Cara 3: 3 region tertutup + 1 region luar = **4**.
- **V(G) = 4.**

**4. Jalur independen**

- **M1:** 1 → 2 → 3 → 11
- **M2:** 1 → 2 → 4 → 5 → 9 → 10 → 11
- **M3:** 1 → 2 → 4 → 5 → 6 → 7 → 10 → 11
- **M4:** 1 → 2 → 4 → 5 → 6 → 8 → 11

Rank vektor-edge 4 jalur = 4 = V(G) (eliminasi Gauss); keempatnya layak dan melalui semua 13 edge.

**5. Kasus uji per jalur** (`backend/test/whitebox-midtrans.test.js`, server uji dengan klien Midtrans asli + HTTP Midtrans palsu)

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| M1 | Sandbox, `paket_id: 9999` | 404; Midtrans tidak dipanggil; tidak ada baris `transaksi` | sesuai | Lulus | B:whitebox-midtrans "M1: paket tidak ada → 404, tidak ada transaksi dibuat" |
| M2 | tanpa server key, paket 1 | 201, `mode_pembayaran` simulasi, `redirect_url` `/pay/simulate/…`, `snap_token` null, transaksi `menunggu` | sesuai | Lulus | B:whitebox-midtrans "M2: mode simulasi (tanpa server key)…" |
| M3 | server key Sandbox, Snap 201 | 201, `mode_pembayaran` sandbox, redirect `https://app.sandbox.midtrans.com/…`, token, transaksi `menunggu` | sesuai | Lulus | B:whitebox-midtrans "M3: Sandbox, Snap 201…" |
| M4 | server key Sandbox, Snap 401 "Access denied… check client or server key" (keadaan saat kunci Production dipakai di Sandbox) | 502 `PAYMENT_GATEWAY_ERROR`, server key tidak ada di respons, transaksi `gagal`, akun tetap Gratis | sesuai | Lulus | B:whitebox-midtrans "M4: Sandbox, Snap 401 (server key Production di Sandbox)…" |

Tes pelengkap di dalam node 6 (`midtransClient.createTransaction`): 401, jaringan putus (`fetch failed`), 201 tanpa
`redirect_url`, dan 500 semuanya menjadi `PAYMENT_GATEWAY_ERROR` 502; Sandbox memanggil
`https://app.sandbox.midtrans.com/snap/v1/transactions` (B:whitebox-midtrans "401 kunci salah lingkungan…",
"jaringan putus / timeout…", "201 tanpa redirect_url…", "500 dari Midtrans…", "Sandbox memakai app.sandbox.midtrans.com…").
Kode aplikasi tidak diubah; semua tes lulus pada percobaan pertama.

### F15 — Rantai AI langsung dari Node: Gemini → cadangan, istirahat di DB, batas waktu total (ditambahkan 5 Desember 2026)

- **Fungsi:** `caption` di `createDirectAiClient` · **Lokasi:** `backend/src/services/ai/directAiClient.js:106` (baris 106–143) · **Kebutuhan:** RF-09, PF-04, PF-13, deploy Vercel
- Di Vercel tidak ada layanan Python; rantai F6 dipindah ke Node. Bedanya dengan F6: status "istirahat" disimpan di
  tabel `istirahat_provider` (dibagi semua instance fungsi), dan ada **batas waktu total** `AI_TIMEOUT_MS` agar
  fungsi tidak melewati 60 detik Vercel Hobby.

**1. Potongan kode** (nomor = nomor baris di berkas):

```javascript
106  async function caption({ imageBase64, mime = 'image/jpeg', lang, context }) {
107    if (!DIRECT_MIMES.has(mime)) {
108      throw new AppError(415, 'IMAGE_UNSUPPORTED', '…Perbarui extension NaraVisi ke versi 1.2.2…');
110    }
111    if (!links.length) throw Errors.aiUnavailable();
112    const started = clock();
113    const deadline = started + timeoutMs;
114    const resting = await restStore.resting();
115    const errors = [];
116    let data = null;
117    let used = null;
118    for (const link of links) {
119      const rest = resting.get(restKey(link));
120      if (rest) {
121        errors.push(new ProviderError('MODEL_BUSY', `Kuota ${link.provider} sedang habis.`, { retryAfter: rest }));
122        continue;
123      }
124      const sisa = deadline - clock();
125      if (sisa < SISA_MIN_MS) {
126        errors.push(new ProviderError('MODEL_TIMEOUT', 'Batas waktu AI habis.'));
127        break;
128      }
129      try {
130        data = await link.describe({ base64: imageBase64, mime, lang, context, timeoutMs: sisa });
131        used = link;
132        break;
133      } catch (err) {
134        if (!(err instanceof ProviderError) || !FALLBACK_CODES.has(err.code)) throw toAppError(err);
135        if (err.code === 'MODEL_BUSY' && err.retryAfter) await restStore.rest(restKey(link), err.retryAfter);
136        console.warn(`Provider ${restKey(link)} gagal (${err.code}); mencoba berikutnya.`);
137        errors.push(err);
138      }
139    }
140    if (!data) {
142      throw toAppError(errors.find((e) => e.code === 'MODEL_BUSY') ?? errors[0] ?? …);
143    }
144    return { text: composeText(data, lang), … };
```

**Pemetaan node → baris kode:**

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 107 | MIME jpeg/png/webp? | **keputusan** |
| 2 | 108 | throw 415 `IMAGE_UNSUPPORTED` | proses |
| 3 | 111 | rantai kosong (tanpa kunci)? | **keputusan** |
| 4 | 111 | throw `AI_UNAVAILABLE` | proses |
| 5 | 112–117 | tenggat = mulai + `AI_TIMEOUT_MS`; baca istirahat dari DB | proses |
| 6 | 118 | masih ada link berikutnya? | **keputusan** |
| 7 | 119–120 | link sedang istirahat (dari DB)? | **keputusan** |
| 8 | 121–122 | catat `MODEL_BUSY`, lanjut | proses |
| 9 | 124–125 | sisa waktu < `SISA_MIN_MS`? | **keputusan** |
| 10 | 126–127 | catat `MODEL_TIMEOUT`, keluar loop | proses |
| 11 | 130 | `describe` berhasil? | **keputusan** |
| 12 | 131–132 | simpan hasil, keluar loop | proses |
| 13 | 134 | galat boleh dialihkan (`FALLBACK_CODES`)? | **keputusan** |
| 14 | 134 | throw (mis. `AI_BLOCKED`) | proses |
| 15 | 135 | `MODEL_BUSY` dengan `retryAfter`? | **keputusan** |
| 16 | 135 | simpan istirahat ke DB (`GREATEST`) | proses |
| 17 | 136–137 | catat galat, link berikutnya | proses |
| 18 | 140 | tidak ada hasil? | **keputusan** |
| 19 | 142 | throw `AI_BUSY` / galat pertama | proses |
| 20 | 144 | return teks | proses |
| 21 | – | Selesai | akhir |

**2. Flow graph**

```mermaid
flowchart TD
  n1((1)) -->|Y| n3((3))
  n1 -->|T| n2((2))
  n2 --> n21((21))
  n3 -->|Y| n4((4))
  n3 -->|T| n5((5))
  n4 --> n21
  n5 --> n6((6))
  n6 -->|Y| n7((7))
  n6 -->|T| n18((18))
  n7 -->|Y| n8((8))
  n7 -->|T| n9((9))
  n8 --> n6
  n9 -->|Y| n10((10))
  n9 -->|T| n11((11))
  n10 --> n18
  n11 -->|Y| n12((12))
  n11 -->|T| n13((13))
  n12 --> n18
  n13 -->|T| n14((14))
  n13 -->|Y| n15((15))
  n14 --> n21
  n15 -->|Y| n16((16))
  n15 -->|T| n17((17))
  n16 --> n17
  n17 --> n6
  n18 -->|Y| n19((19))
  n18 -->|T| n20((20))
  n19 --> n21
  n20 --> n21
```

**3. Cyclomatic Complexity**

- **E = 29**, **N = 21**, node predikat **P = 9** (node 1, 3, 6, 7, 9, 11, 13, 15, 18).
- Cara 1: V(G) = 29 − 21 + 2 = **10**; Cara 2: V(G) = 9 + 1 = **10**.

**4. Jalur independen**

Rank maksimum vektor-edge dari **semua jalur yang layak** = **9** (dihitung dengan eliminasi Gauss atas 53 jalur layak
dengan loop ≤ 3 putaran). Satu arah basis tidak layak: edge 6 → 18 pada **putaran pertama** (keluar loop tanpa mencoba
link mana pun) mustahil karena node 3 sudah memastikan rantai tidak kosong; selain itu node 18 selalu "tidak" setelah
node 12 dan "ya" setelah node 10/loop habis (korelasi data). Sembilan jalur di bawah (rank 9) melalui **29/29 edge**.

- **D1:** 1 → 2 → 21
- **D2:** 1 → 3 → 4 → 21
- **D3:** 1 → 3 → 5 → 6 → 7 → 9 → 11 → 12 → 18 → 20 → 21
- **D4:** 1 → 3 → 5 → 6 → 7 → 9 → 11 → 13 → 14 → 21
- **D5:** 1 → 3 → 5 → 6 → 7 → 9 → 11 → 13 → 15 → 16 → 17 → 6 → 7 → 9 → 11 → 12 → 18 → 20 → 21
- **D6:** 1 → 3 → 5 → 6 → 7 → 8 → 6 → 7 → 9 → 11 → 12 → 18 → 20 → 21
- **D7:** 1 → 3 → 5 → 6 → 7 → 9 → 11 → 13 → 15 → 17 → 6 → 7 → 9 → 11 → 12 → 18 → 20 → 21
- **D8:** 1 → 3 → 5 → 6 → 7 → 9 → 11 → 13 → 15 → 17 → 6 → 7 → 9 → 10 → 18 → 19 → 21
- **D9:** 1 → 3 → 5 → 6 → 7 → 8 → 6 → 7 → 8 → 6 → 18 → 19 → 21
- (tambahan) **D10:** dua link 429 berturut-turut → 6 → 18 → 19 (kombinasi linear D5 & D9, tetap diuji)

**5. Kasus uji per jalur** (`backend/test/aiDirect.test.js`, Gemini tiruan HTTP di `test/support/geminiTiruan.js`)

| Jalur | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes |
|---|---|---|---|---|---|
| D1 | `mime: image/gif` | 415 `IMAGE_UNSUPPORTED` | sesuai | Lulus | "GIF/BMP → 415 …" |
| D2 | tanpa `GEMINI_API_KEY`/OpenRouter/HF | `AI_UNAVAILABLE`; `/health` `tanpa_kunci` | sesuai | Lulus | idem |
| D3 | Gemini menjawab JSON | teks disusun; kunci hanya di header | sesuai | Lulus | "Gemini menjawab JSON terstruktur …" |
| D4 | `finishReason: SAFETY` | `AI_BLOCKED`, model kedua tidak dipanggil | sesuai | Lulus | "filter keamanan → AI_BLOCKED …" |
| D5 | model-a 429 RetryInfo 40 dtk | model-b menjawab; baris `gemini:model-a` di DB, > 35 dtk | sesuai | Lulus | "429 pada model pertama …" (panggilan 1) |
| D6 | klien **baru** (instance lain), DB sama | model-a tidak dipanggil; model-b menjawab | sesuai | Lulus | idem (panggilan 2) |
| D7 | Gemini 503 terus | 1 ulangan lalu OpenRouter; `fallback: true` | sesuai | Lulus | "503 diulang sekali lalu cadangan OpenRouter …" |
| D8 | Gemini lambat 3 dtk, `AI_TIMEOUT_MS` 1,2 dtk | `AI_TIMEOUT` < 2,9 dtk | sesuai | Lulus | "batas waktu total …" |
| D9 | semua model istirahat | `AI_BUSY`, 0 panggilan Gemini | sesuai | Lulus | "kuota harian …" (panggilan 2) |
| D10 | semua model 429 harian | `AI_BUSY`; 2 baris istirahat > 60 dtk | sesuai | Lulus | "kuota harian …" (panggilan 1) |

### F16 — Gerbang persetujuan data: gambar tidak dikirim tanpa "Setuju" (ditambahkan 5 Desember 2026)

- **Fungsi:** awal `requestDescription` + `hanyaPerangkat` · **Lokasi:** `extension/background.js:738` dan `:810` (baris 810–822) · **Kebutuhan:** RNF-13, kebijakan Chrome Web Store (prominent disclosure)

```javascript
738  if ((await bacaPersetujuan())?.status !== 'setuju') return hanyaPerangkat({ src, dataUrl, auto, context }, sender);
     …
810  async function hanyaPerangkat({ src, dataUrl, auto, context }, sender) {
811    if (auto) throw new NvError('CONSENT_REQUIRED', 'Mode otomatis butuh persetujuan pengiriman gambar.');
812    const tts = await getTts();
       …                                   // 813–817: lapis lokal (OCR, benda, QR) + AI di perangkat, tanpa reqId
819    if (perangkat) sederhana = [`${perangkat.sumber}: ${perangkat.teks}`, …QR].filter(Boolean).join(' ');
820    else if (lokal) sederhana = kalimatSederhanaLengkap(lokal, opsi);
821    throw new NvError('CONSENT_REQUIRED', PESAN_TANPA_PERSETUJUAN, { sederhana, pembuka: … });
822  }
```

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 738 | status persetujuan = `setuju`? | **keputusan** |
| 2 | 739– | lanjut ke server (alur lama) | proses |
| 3 | 811 | mode otomatis? | **keputusan** |
| 4 | 811 | throw `CONSENT_REQUIRED` (otomatis) | proses |
| 5 | 812–817 | jalankan lapis lokal & AI di perangkat | proses |
| 6 | 819 | ada hasil AI di perangkat? | **keputusan** |
| 7 | 819 | kalimat dari AI di perangkat (+ QR) | proses |
| 8 | 820 | ada hasil lapis lokal? | **keputusan** |
| 9 | 820 | `kalimatSederhanaLengkap` | proses |
| 10 | 821 | throw `CONSENT_REQUIRED` + `sederhana`/`pembuka` | proses |
| 11 | – | Selesai | akhir |

```mermaid
flowchart TD
  n1((1)) -->|Y| n2((2))
  n1 -->|T| n3((3))
  n2 --> n11((11))
  n3 -->|Y| n4((4))
  n3 -->|T| n5((5))
  n4 --> n11
  n5 --> n6((6))
  n6 -->|Y| n7((7))
  n6 -->|T| n8((8))
  n7 --> n10((10))
  n8 -->|Y| n9((9))
  n8 -->|T| n10
  n9 --> n10
  n10 --> n11
```

- **E = 14**, **N = 11**, **P = 4** (node 1, 3, 6, 8) → V(G) = 14 − 11 + 2 = **5** = 4 + 1.

| Jalur | Urutan | Input | Hasil Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|
| G1 | 1 → 2 → 11 | `status: setuju` | alur server seperti sebelumnya | semua langkah deskripsi E2E (142/142) memakai persetujuan `setuju` | Lulus |
| G2 | 1 → 3 → 4 → 11 | `status: tolak`, pesan `auto: 'page'` langsung ke `requestDescription` | `CONSENT_REQUIRED` tanpa memanggil server | [BELUM DIUJI] langsung: E2E membuktikan `autoDescribePage` berhenti lebih awal (`tanpa-persetujuan`), sehingga baris 811 adalah pertahanan kedua | [BELUM DIUJI] |
| G3 | 1 → 3 → 5 → 6 → 8 → 9 → 10 → 11 | `status: tolak`, detektor lokal tiruan lengkap, AI perangkat tidak ada | dibacakan sekali "Gambar tidak dikirim ke server. Hasil pengenalan di perangkat: Deskripsi sederhana (tanpa AI): …"; AI server tidak dipanggil; kuota & riwayat tetap | sesuai (E2E "Tanpa persetujuan data: …") | Lulus |
| G4 | 1 → 3 → 5 → 6 → 7 → 10 → 11 | `status: tolak`, AI bawaan Chrome / Florence-2 menjawab | kalimat AI di perangkat dengan sumbernya | [BELUM DIUJI] (E2E belum punya tiruan AI di perangkat untuk jalur tanpa persetujuan) | [BELUM DIUJI] |
| G5 | 1 → 3 → 5 → 6 → 8 → 10 → 11 | `status: tolak`, tidak ada yang dikenali | hanya pesan "belum disetujui", tanpa pembuka | [BELUM DIUJI] | [BELUM DIUJI] |

Pembuka Alt+Shift+K (`handleScanCommand`, baris 95–111) diuji E2E: belum memilih → pemberitahuan dibuka (BB-PST-03);
"Hanya fitur di perangkat" → panel tanpa akun (BB-PST-04). Celah G2/G4/G5 dicatat sebagai T-16.

### F17 — Kompres gambar sampai muat batas server (ditambahkan 5 Desember 2026)

- **Fungsi:** `kompresKeBatas` · **Lokasi:** `extension/shared/kompres-gambar.js:24` (baris 24–37) · **Kebutuhan:** RF-09, batas body Vercel 4,5 MB

```javascript
24  export async function kompresKeBatas({ lebar, tinggi, maksByte, encode }) {
25    let { lebar: w, tinggi: h } = ukuranAwal(lebar, tinggi);
26    let terkecil = null;
27    for (;;) {
28      for (const q of MUTU) {
29        const hasil = await encode(w, h, q);
30        if (hasil.size <= maksByte) return hasil;
31        if (!terkecil || hasil.size < terkecil.size) terkecil = hasil;
32      }
33      if (Math.max(w, h) * LANGKAH_SKALA < SISI_MIN) return terkecil;
34      w = Math.max(1, Math.round(w * LANGKAH_SKALA));
35      h = Math.max(1, Math.round(h * LANGKAH_SKALA));
36    }
37  }
```

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 25–26 | ukuran awal (sisi ≤ 1280), `terkecil = null` | proses |
| 2 | 28 | masih ada mutu (0,9/0,8/0,7/0,6)? | **keputusan** |
| 3 | 29 | encode JPEG | proses |
| 4 | 30 | ukuran ≤ batas? | **keputusan** |
| 5 | 30 | return hasil | proses |
| 6 | 31 | lebih kecil dari `terkecil`? | **keputusan** |
| 7 | 31 | `terkecil = hasil` | proses |
| 8 | 33 | sisi × 0,75 < 320 px? | **keputusan** |
| 9 | 33 | return `terkecil` | proses |
| 10 | 34–35 | perkecil 75 % | proses |
| 11 | – | Selesai | akhir |

```mermaid
flowchart TD
  n1((1)) --> n2((2))
  n2 -->|Y| n3((3))
  n2 -->|T| n8((8))
  n3 --> n4((4))
  n4 -->|Y| n5((5))
  n4 -->|T| n6((6))
  n5 --> n11((11))
  n6 -->|Y| n7((7))
  n6 -->|T| n2
  n7 --> n2
  n8 -->|Y| n9((9))
  n8 -->|T| n10((10))
  n9 --> n11
  n10 --> n2
```

- **E = 14**, **N = 11**, **P = 4** (node 2, 4, 6, 8) → V(G) = **5**.

| Jalur | Urutan | Input (encoder tiruan) | Hasil Diharapkan | Hasil Aktual | Status | Nama tes (`e2e/unit/kompres-gambar.test.mjs`) |
|---|---|---|---|---|---|---|
| K1 | 1 → 2 → 3 → 4 → 5 → 11 | 0,5 B/piksel | satu encode mutu 0,9 | sesuai | Lulus | "gambar yang sudah muat …" |
| K2 | 1 → 2 → 3 → 4 → 6 → 7 → 2 → … → 4 → 5 | 3 B/piksel | 0,9 → 0,8 → 0,7 muat | sesuai | Lulus | "terlalu besar …" (bagian 1) |
| K3 | … 2 → 8 → 10 → 2 → 3 → 4 → 5 | 10 B/piksel | keempat mutu gagal → 960 px | sesuai | Lulus | "terlalu besar …" (bagian 2) |
| K4 | … 2 → 8 → 9 → 11 | 10⁶ B/piksel | tidak muat sampai 320 px → terkecil dikembalikan | sesuai | Lulus | "tidak bisa muat sampai 320 px …" |
| K5 | … 4 → 6 → 2 (hasil **tidak** lebih kecil) | ukuran per mutu 5,0/4,0/4,5/6,0 MB (JPEG nyata bisa membesar) | dikembalikan 1280 px mutu 0,8 (terkecil pertama) | sesuai (tes ditambahkan 5 Des 2026; lulus pada percobaan pertama, kode tidak diubah) | Lulus | "ukuran JPEG tidak selalu mengecil …" |

### F18 — Handler fungsi Vercel: cold start, 503 yang aman, bangun ulang (ditambahkan 5 Desember 2026)

- **Fungsi:** `createHandler` → `handler` + `galatAwal` · **Lokasi:** `backend/api/index.js:32` dan `:43` (baris 32–65) · **Kebutuhan:** deploy Vercel, RNF-13 (tidak membocorkan konfigurasi)

```javascript
32  function galatAwal(err) {
33    if (err instanceof SchemaNotReadyError) return { code: 'DB_BELUM_DIMIGRASI', … };
36    if (err instanceof ConfigError) return { code: 'KONFIGURASI_BELUM_LENGKAP', … };
39    return { code: 'SERVER_BELUM_SIAP', … };
40  }
45  return async function handler(req, res) {
46    aplikasi ??= bangun(env).catch((err) => { aplikasi = null; throw err; });
50    let app;
51    try {
52      app = await aplikasi;
53    } catch (err) {
55      console.error(`NaraVisi belum siap: ${err.name}: ${err.message}`);
56      res.statusCode = 503;  …  res.end(JSON.stringify({ error: galatAwal(err) }));
61      return;
62    }
63    app(req, res);
64  };
```

| Node | Baris | Isi | Jenis |
|---|---|---|---|
| 1 | 46 | `aplikasi` belum ada (cold start / gagal sebelumnya)? | **keputusan** |
| 2 | 46 | `bangun(env)`: config, DB, cek skema, AI | proses |
| 3 | 52 | `await aplikasi` berhasil? | **keputusan** |
| 4 | 33 | skema belum dimigrasi? | **keputusan** |
| 5 | 34 | `DB_BELUM_DIMIGRASI` | proses |
| 6 | 36 | galat konfigurasi? | **keputusan** |
| 7 | 37 | `KONFIGURASI_BELUM_LENGKAP` | proses |
| 8 | 39 | `SERVER_BELUM_SIAP` | proses |
| 9 | 55–61 | log server; jawab 503 JSON `no-store` | proses |
| 10 | 63 | teruskan ke aplikasi Express | proses |
| 11 | – | Selesai | akhir |

```mermaid
flowchart TD
  n1((1)) -->|Y| n2((2))
  n1 -->|T| n3((3))
  n2 --> n3
  n3 -->|Y| n10((10))
  n3 -->|T| n4((4))
  n4 -->|Y| n5((5))
  n4 -->|T| n6((6))
  n6 -->|Y| n7((7))
  n6 -->|T| n8((8))
  n5 --> n9((9))
  n7 --> n9
  n8 --> n9
  n9 --> n11((11))
  n10 --> n11
```

- **E = 14**, **N = 11**, **P = 4** (node 1, 3, 4, 6) → V(G) = **5**.

| Jalur | Urutan | Input | Hasil Diharapkan | Hasil Aktual | Status | Nama tes (`backend/test/vercel.test.js`) |
|---|---|---|---|---|---|---|
| V1 | 1 → 2 → 3 → 10 → 11 | DB sudah `db:migrate`, permintaan pertama | 200 `/health` mode direct | sesuai | Lulus | "npm run db:migrate (sekali) → dua instance fungsi siap …" |
| V2 | 1 → 3 → 10 → 11 | permintaan berikutnya di instance yang sama | aplikasi dipakai ulang | sesuai | Lulus | idem + "deskripsi lewat Gemini tiruan …" |
| V3 | 1 → 2 → 3 → 4 → 5 → 9 → 11 | DB kosong | 503 `DB_BELUM_DIMIGRASI`, tidak ada tabel dibuat | sesuai | Lulus | "skema belum dimigrasi → 503 …" |
| V4 | 1 → 2 → 3 → 4 → 6 → 7 → 9 → 11 | production, `JWT_SECRET` pendek | 503 `KONFIGURASI_BELUM_LENGKAP`; nama/nilai variabel tidak ada di respons | sesuai | Lulus | "konfigurasi production tidak lengkap → 503 …" |
| V5 | 1 → 2 → 3 → 4 → 6 → 8 → 9 → 11, lalu V3 | folder induk SQLite adalah berkas biasa; lalu berkas dihapus | 503 `SERVER_BELUM_SIAP` tanpa path, `no-store`; permintaan kedua membangun ulang → `DB_BELUM_DIMIGRASI` | sesuai (tes ditambahkan 5 Des 2026; lulus pada percobaan pertama, kode tidak diubah) | Lulus | "galat lain saat cold start → 503 SERVER_BELUM_SIAP …" |

## 5. Code coverage

### 5.0c Pembaruan 5 Desember 2026 (1.2.2: Vercel, persetujuan data)

Dijalankan 5 Desember 2026 setelah tes F17 K5 & F18 V5 ditambahkan. Log agen:
`backend-bagianD-coverage.log`, `ext-unit-bagianD-coverage.log` (folder bukti sesi agen; ringkasan di bawah).

| Suite | Tes | Statement % | Branch % | Function % |
|---|---|---|---|---|
| Backend (`backend/test`) | **322/322** lulus | **93.95** | **87.25** | **93.78** |
| Logika extension (`e2e/unit`) | **125/125** lulus | **94.19** | **88.23** | **91.89** |
| E2E (Chromium + extension asli) | **142/142** skenario lulus (sebelum Bagian D; Bagian D tidak mengubah kode extension) | – | – | – |

Persentase backend turun dibanding 5.0b karena berkas baru ikut diukur (skrip `scripts/*.js` dan `db/index.js` jalur
MySQL yang hanya berjalan di server sungguhan).

| Modul baru / berubah | Statement % | Branch % | Function % | Baris belum tercakup |
|---|---|---|---|---|
| `backend/api/index.js` (F18) | **100.00** | 93.33 | 100.00 | – |
| `backend/src/services/ai/directAiClient.js` (F15) | 97.09 | 89.86 | 100.00 | 37-39, 46-47 (pesan log pembantu) |
| `backend/src/lib/descriptionCache.js` (cache di DB) | 100.00 | 94.87 | 100.00 | – |
| `backend/src/lib/rateLimit.js` (batas login di DB) | 95.65 | 91.67 | 100.00 | 24-25 |
| `backend/src/services/aiFactory.js` | 93.33 | 66.67 | 100.00 | 14 |
| `backend/src/db/index.js` | 62.40 | 87.80 | 81.82 | 117-172, 201-209, 224-253 (jalur MySQL/TiDB; dibuktikan saat DP-25 [BELUM DIUJI]) |
| `extension/shared/kompres-gambar.js` (F17) | **100.00** | **100.00** | 100.00 | – |

F16 (`background.js`) tidak terukur coverage karena berjalan di service worker; dibuktikan lewat E2E.

### 5.0b Pembaruan 1 Desember 2026 sore (setelah perbaikan proxy, tes F14, uji online)

Semua suite dijalankan ulang 1 Desember 2026 sore. Log: `LAMPIRAN/backend-test-coverage.log`,
`LAMPIRAN/coverage-backend.txt`, `LAMPIRAN/extension-unit.log`, `LAMPIRAN/coverage-extension-unit.txt`,
`LAMPIRAN/ai-service-pytest.log`, `LAMPIRAN/ai-service-coverage-trace.txt`, `LAMPIRAN/e2e.log`.

| Suite | Tes | Statement % | Branch % | Function % |
|---|---|---|---|---|
| Backend (`backend/test`) | **283/283** lulus | **94.71** | **91.78** | **94.91** |
| Logika extension (`e2e/unit`) | **107/107** lulus | **94.58** | **90.78** | **91.35** |
| ai-service (`trace`, baris saja) | **170/170** + 22 subtes lulus | `service.py` 97, `kuota.py` 97, `gemini.py` 92, `config.py` 98, `cloud.py` 85, `main.py` 85 | tidak tersedia | tidak tersedia |
| E2E (Chromium + extension asli) | **138/138** skenario lulus, axe-core 16× | – | – | – |

Modul yang berubah sejak 5.0a:

| Modul | Statement % | Branch % | Function % | Baris belum tercakup |
|---|---|---|---|---|
| `backend/src/app.js` (F13 HSTS) | 90.63 | 94.44 | 55.56 | 80, 85-92 (Dashboard Admin statis, diuji E2E) |
| `backend/src/config.js` (`TRUST_PROXY`) | 97.96 | 98.06 | 100.00 | 149-150, 152-153 |
| `backend/src/services/accountService.js` (F1 revisi) | 98.92 | 92.94 | 100.00 | 163-164 |
| `backend/src/services/midtransClient.js` (tes F14) | **100.00** (sebelumnya 97.78) | **87.88** (sebelumnya 78.57) | 85.71 | – |
| `backend/src/services/paymentService.js` (tes F14) | 100.00 | 92.19 | 100.00 | – |
| `extension/shared/config.js` (daftar domain ngrok) | 86.57 | 88.00 | 75.00 | fungsi yang memakai `chrome.*`, diuji E2E |

Uji online nyata (bukan coverage): uji asap server ngrok 1 Des 2026 10.33 WITA semua lulus, termasuk jalur F13 (HSTS)
dan F1 revisi (429 pada percobaan ke-11) di balik proxy sungguhan (BLACKBOX DP-21..DP-23).

### 5.0a Pembaruan 1 Desember 2026 (tahan kuota habis & cache)

Diukur ulang 1 Desember 2026 setelah commit `9a49f50` (F6 revisi, F11). Log: `LAMPIRAN/backend-test-coverage.log`,
`LAMPIRAN/coverage-backend.txt`, `LAMPIRAN/extension-unit.log`, `LAMPIRAN/coverage-extension-unit.txt`,
`LAMPIRAN/ai-service-pytest.log`, `LAMPIRAN/ai-service-coverage-trace.txt`.

| Suite | Tes | Statement % | Branch % | Function % |
|---|---|---|---|---|
| Backend (`backend/test`) | 262/262 lulus | **94.47** | **91.26** | **94.53** |
| Logika extension (`e2e/unit`) | 100/100 lulus | **94.53** | **90.74** | **91.26** |
| ai-service (`trace`, baris saja) | 170/170 + 22 subtes lulus (setelah Langkah 2b) | `service.py` 97, `kuota.py` 97, `gemini.py` 92, `cloud.py` 85, `config.py` 98 | tidak tersedia | tidak tersedia |

Modul yang berubah 1 Desember 2026:

| Modul | Statement % | Branch % | Function % | Baris belum tercakup |
|---|---|---|---|---|
| `backend/src/lib/descriptionCache.js` (baru) | 100.00 | 100.00 | 100.00 | – |
| `backend/src/services/descriptionService.js` | 100.00 | 98.25 | 100.00 | – |
| `backend/src/app.js` | 90.00 | 78.57 | 55.56 | 74, 79-86 (Dashboard Admin statis, diuji E2E) |
| `backend/src/config.js` | 97.93 | 98.00 | 100.00 | 146-147, 149-150 |
| `backend/src/container.js` | 100.00 | 40.00 | 100.00 | – (cabang `?? 0` / `?? 1440` hanya dipakai bila config dibuat tanpa `loadConfig`) |
| `backend/src/http/routes.js` | 100.00 | 97.78 | 97.22 | – |
| `ai-service/app/kuota.py` (baru) | 97 (baris) | – | – | 30-31 (tanpa basis data zona waktu `tzdata`) |
| `ai-service/app/service.py` | 97 (baris) | – | – | kelas BLIP asli |
| `ai-service/app/gemini.py` (mode teks Gemma) | 92 (baris) | – | – | klien google-genai asli (162-164), 286-288 & 292 (`_parse_text`: validasi cadangan setelah `parse_structured` yang sudah menyaring) |

`extension/background.js` & `content/content.js` (pesan "Layanan AI sedang penuh…") tidak diukur coverage karena
berjalan di service worker / content script; perubahan itu diuji E2E (BB-KUO-12).

### 5.0 Pembaruan 30 November 2026 (pasca perbaikan bug & deploy)

Diukur ulang 30 November 2026 setelah tes B-01..B-03, deploy, ngrok, ringkasan Admin, F8/F9, lalu sekali lagi setelah
perubahan Render (F8 dianalisis ulang, F10, `backend/test/render.test.js`). Log: `LAMPIRAN/backend-test-coverage.log`,
`LAMPIRAN/extension-unit.log` (keduanya dari jalan ulang terakhir hari ini).
Tabel 5.1–5.3 di bawahnya adalah hasil 29 November 2026 dan dipertahankan sebagai riwayat.

| Suite | Tes | Statement % | Branch % | Function % |
|---|---|---|---|---|
| Backend (`backend/test`) | 242/242 lulus | **94.32** | **91.10** | **94.36** |
| Logika extension (`e2e/unit`) | 95/95 lulus | **94.47** | **90.66** | **91.18** |
| ai-service | 124/124 + 22 subtes lulus | ≈ 90% baris (kode ai-service tidak diubah sejak 29 Nov; lihat 5.3) | – | – |

Backend per modul (30 Nov 2026):

| Modul | Statement % | Branch % | Function % | Baris belum tercakup |
|---|---|---|---|---|
| `scripts/seed-penguji.js` | 100.00 | 33.33 | 100.00 | – |
| `src/app.js` | 89.53 | 66.67 | 55.56 | 70, 75-82 |
| `src/config.js` | 97.77 | 97.87 | 100.00 | 135-136, 138-139 |
| `src/container.js` | 100.00 | 66.67 | 100.00 | – |
| `src/db/index.js` | 62.55 | 83.33 | 90.00 | 49-50, 56-57, 116-170, 199-207, 211-230 |
| `src/db/migrate.js` | 91.75 | 79.31 | 87.50 | 26-30, 44-46 |
| `src/db/seed.js` | 100.00 | 71.43 | 100.00 | – |
| `src/http/cors.js` | 100.00 | 100.00 | 100.00 | – |
| `src/http/dispatch.js` | 100.00 | 92.31 | 100.00 | – |
| `src/http/nodeServer.js` | 96.67 | 96.00 | 100.00 | 56, 79-81 |
| `src/http/pages.js` | 98.13 | 80.00 | 77.78 | 106-107 |
| `src/http/routes.js` | 100.00 | 100.00 | 97.22 | – |
| `src/lib/errors.js` | 96.69 | 100.00 | 93.33 | 110-113 |
| `src/lib/image.js` | 100.00 | 95.92 | 100.00 | – |
| `src/lib/jwt.js` | 92.59 | 77.78 | 100.00 | 36-37, 46-47 |
| `src/lib/password.js` | 100.00 | 87.50 | 100.00 | – |
| `src/lib/rateLimit.js` | 97.22 | 93.33 | 100.00 | 14 |
| `src/lib/time.js` | 94.59 | 88.89 | 80.00 | 36-37 |
| `src/lib/validate.js` | 97.44 | 96.36 | 100.00 | 58-59 |
| `src/server.js` | 46.30 | 14.29 | 0.00 | 24-30, 32-36, 38-54 |
| `src/services/accountService.js` | 98.82 | 92.86 | 100.00 | 147-148 |
| `src/services/adminService.js` | 100.00 | 89.19 | 100.00 | – |
| `src/services/aiClient.js` | 95.29 | 86.36 | 100.00 | 35-36, 77-78 |
| `src/services/descriptionService.js` | 100.00 | 97.73 | 100.00 | – |
| `src/services/historyService.js` | 100.00 | 75.00 | 100.00 | – |
| `src/services/midtransClient.js` | 97.78 | 78.57 | 85.71 | 28-29 |
| `src/services/paymentService.js` | 100.00 | 92.06 | 100.00 | – |
| `src/services/quotaService.js` | 100.00 | 100.00 | 100.00 | – |
| `src/services/reportService.js` | 100.00 | 97.30 | 100.00 | – |
| `src/services/settingsService.js` | 94.12 | 94.12 | 100.00 | 52-58 |
| `src/services/subscriptionService.js` | 100.00 | 100.00 | 100.00 | – |

| Modul extension (`extension/shared/`) | Statement % | Branch % | Function % | Baris belum tercakup |
|---|---|---|---|---|
| `extension/shared/config.js` | 85.79 | 87.39 | 73.53 | 59-60, 63-64, 68-70, 73-74, 95-96, 112-113, 124-125, 141-150, 204-205, 215-216, 223-224, 340-345, 368-371, 375-379, 382-389, 393-394 |
| `extension/shared/deskripsi-ai.js` | 98.43 | 87.50 | 100.00 | 83-84 |
| `extension/shared/deteksi.js` | 100.00 | 95.92 | 100.00 | – |
| `extension/shared/lapis-lokal.js` | 100.00 | 95.59 | 100.00 | – |
| `extension/shared/ocr.js` | 100.00 | 81.97 | 100.00 | – |
| `extension/shared/orientasi.js` | 100.00 | 100.00 | 100.00 | – |
| `extension/shared/paket-model.js` | 100.00 | 100.00 | 100.00 | – |
| `extension/shared/qr.js` | 100.00 | 91.30 | 100.00 | – |
| `extension/shared/warna.js` | 100.00 | 96.55 | 100.00 | – |

Catatan:
- `extension/shared/config.js` kini ikut diukur karena tes unit baru (`api-config`, `whitebox-server`) mengimpornya; bagian
  yang belum tercakup (sesi, `refreshProfile`, pembaca pesan bawaan) bergantung pada `chrome.*` sungguhan dan diuji lewat E2E.
  Inilah sebab total extension turun dari 99.69% ke 94.21%: bukan karena tes lama hilang, tetapi berkas baru masuk hitungan.
  Setelah tes Render (F10, BB-RND-xx) `config.js` naik ke 85.79% / 87.39% / 73.53%. Baris 204–205, 215–216, 223–224
  adalah `catch` saat `chrome.storage` gagal (pencatatan kontak terakhir), yang tidak bisa dipicu dengan storage tiruan.
- `src/db/index.js` tetap rendah: driver MySQL (pool, TLS, pembuatan database) tidak dijalankan tes otomatis (SQLite);
  logika murninya (`mysqlConnectionOptions`, `mysqlSchemaStatements`, `ensureMysqlSchema`) diuji di `deploy.test.js`.
  Koneksi TLS sungguhan ke TiDB Cloud = DP-04/DP-06 di dokumen Black Box [BELUM DIUJI].


Diukur 29 November 2026, apa adanya (tidak dibulatkan ulang). Log lengkap: `LAMPIRAN/backend-test-coverage.log`,
`LAMPIRAN/extension-unit.log`, `LAMPIRAN/ai-service-coverage-trace.txt`.

### 5.1 Backend — `node --test --experimental-test-coverage` (192 tes, 192 lulus)

Perintah: `cd backend && node --test --experimental-test-coverage "test/**/*.test.js"`.

| Modul | Statement (baris) % | Branch % | Function % | Baris belum tercakup |
|---|---|---|---|---|
| `src/app.js` | 89.53 | 66.67 | 55.56 | 70, 75–82 |
| `src/config.js` | 93.44 | 85.19 | 100.00 | 11, 13–15, 82–83, 85–86 |
| `src/container.js` | 100.00 | 66.67 | 100.00 | – |
| `src/db/index.js` | 55.81 | 76.19 | 78.57 | 49–50, 56–57, 97–157, 160–168, 171–172 |
| `src/db/migrate.js` | 88.37 | 81.82 | 75.00 | 23–27 |
| `src/db/seed.js` | 100.00 | 60.00 | 100.00 | – |
| `src/http/cors.js` | 100.00 | 100.00 | 100.00 | – |
| `src/http/dispatch.js` | 100.00 | 92.31 | 100.00 | – |
| `src/http/nodeServer.js` | 96.67 | 95.83 | 100.00 | 56, 79–81 |
| `src/http/pages.js` | 97.80 | 78.57 | 75.00 | 90–91 |
| `src/http/routes.js` | 100.00 | 100.00 | 97.06 | – |
| `src/lib/errors.js` | 96.69 | 100.00 | 93.33 | 110–113 |
| `src/lib/image.js` | 100.00 | 95.92 | 100.00 | – |
| `src/lib/jwt.js` | 92.59 | 77.78 | 100.00 | 36–37, 46–47 |
| `src/lib/password.js` | 100.00 | 87.50 | 100.00 | – |
| `src/lib/rateLimit.js` | 97.22 | 93.33 | 100.00 | 14 |
| `src/lib/time.js` | 94.59 | 88.89 | 80.00 | 36–37 |
| `src/lib/validate.js` | 97.44 | 96.36 | 100.00 | 58–59 |
| `src/server.js` | 55.00 | 25.00 | 0.00 | 23–40 |
| `src/services/accountService.js` | 98.82 | 92.86 | 100.00 | 147–148 |
| `src/services/adminService.js` | 100.00 | 88.14 | 100.00 | – |
| `src/services/aiClient.js` | 95.29 | 86.36 | 100.00 | 35–36, 77–78 |
| `src/services/descriptionService.js` | 100.00 | 97.73 | 100.00 | – |
| `src/services/historyService.js` | 100.00 | 75.00 | 100.00 | – |
| `src/services/midtransClient.js` | 97.78 | 78.57 | 85.71 | 28–29 |
| `src/services/paymentService.js` | 100.00 | 92.06 | 100.00 | – |
| `src/services/quotaService.js` | 100.00 | 100.00 | 100.00 | – |
| `src/services/reportService.js` | 100.00 | 97.30 | 100.00 | – |
| `src/services/settingsService.js` | 94.12 | 94.12 | 100.00 | 52–58 |
| `src/services/subscriptionService.js` | 100.00 | 100.00 | 100.00 | – |
| **Semua berkas** | **94.49** | **90.64** | **93.50** | |

Perubahan karena tes baru (sebelum → sesudah, jalan pertama hari ini 141 tes vs. sekarang 192 tes): total statement
94.20 → **94.49**, branch 89.52 → **90.64**; `quotaService.js` statement 90.36 → **100**, branch 92.59 → **100**;
`paymentService.js` branch 87.50 → **92.06**; `image.js` branch 93.18 → **95.92**; `accountService.js` branch
91.25 → **92.86**. Function % tidak berubah (93.50).

Penjelasan bagian yang rendah:
- `db/index.js` 55.81%: baris 97–157 adalah driver **MySQL**; tes otomatis memakai SQLite di memori. MySQL diuji
  manual (PANDUAN_UJI_MANUAL M-06).
- `server.js` 55% / fungsi 0%: titik masuk proses (`listen`, sinyal). Tes memakai `createNodeServer` langsung.
- `app.js` fungsi 55.56%: adapter Express yang tidak dipakai tes (tes memakai server `node:http`).

### 5.2 Logika extension — `node --test --experimental-test-coverage unit/` (52 tes, 52 lulus)

| Modul (`extension/shared/`) | Statement % | Branch % | Function % | Baris belum tercakup |
|---|---|---|---|---|
| `deskripsi-ai.js` | 98.43 | 87.50 | 100.00 | 83–84 |
| `deteksi.js` | 100.00 | 95.92 | 100.00 | – |
| `lapis-lokal.js` | 100.00 | 95.59 | 100.00 | – |
| `ocr.js` | 100.00 | 81.97 | 100.00 | – |
| `orientasi.js` | 100.00 | 100.00 | 100.00 | – |
| `paket-model.js` | 100.00 | 100.00 | 100.00 | – |
| `qr.js` | 100.00 | 91.30 | 100.00 | – |
| `warna.js` | 100.00 | 96.55 | 100.00 | – |
| **Semua berkas** | **99.69** | **91.76** | **100.00** | |

Berkas extension yang berjalan di peramban (`background.js`, `content/content.js`, `offscreen/*`, `pages/*`) **tidak
diukur coverage-nya**: berkas itu diuji lewat E2E Playwright (131/131 lulus), dan pengukuran coverage V8 di dalam
extension Chromium belum disiapkan di proyek ini.

### 5.3 ai-service — modul `trace` bawaan Python (121 tes + 22 subtes, semua lulus)

**pytest-cov dan coverage.py tidak terpasang** di `ai-service/.venv`, sehingga dipakai modul `trace` dari pustaka
standar Python (perintah: `.venv\Scripts\python -m trace --count --summary --missing --module pytest -q`). `trace` hanya
mengukur **baris**; branch dan function coverage **tidak tersedia** dengan alat ini.

| Modul | Baris dapat dieksekusi | Statement (baris) % | Branch % | Function % |
|---|---|---|---|---|
| `app/cloud.py` | 110 | 85 | tidak tersedia | tidak tersedia |
| `app/config.py` | 147 | 97 | tidak tersedia | tidak tersedia |
| `app/gemini.py` | 163 | 92 | tidak tersedia | tidak tersedia |
| `app/image_utils.py` | 47 | 95 | tidak tersedia | tidak tersedia |
| `app/main.py` | 181 | 85 | tidak tersedia | tidak tersedia |
| `app/prompts.py` | 58 | 98 | tidak tersedia | tidak tersedia |
| `app/providers.py` | 93 | 67 | tidak tersedia | tidak tersedia |
| `app/service.py` | 223 | 96 | tidak tersedia | tidak tersedia |
| `eval/annotate.py` | 207 | 83 | tidak tersedia | tidak tersedia |
| `eval/collect.py` | 322 | 89 | tidak tersedia | tidak tersedia |
| `eval/common.py` | 94 | 92 | tidak tersedia | tidak tersedia |
| `eval/make_fewshot.py` | 87 | 74 | tidak tersedia | tidak tersedia |
| `eval/metrics.py` | 135 | 94 | tidak tersedia | tidak tersedia |
| `eval/run_eval.py` | 270 | 82 | tidak tersedia | tidak tersedia |

Rata-rata tertimbang folder `app/` ≈ 90% baris (dihitung dari persen per modul yang sudah dibulatkan `trace`, jadi
perkiraan). `providers.py` 67% karena kelas BLIP & MarianMT asli (memuat model ±1 GB) tidak dijalankan di tes unit.
Untuk branch coverage, pasang `pytest-cov` (`pip install pytest-cov`, lalu `pytest --cov=app --cov-branch`).

## 6. Temuan selama pengujian

| # | Temuan | Jenis | Tindakan |
|---|---|---|---|
| T-01 | `image.js` baris 60 (`buffer.length === 0` → IMAGE_INVALID) **tidak pernah bisa dicapai**: setiap base64 yang lolos pemeriksaan baris 55 (tidak kosong, kelipatan 4, maks. dua `=`) selalu menghasilkan ≥ 1 byte. | Kode pertahanan (defensif), bukan bug | Tidak diubah (perilaku tetap). Dicatat sebagai jalur F2-J9 infeasible. Branch coverage `image.js` tetap 95.92% karena cabang ini. |
| T-02 | `CaptionRouter.describe` punya dua jalur dasar yang tidak bisa dicapai karena loop (F6-J9, J10). | Sifat struktur loop | Tidak perlu tindakan; semua edge tetap dilalui jalur lain. |
| T-03 | Cabang `quotaService.js` baris 52–59 (balapan saat INSERT kuota & galat basis data) **sebelumnya tidak punya tes**. | Celah tes | Ditambah tes F3-J4, J5 → coverage modul 100%. |
| T-04 | Notifikasi Midtrans dengan status yang tidak dikenal (mis. `authorize`, `refund`) belum diuji. | Celah tes | Ditambah tes F4-J5, J8: dijawab "diterima, diabaikan", status transaksi tidak berubah (sesuai desain). |
| T-05 | Fungsi pengurutan gambar & pengisian `alt` di `content/content.js` berada di dalam closure content script sehingga tidak bisa diimpor tes unit tanpa mengubah kode. | Keterbatasan uji | Tidak diubah; diuji black box lewat E2E ("layout grid dengan order CSS → urutan visual…", "setelah dideskripsikan: alt asli bermakna tidak ditimpa…"). |

| T-06 | (30 Nov 2026) **Bug B-01**: `loadConfig(env)` membaca angka dari `process.env`, bukan argumen `env` (mis. `MYSQL_PORT=4000` TiDB terbaca 3306). | **Bug** | Diperbaiki (commit `fix(backend)` 30352c7); tes `backend/test/config.test.js` gagal 0/2 di kode lama, lulus 2/2. |
| T-07 | (30 Nov 2026) **Bug B-02**: alamat server tanpa `/api/v1` di Pengaturan disimpan apa adanya → semua permintaan 404. | **Bug** | Diperbaiki (113dace); `normalisasiApiBase` + tes unit & langkah E2E. |
| T-08 | (30 Nov 2026) **Bug B-03**: jawaban 2xx bukan JSON (halaman peringatan ngrok, portal Wi-Fi) dikembalikan `null` → TypeError tanpa pesan. | **Bug** | Diperbaiki (c142493); `BAD_RESPONSE` dengan pesan yang dibacakan. |
| T-09 | Jalur F8-J6/J7 (`redirected` tanpa url / url tidak sah) dan F9-J8/J10 (base64 non-PEM, berkas CA kosong) belum dicakup tes deploy. | Celah tes | Ditambah `e2e/unit/whitebox-server.test.mjs` dan `backend/test/whitebox-deploy.test.js`; semua lulus tanpa mengubah kode. |
| T-10 | (30 Nov 2026, saat pindah ke Render) F8 versi lama (V(G) = 7) tidak punya jalur untuk **jawaban 200 bukan-JSON dari penyedia hosting**. Halaman HTML "loading" Render saat server bangun jatuh ke B-03 ("…bukan server NaraVisi"), tanpa menunggu atau mengulang. Selain itu, permintaan berat ke server tidur bisa berakhir `TIMEOUT`, yang sengaja tidak diulang. | **Celah desain** (interaksi dengan perbaikan B-03) | Diperbaiki (commit `f962bcb`): node 5–6 baru di F8 (khusus `*.onrender.com`/`*.hf.space`), F10 dengan jeda bertahap ±90 dtk, dan `/health` lebih dulu sebelum `POST /descriptions` bila kontak terakhir > 10 menit. B-03 tetap untuk domain lain (F8-J10). |

| T-11 | (1 Des 2026) Analisis F6 lama tidak punya jalur untuk **kuota habis berulang**: setiap permintaan tetap memanggil Gemini dulu walau Gemini baru saja menjawab 429, sehingga satu kuota per menit habis untuk galat dan pengguna menunggu dua kali. Selain itu, Gemini 504 diulang sekali dulu (waktu tunggu ganda), dan bila Gemini 504 lalu OpenRouter 429, kode lama melempar galat pertama (MODEL_TIMEOUT) sehingga extension tidak tahu bahwa penyebabnya kuota penuh. | Celah desain (bukan bug fungsional) | Diperbaiki di `9a49f50`: node 7–8 (lewati provider yang istirahat), 13–14 (istirahatkan sesuai `retryDelay`/kuota harian/60 dtk), 18–19 (utamakan `MODEL_BUSY`); 504 → `MODEL_TIMEOUT` tanpa ulang. Tes F6 revisi J8–J10 + BB-KUO-01..07. |

| T-12 | (1 Des 2026) Uji nyata `gemma-4-31b-it` (1 permintaan, mode teks, gambar infografis) tidak menjawab dalam 60 dtk (`MODEL_TIMEOUT`). Dukungan input gambar Gemma 4 lewat Gemini API **belum terbukti**. | Keterbatasan layanan luar | Gemma tidak dimasukkan ke `GEMINI_MODELS` yang disarankan; kode mode teks tetap ada dan diuji dengan klien palsu (F12 G4). |

| T-13 | (1 Des 2026, uji asap **nyata** Back4app 09.35 WITA, dilaporkan pemilik proyek) **(a)** tanpa header HSTS; **(b)** login salah berulang selalu 401, tidak pernah 429. Penyebab: HSTS hanya dikirim bila `X-Forwarded-Proto` = https, dan batas login hanya per (email, `req.ip`). Di balik proxy berlapis, `req.ip` dengan `TRUST_PROXY=1` adalah IP hop dalam yang dapat berganti tiap permintaan, dan hop dalam dapat meneruskan `X-Forwarded-Proto: http`. Proxy tiruan berlapis mereproduksi keduanya (`LAMPIRAN/uji-online/uji-asap-proxy-berlapis-2026-12-01.txt`). | **Bug** (deploy di balik proxy) | Diperbaiki: HSTS selalu di production dengan `PUBLIC_URL` https (F13), batas kedua per akun ter-hash (F1 revisi), `TRUST_PROXY` bawaan production 1 hop. Tes `backend/test/proxy.test.js`; uji ulang online di server ngrok 1 Des 2026 10.33 WITA **lulus** (DP-21 HSTS ada, DP-22 429 pada percobaan ke-11). |

| T-14 | (1 Des 2026, uji manual pemilik proyek) Snap Midtrans tidak terbuka: server key **Production** dipakai, padahal server memakai endpoint Sandbox (`MIDTRANS_IS_PRODUCTION=false`). Jalur F14 M4 (Snap menolak) belum pernah punya tes. | Kesalahan konfigurasi + celah tes | Kunci diganti ke Sandbox → Snap terbuka Rp15.000 (BLACKBOX BB-MID-02). Ditambah `backend/test/whitebox-midtrans.test.js` (F14 M1–M4 + 5 tes `createTransaction`); terbukti server menandai transaksi `gagal`, menjawab 502, tidak membocorkan kunci, akun tetap Gratis. Kode tidak diubah. Saran: peringatan saat start bila awalan kunci tidak cocok dengan mode (perlu dicek dulu apakah semua kunci Sandbox berawalan `SB-`). |

| T-15 | (1 Des 2026, uji manual) Jenis suara baru berlaku setelah tombol **Simpan** diklik; tanpa Simpan suara tetap default. | Kegunaan (sesuai rancangan, bukan bug) | Tidak diubah. **Rekomendasi:** simpan otomatis saat jenis suara dipilih, lalu bacakan "Pengaturan disimpan". |
| T-16 | (5 Des 2026) F16 G2, G4, G5 **belum punya tes langsung**: mode otomatis yang sampai ke `requestDescription` tanpa persetujuan (dijaga lebih dulu oleh `autoDescribePage`, terbukti E2E), hasil AI di perangkat tanpa persetujuan, dan tidak ada yang dikenali. | Celah tes | Belum ditambah (perlu tiruan AI di perangkat di E2E). Ditandai [BELUM DIUJI]; disarankan langkah E2E tambahan. |
| T-17 | (5 Des 2026) **Chrome Web Store menolak 1.2.1** (kode yang di-host jarak jauh, BLACKBOX TB-08). Penyebab di luar jalur F1–F14: bundel Tesseract.js & Transformers.js memuat alamat bawaan cdn.jsdelivr.net. | Kepatuhan toko (bukan logika aplikasi) | Diperbaiki commit `6290c28` (tambalan vendor + audit di setiap build + E2E CDN diblokir). Jalur baru Vercel & persetujuan dianalisis sebagai F15–F18. |

Pada 29 November 2026 tidak ditemukan bug. Pada 30 November 2026 ditemukan dan diperbaiki **3 bug** (T-06..T-08),
masing-masing dengan commit `fix(...)` terpisah dan tes yang mereproduksinya, ditambah satu celah desain (T-10) saat
jalur utama pindah ke Render.

## 6a. Analisis F19 — `cocokPerintahDeteksi` (PF-12 Perintah suara, v1.2.6)

**Berkas:** `extension/shared/perintah-suara.js` · **Fungsi terkait jeda TTS:** `setJedaPerintahSuara` (`extension/offscreen/perintah-suara.js`) dan `kirimJedaSuara` (`extension/background.js`).

**Node & predikat (`cocokPerintahDeteksi`):**
1. **N1:** `typeof teks !== 'string'` → **Ya** → Selesai (`false`); **Tidak** → N2
2. **N2:** normalisasi token `[...]` / `(...)`, tanda baca, spasi; `!bersih` → **Ya** → Selesai (`false`); **Tidak** → N3
3. **N3:** `/\bdeteksi\b/.test(bersih)` → **Ya** → Selesai (`true`); **Tidak** → Selesai (`false`)

Jumlah predikat P = 3 → **V(G) = P + 1 = 4** (E = 6, N = 4; E − N + 2 = 4).

| Jalur | Urutan node | Kondisi | Hasil | Tes (`e2e/unit/perintah-suara.test.mjs`) |
|---|---|---|---|---|
| P1 | N1 → Selesai | `teks` bukan string (`null`) | `false` | `PF-12: cocokPerintahDeteksi menolak masukan kosong…` — **Lulus** |
| P2 | N1 → N2 → Selesai | `""` atau `"[BLANK_AUDIO]"` (kosong setelah normalisasi) | `false` | `PF-12: cocokPerintahDeteksi menolak masukan kosong…` — **Lulus** |
| P3 | N1 → N2 → N3 → Selesai | `"mendeteksi objek"` (tidak cocok `\bdeteksi\b`) | `false` | `PF-12: cocokPerintahDeteksi menolak masukan kosong…` — **Lulus** |
| P4 | N1 → N2 → N3 → Selesai | `"deteksi"`, `"Deteksi!"`, `"tolong, deteksi gambar ini"` | `true` | `PF-12: cocokPerintahDeteksi mengenali kata kunci "deteksi"…` — **Lulus** |

**Jeda mikrofon & sinkronisasi suara TTS (v1.2.6):** `speakGuide` (`background.js`) dan `setTts` (`content.js` → `NV_TTS_STATE`) mengirim `NV_SUARA_JEDA` (`jeda: true`) ke `setJedaPerintahSuara(true)` untuk menghentikan sementara `SpeechRecognition` (Web Speech API `id-ID`); saat TTS selesai, `setJedaPerintahSuara(false)` menunggu `JEDA_SETELAH_TTS_MS` (450 ms) sebelum melanjutkan pendengaran. Seluruh modul antrean suara (`content.js`, `pages/common.js`, `pages/pengaturan.js`, `background.js`) juga menunggu pemuatan daftar suara browser (`voiceschanged`) dan menyinkronkan `voiceURI`/`voiceName`/`jenis_suara`, kecepatan, serta nada dari `chrome.storage.local` (`nvTts`), termasuk pada pengumuman awal saat `Alt+Shift+K` atau `"deteksi"` dipicu.

## 7. Ringkasan & kesimpulan

| Fungsi | V(G) | Jalur dasar | Lulus | Infeasible |
|---|---|---|---|---|
| F1 `login` | 6 | 6 | 6 | 0 |
| F2 `decodeImagePayload` | 15 | 15 | 14 | 1 |
| F3 `increment (dipanggil reserve)` | 5 | 5 | 5 | 0 |
| F4 `handleNotification` | 9 | 9 | 9 | 0 |
| F5 `deleteUser + assertNotLastAdmin` | 7 | 7 | 7 | 0 |
| F6 `CaptionRouter.describe` (revisi 1 Des) | 12 | 12 | 10 | 2 |
| F7 `urutkanBaris` | 4 | 4 | 4 | 0 |
| F8 `tandaServerTidur` | 10 | 10 | 10 | 0 |
| F9 `mysqlSslFrom` | 10 | 10 | 10 | 0 |
| F10 `tungguServerBangun` | 5 | 5 | 5 | 0 |
| F11 cache `descriptionService.describe` | 8 | 8 | 7 | 1 |
| F12 `GeminiCaptioner.describe_structured` | 7 | 7 | 7 | 0 |
| F13 middleware header keamanan (HSTS) | 5 | 5 | 5 | 0 |
| F14 `create` (transaksi Premium, Midtrans) | 4 | 4 | 4 | 0 |
| F15 `caption` (AI langsung, Vercel) | 10 | 10 | 9 | 1 |
| F16 gerbang persetujuan data | 5 | 5 | 2 (3 [BELUM DIUJI], T-16) | 0 |
| F17 `kompresKeBatas` | 5 | 5 | 5 | 0 |
| F18 handler fungsi Vercel | 5 | 5 | 5 | 0 |
| F19 `cocokPerintahDeteksi` (PF-12, v1.2.6) | 4 | 4 | 4 | 0 |
| **Total** | **136** | **136** | **128** | **5** |

0. **Pembaruan 5 Desember 2026 (1.2.2):** F15–F18 ditambahkan untuk kode Vercel dan persetujuan data. Dari 25 jalur
   dasar baru: 21 lulus, 1 infeasible (F15, rank jalur layak = 9 < V(G) = 10, dihitung dengan eliminasi Gauss), 3
   [BELUM DIUJI] (F16 G2/G4/G5, T-16). Dua tes ditambahkan tanpa mengubah kode (F17 K5, F18 V5); keduanya lulus pada
   percobaan pertama. Semua suite lulus 5 Des 2026: backend 322/322, unit extension 125/125, ai-service 170/170 (+22
   subtes), E2E 142/142, uji tanpa CDN 5/5.
1. Keempat belas fungsi memberi nilai V(G) yang **sama dengan tiga cara** (E − N + 2, P + 1, jumlah region). Kompleksitas
   tertinggi ada di `decodeImagePayload` (V(G) = 15) karena banyak pemeriksaan masukan berurutan; semuanya keputusan
   sederhana yang langsung menolak, sehingga mudah diuji satu per satu.
2. Dari 107 jalur dasar, **103 layak dieksekusi dan semuanya lulus**; 4 jalur infeasible dengan alasan
   tertulis (T-01, T-02 untuk F6 J11/J12, F11 K8). Tidak ada jalur layak yang tanpa tes. Rank vektor-edge setiap
   himpunan jalur F6, F11, F12, F13, dan F14 diperiksa dengan eliminasi Gauss (= V(G)).
3. Coverage terbaru (1 Desember 2026 sore, 5.0b): backend **94.71%** statement / **91.78%** branch / **94.91%** function,
   logika extension **94.58% / 90.78% / 91.35%**, ai-service `service.py` & `kuota.py` 97% baris. Pagi harinya (5.0a):
   backend 94.47% / 91.26% / 94.53%, extension 94.53% / 90.74% / 91.26%. Sebelumnya, 30 November 2026
   (setelah perubahan Render): backend 94.32% statement / 91.10% branch / 94.36% function,
   logika extension 94.47% / 90.66% / 91.18% (`config.js` ikut diukur, lihat 5.0), ai-service ≈ 90% baris (branch tidak
   terukur karena pytest-cov tidak terpasang).
4. Semua suite lulus pada 1 Desember 2026 sore: backend **283/283** (274 setelah perbaikan proxy + 9 tes F14), ai-service
   **170/170** (+22 subtes), unit extension **107/107** (tes domain ngrok), E2E **138/138**. Pagi harinya: backend 262, unit 100. Sebelumnya, 30 November 2026 setelah perubahan Render: backend 242/242, ai-service 124/124 (+22 subtes),
   unit extension 95/95, E2E 137/137 (sebelum Render: 236, 124, 75, 135; 29 November 2026: 192, 121, 52, 131).
5. Tiga bug (T-06..T-08) ditemukan saat menyiapkan deploy online dan diperbaiki; satu celah desain (T-10) ditemukan saat
   pindah ke Render dan diperbaiki. F8, F9, dan F10 menguji logika deploy baru.
