// NaraVisi · e2e/unit/whitebox-urutan.test.mjs
// Fungsi   : Tes jalur dasar (basis path) White Box untuk urutkanBaris (extension/shared/ocr.js): urutan baris
//            atas→bawah, baris sejajar kiri→kanan. Setiap tes = satu jalur di docs/testing/WHITEBOX_NaraVisi.md (F7).
//            Tidak mengubah kode aplikasi.
// Kebutuhan: PF-06
// Pemakaian: cd e2e && npm run test:unit

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { urutkanBaris } from '../../extension/shared/ocr.js';

const baris = (text, x0, y0, x1, y1) => ({ text, bbox: { x0, y0, x1, y1 } });
const teks = (hasil) => hasil.map((b) => b.text);

describe('WB F7 urutkanBaris — jalur dasar', () => {
  test('jalur 1: daftar kosong / tanpa bbox → loop tidak dijalankan, hasil kosong', () => {
    assert.deepEqual(urutkanBaris([]), []);
    assert.deepEqual(urutkanBaris(undefined), []);
    assert.deepEqual(urutkanBaris([null, { text: 'tanpa kotak' }]), []); // disaring sebelum loop
  });

  test('jalur 2: satu baris → deret masih kosong (akhir tidak ada), baris jadi deret baru', () => {
    assert.deepEqual(teks(urutkanBaris([baris('Halo', 0, 10, 50, 30)])), ['Halo']);
  });

  test('jalur 3: dua baris berjauhan → deret baru; yang di atas dibaca dulu walau datang belakangan', () => {
    const bawah = baris('Bawah', 0, 100, 80, 120);
    const atas = baris('Atas', 0, 10, 80, 30);
    assert.deepEqual(teks(urutkanBaris([bawah, atas])), ['Atas', 'Bawah']);
  });

  test('jalur 4: dua baris sejajar (selisih pusat < setengah tinggi) → satu deret, dibaca kiri→kanan', () => {
    const kanan = baris('Kanan', 200, 12, 260, 32); // pusat 22
    const kiri = baris('Kiri', 0, 10, 60, 30); // pusat 20, selisih 2 < 10
    assert.deepEqual(teks(urutkanBaris([kanan, kiri])), ['Kiri', 'Kanan']);
  });

  test('nilai batas node 4: selisih pusat tepat setengah tinggi → bukan sebaris (operator <, bukan ≤)', () => {
    const a = baris('A', 100, 0, 150, 20); // pusat 10, tinggi 20 → batas 10
    const b = baris('B', 0, 10, 50, 30); // pusat 20, selisih tepat 10
    assert.deepEqual(teks(urutkanBaris([a, b])), ['A', 'B']); // dua deret: atas→bawah, bukan kiri→kanan
  });
});
