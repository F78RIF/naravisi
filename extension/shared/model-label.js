// NaraVisi · extension/shared/model-label.js
// Fungsi   : Menyusun ulang model EfficientDet-Lite0 MediaPipe di memori: berkas .tflite di paket TIDAK membawa ZIP
//            metadata (labels.txt) di ujungnya, karena Edge Add-ons menolak paket yang berisi berkas terkompresi.
//            MediaPipe tetap mewajibkan labels.txt, jadi ZIP "stored" (tanpa kompresi) yang sama persis dengan aslinya
//            dibuat di sini dari shared/label-coco.json lalu disambung ke model → modelAssetBuffer.
//            Hasilnya identik byte demi byte dengan model resmi Google (SHA-256 diuji di e2e/unit/deteksi.test.mjs).
// Kebutuhan: PF-05
// Terkait  : offscreen/deteksi-objek.js, shared/label-coco.json, scripts/salin-mediapipe.mjs

const TABEL_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABEL_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Nilai tetap dari ZIP asli di ujung efficientdet_lite0.tflite (Google, int8/1).
const NAMA = new TextEncoder().encode('labels.txt');
const WAKTU_DOS = 0xb5c3;
const TANGGAL_DOS = 0x569b;
const ATRIBUT_LUAR = 0x01800000; // mode Unix 0600

/**
 * @param {Uint8Array} model  isi .tflite tanpa ZIP metadata
 * @param {string[]} label    90 label (labels.txt asli, termasuk "???")
 * @returns {Uint8Array} model + ZIP labels.txt (offset dihitung dari awal berkas, seperti aslinya)
 */
export function modelDenganLabel(model, label) {
  const isi = new TextEncoder().encode(`${label.join('\n')}\n`);
  const crc = crc32(isi);
  const awalLokal = model.length;
  const panjangLokal = 30 + NAMA.length + isi.length;
  const panjangPusat = 46 + NAMA.length;
  const keluar = new Uint8Array(awalLokal + panjangLokal + panjangPusat + 22);
  keluar.set(model, 0);
  const v = new DataView(keluar.buffer);

  let p = awalLokal; // header lokal
  v.setUint32(p, 0x04034b50, true);
  v.setUint16(p + 4, 20, true); // versi yang dibutuhkan
  v.setUint16(p + 6, 0, true); // flag
  v.setUint16(p + 8, 0, true); // metode: stored (tanpa kompresi)
  v.setUint16(p + 10, WAKTU_DOS, true);
  v.setUint16(p + 12, TANGGAL_DOS, true);
  v.setUint32(p + 14, crc, true);
  v.setUint32(p + 18, isi.length, true);
  v.setUint32(p + 22, isi.length, true);
  v.setUint16(p + 26, NAMA.length, true);
  v.setUint16(p + 28, 0, true);
  keluar.set(NAMA, p + 30);
  keluar.set(isi, p + 30 + NAMA.length);

  p = awalLokal + panjangLokal; // direktori pusat
  v.setUint32(p, 0x02014b50, true);
  v.setUint16(p + 4, 0x0314, true); // dibuat oleh: Unix, versi 20
  v.setUint16(p + 6, 20, true);
  v.setUint16(p + 8, 0, true);
  v.setUint16(p + 10, 0, true);
  v.setUint16(p + 12, WAKTU_DOS, true);
  v.setUint16(p + 14, TANGGAL_DOS, true);
  v.setUint32(p + 16, crc, true);
  v.setUint32(p + 20, isi.length, true);
  v.setUint32(p + 24, isi.length, true);
  v.setUint16(p + 28, NAMA.length, true);
  // ekstra, komentar, disk, atribut dalam = 0
  v.setUint32(p + 38, ATRIBUT_LUAR, true);
  v.setUint32(p + 42, awalLokal, true);
  keluar.set(NAMA, p + 46);

  p += panjangPusat; // akhir direktori pusat
  v.setUint32(p, 0x06054b50, true);
  v.setUint16(p + 8, 1, true);
  v.setUint16(p + 10, 1, true);
  v.setUint32(p + 12, panjangPusat, true);
  v.setUint32(p + 16, awalLokal + panjangLokal, true);
  return keluar;
}
