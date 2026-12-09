"""Membuat paket ZIP extension NaraVisi untuk dipasang / dirilis di GitHub Releases / diunggah ke Chrome Web Store.

Hasil: dist/naravisi-extension-<versi>.zip  (+ dist/RILIS-<versi>.md berisi SHA-256, ID, dan alamat API)
- manifest.json berada di akar ZIP (syarat Chrome Web Store); jalur memakai "/" (bukan "\\").
- Hanya berkas yang dipakai extension: sumber ikon SVG, berkas tes/contoh/dokumen internal tidak ikut.
  Lisensi pihak ketiga (vendor/**/LICENSE*, fonts/OFL.txt) tetap ikut.
- Isi ZIP diperiksa: setiap berkas yang dirujuk manifest harus ada.
- Setiap ZIP diaudit scripts/audit-remote-code.mjs (kebijakan MV3 Chrome Web Store: nol kode jarak jauh; penolakan
  1.2.1 pada 5 Des 2026, TB-08). Audit gagal → ZIP dihapus dan build GAGAL.

Opsi untuk server production:
  --api https://<domain>   alamat server; ditulis sebagai alamat API bawaan (…/api/v1) di shared/config.js.
                           Wajib https:// (kecuali http://localhost / 127.0.0.1 untuk uji lokal).
  --key <berkas.pem>       kunci extension (dibuat scripts/kunci-extension.mjs, disimpan DI LUAR repo) → field "key"
                           di manifest sehingga ID extension tetap; ID dicetak untuk ALLOWED_ORIGINS.
                           Bisa juga lewat variabel NARAVISI_EXTENSION_KEY.
  --tanpa-florence         (opsional) tanpa model offline: tanpa Transformers.js, tanpa pengunduh huggingface.co, dan
                           FITUR_MODEL_OFFLINE = false (PF-10/PF-12 tidak tersedia; ZIP lebih kecil).
  --toko                   paket untuk Microsoft Edge Add-ons (atau Chrome Web Store): TANPA field "key" — toko memberi
                           ID sendiri (berbeda dari ID ZIP). Nama berkas: naravisi-extension-<versi>-edge.zip.
                           Selalu --tanpa-florence: Chrome Web Store menolak 1.2.1–1.2.3 sebagai "kode yang dihosting
                           dari jarak jauh" (Blue Argon); pustaka ML + unduhan model dari huggingface.co tidak ikut.
                           Juga: "<all_urls>" dipindah ke optional_host_permissions (diminta lewat dialog Chrome saat
                           pengguna menekan Setuju, shared/izin-situs.js) agar tidak masuk tinjauan mendalam.

Izin host "<all_urls>" (wajib di ZIP Releases, opsional di paket --toko): dibutuhkan untuk mengunduh byte gambar dari situs/CDN mana pun (RF-09) dan menyuntik
pengumuman jumlah gambar & Baca berurutan saat halaman dibuka (PF-01, PF-02). Alamat API dan huggingface.co (unduhan
bobot Florence-2 atas izin pengguna, PF-10) sudah tercakup.

Pemakaian (dari folder repo):
  npm run build:extension                                                    # pengembangan (localhost)
  npm run build:extension -- --api https://naravisi-saya.duckdns.org --key "%USERPROFILE%\\naravisi-rahasia\\naravisi-extension.pem"
  python -I scripts/paket_extension.py --api https://… --key …              # bila extension/vendor sudah diisi
  npm run build:extension -- --api https://nama-naravisi.hf.space --key "E:\\kunci-naravisi\\naravisi-extension.pem"  # ZIP Releases
  npm run build:extension -- --api https://nama-naravisi.hf.space --toko                                         # Edge Add-ons
  npm run build:extension -- --api https://nama-anda.ngrok-free.app --key …                                   # cadangan ngrok
  npm run build:extension -- --api https://<proyek>.vercel.app --toko                                       # Chrome Web Store (Vercel)
  npm run build:extension -- --api https://<proyek>.vercel.app --key "E:\\kunci-naravisi\\naravisi-extension.pem"   # ZIP Releases (Vercel)
"""
import argparse
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import zipfile
from datetime import datetime, timezone
from urllib.parse import urlparse

ROOT = pathlib.Path(__file__).resolve().parent.parent
EXT = ROOT / "extension"
DIST = ROOT / "dist"
SKIP_NAMES = {".DS_Store", "Thumbs.db", "desktop.ini"}
SKIP_SUFFIXES = {".map", ".tmp", ".md", ".ts"}
# Lisensi tetap ikut walau berakhiran .md/.txt.
KEEP_PATTERN = re.compile(r"(^|/)(LICEN[CS]E[^/]*|OFL\.txt|NOTICE[^/]*)$", re.I)
# Berkas sumber / internal yang tidak dipakai saat extension berjalan.
SKIP_PATTERN = re.compile(r"^icons/.*\.svg$|(^|/)(test|tests|__tests__|contoh|examples?)(/|$)|\.test\.[cm]?js$", re.I)
# Pustaka yang tidak masuk git; disalin dari e2e/node_modules dengan `npm run vendor` (scripts/salin-vendor.mjs).
VENDOR_WAJIB = [
    "vendor/mediapipe/vision_bundle.mjs",
    "vendor/mediapipe/wasm/vision_wasm_internal.wasm",
    "vendor/jsqr/jsQR.js",
    "vendor/tesseract/tesseract.esm.min.js",
    "vendor/tesseract/tesseract-core-simd-lstm.wasm",
    "vendor/transformers/transformers.min.js",
    "vendor/transformers/ort-wasm-simd-threaded.asyncify.wasm",
]
API_DEFAULT = "apiBase: 'http://localhost:3000/api/v1',"
FITUR_MODEL = "export const FITUR_MODEL_OFFLINE = true;"
# Berkas model offline (PF-10/PF-12) yang tidak ikut paket --tanpa-florence / --toko. Semuanya dimuat dinamis
# (offscreen.js, pengaturan.js) hanya bila FITUR_MODEL_OFFLINE = true, jadi aman bila tidak ada.
BERKAS_MODEL = {"offscreen/florence.js", "offscreen/whisper.js", "offscreen/model-offline.js", "shared/paket-model.js", "pages/pengaturan-model.js"}


def referenced_files(manifest):
    refs = {manifest["background"]["service_worker"], manifest["action"]["default_popup"]}
    refs.update(manifest.get("icons", {}).values())
    refs.update(manifest["action"].get("default_icon", {}).values())
    if manifest.get("options_page"):
        refs.add(manifest["options_page"])
    return refs


def api_base(raw):
    """https://domain[/] → https://domain/api/v1 ; menolak http:// kecuali localhost."""
    url = raw.strip().rstrip("/")
    u = urlparse(url)
    lokal = u.hostname in ("localhost", "127.0.0.1")
    if u.scheme != "https" and not (u.scheme == "http" and lokal):
        raise SystemExit(f"GAGAL: --api harus diawali https:// (didapat {raw!r}).")
    if not u.hostname or u.query or u.fragment:
        raise SystemExit(f"GAGAL: --api tidak valid: {raw!r}. Contoh: --api https://naravisi-saya.duckdns.org")
    return url if url.endswith("/api/v1") else f"{url}/api/v1"


def kunci_info(path):
    """Panggil scripts/kunci-extension.mjs → {"key": base64 publik, "id": ID}. Kunci privat tidak pernah dibaca Python."""
    hasil = subprocess.run(["node", str(ROOT / "scripts" / "kunci-extension.mjs"), "json", "--key", path],
                           capture_output=True, text=True, check=False)
    if hasil.returncode != 0:
        raise SystemExit(f"GAGAL membaca kunci extension: {hasil.stderr.strip()}")
    return json.loads(hasil.stdout)


def pilih_berkas(tanpa_florence):
    for p in sorted(EXT.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(EXT).as_posix()
        if p.name in SKIP_NAMES:
            continue
        if tanpa_florence and (rel.startswith("vendor/transformers/") or rel in BERKAS_MODEL):
            continue  # termasuk lisensinya: pustakanya tidak ikut
        if KEEP_PATTERN.search(rel):
            yield p, rel
            continue
        if p.suffix in SKIP_SUFFIXES or SKIP_PATTERN.search(rel):
            continue
        yield p, rel


def main(argv=None):
    # Konsol Windows (cp1252) tidak bisa mencetak ✔/✘ dari audit → jangan sampai build gagal karena mencetak.
    for s in (sys.stdout, sys.stderr):
        if hasattr(s, "reconfigure"):
            s.reconfigure(errors="replace")
    ap = argparse.ArgumentParser(description="Membuat ZIP extension NaraVisi.")
    ap.add_argument("--api", help="alamat server production, mis. https://naravisi-saya.duckdns.org")
    ap.add_argument("--key", default=os.environ.get("NARAVISI_EXTENSION_KEY"), help="berkas kunci extension (.pem) di luar repo")
    ap.add_argument("--tanpa-florence", action="store_true", help="tanpa Transformers.js (PF-10 tidak tersedia)")
    ap.add_argument("--toko", action="store_true", help='paket Edge Add-ons / Chrome Web Store: tanpa field "key"')
    a = ap.parse_args(argv)
    if a.toko and a.key and a.key != os.environ.get("NARAVISI_EXTENSION_KEY"):
        print("GAGAL: --toko tidak memakai --key (toko memberi ID sendiri). Hapus --key.")
        return 1
    if a.toko:
        a.key = None
        a.tanpa_florence = True

    manifest = json.loads((EXT / "manifest.json").read_text(encoding="utf-8"))
    vendor = [v for v in VENDOR_WAJIB if not (a.tanpa_florence and v.startswith("vendor/transformers/"))]
    kurang = [v for v in vendor if not (EXT / v).is_file()]
    if kurang:
        print(f"GAGAL: pustaka vendor belum disalin ({', '.join(kurang)}). Jalankan: npm install && npm run vendor")
        return 1

    if a.toko:
        # Izin host luas → tinjauan mendalam Chrome Web Store. Di paket toko izin ini opsional dan diminta sekali.
        host = manifest.get("host_permissions", [])
        if "<all_urls>" in host:
            sisa_host = [h for h in host if h != "<all_urls>"]
            if sisa_host:
                manifest["host_permissions"] = sisa_host
            else:
                manifest.pop("host_permissions")
            manifest["optional_host_permissions"] = sorted(set(manifest.get("optional_host_permissions", [])) | {"<all_urls>"})
    info = kunci_info(a.key) if a.key else None
    if info:
        manifest["key"] = info["key"]
    base = api_base(a.api) if a.api else None
    config_js = (EXT / "shared" / "config.js").read_text(encoding="utf-8")
    if base:
        if config_js.count(API_DEFAULT) != 1:
            print("GAGAL: alamat API bawaan di extension/shared/config.js tidak ditemukan tepat satu kali.")
            return 1
        config_js = config_js.replace(API_DEFAULT, f"apiBase: '{base}',")
    if a.tanpa_florence:
        if config_js.count(FITUR_MODEL) != 1:
            print("GAGAL: penanda FITUR_MODEL_OFFLINE di extension/shared/config.js tidak ditemukan tepat satu kali.")
            return 1
        config_js = config_js.replace(FITUR_MODEL, "export const FITUR_MODEL_OFFLINE = false;")

    version = manifest["version"]
    DIST.mkdir(exist_ok=True)
    out = DIST / f"naravisi-extension-{version}{'-edge' if a.toko else ''}.zip"
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for p, rel in pilih_berkas(a.tanpa_florence):
            if rel == "manifest.json":
                zf.writestr(rel, json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
            elif rel == "shared/config.js":
                zf.writestr(rel, config_js)
            else:
                zf.write(p, rel)

    with zipfile.ZipFile(out) as zf:
        names = set(zf.namelist())
        bad = [n for n in names if "\\" in n]
        missing = sorted(r for r in referenced_files(manifest) if r not in names)
        if "manifest.json" not in names or bad or missing:
            print(f"GAGAL: manifest di akar={('manifest.json' in names)}, jalur '\\'={bad}, hilang={missing}")
            return 1
        packed = json.loads(zf.read("manifest.json"))
        packed_api = re.search(r"apiBase: '([^']+)'", zf.read("shared/config.js").decode("utf-8")).group(1)
        terlarang = sorted(n for n in names if n.endswith(".pem") or n.endswith(".key") or ".env" in n)
        if terlarang:
            print(f"GAGAL: berkas rahasia ikut terbungkus: {terlarang}")
            return 1
        # Tanpa berkas tes/dokumen internal (lisensi pihak ketiga boleh).
        internal = sorted(n for n in names if not KEEP_PATTERN.search(n)
                          and (SKIP_PATTERN.search(n) or n.endswith((".md", ".map", ".ts"))))
        if internal:
            print(f"GAGAL: berkas tes/dokumen internal ikut terbungkus: {internal[:5]}")
            return 1
        if a.toko and "key" in packed:
            print('GAGAL: paket toko tidak boleh memuat field "key".')
            return 1
        if a.toko and ("<all_urls>" in packed.get("host_permissions", []) or "<all_urls>" not in packed.get("optional_host_permissions", [])):
            print('GAGAL: paket toko harus memuat "<all_urls>" di optional_host_permissions, bukan host_permissions.')
            return 1
        if a.tanpa_florence:
            sisa = sorted(n for n in names if n.startswith("vendor/transformers/") or n in BERKAS_MODEL)
            if sisa or "FITUR_MODEL_OFFLINE = false;" not in zf.read("shared/config.js").decode("utf-8"):
                print(f"GAGAL: paket tanpa model offline masih membawa {sisa or 'FITUR_MODEL_OFFLINE = true'}.")
                return 1

    # Kebijakan MV3: nol kode jarak jauh (TB-08). Dijalankan untuk SEMUA paket, bukan hanya --toko.
    audit = subprocess.run(["node", str(ROOT / "scripts" / "audit-remote-code.mjs"), str(out), *(["--toko"] if a.toko else [])],
                           capture_output=True, text=True, encoding="utf-8", check=False)
    if audit.returncode != 0:
        print(audit.stdout + audit.stderr)
        out.unlink(missing_ok=True)
        print("GAGAL: audit kode jarak jauh tidak bersih; ZIP dihapus. Perbaiki lalu build ulang (lihat docs/CHROME_WEB_STORE.md).")
        return 1

    digest = hashlib.sha256(out.read_bytes()).hexdigest()
    ukuran = out.stat().st_size / 1024 / 1024
    print(f"Paket   : {out.relative_to(ROOT).as_posix()}")
    print(f"Versi   : {packed['version']}")
    print(f"API     : {packed_api}")
    print(f"Berkas  : {len(names)}")
    if a.toko:
        print(f"Izin    : <all_urls> OPSIONAL (diminta saat pengguna menekan Setuju); host_permissions: {packed.get('host_permissions', []) or '-'}")
    print(f"Model   : {'TANPA model offline (Florence-2/Whisper, Transformers.js)' if a.tanpa_florence else 'dengan model offline (Florence-2)'}")
    print(f"Ukuran  : {ukuran:.1f} MB")
    print(f"SHA-256 : {digest}")
    print("Audit   : kode jarak jauh BERSIH (scripts/audit-remote-code.mjs)")
    if a.toko:
        print("ID      : diberikan toko setelah dikirim (Chrome Web Store: hnkmbjadckjfebebneacogbgeldiffkn; Edge Add-ons: ldajlhlkmlflljoikincpiaglgelkibf).")
        print("          ALLOWED_ORIGINS server harus memuat ketiganya (ZIP, Chrome Web Store, Edge), dipisah koma.")
    elif info:
        print(f"ID      : {info['id']}")
        print(f"Isi di server (Vercel Environment Variables / .env.production): ALLOWED_ORIGINS=chrome-extension://{info['id']}"
              ",chrome-extension://hnkmbjadckjfebebneacogbgeldiffkn")
    else:
        print("ID      : (tanpa --key: ID berbeda di tiap komputer; untuk rilis production pakai --key)")

    if (base or info) and not a.toko:
        tag = f"v{version}"
        rilis = DIST / f"RILIS-{version}.md"
        rilis.write_text(
            f"# NaraVisi {version}\n\n"
            f"Dibuat: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}\n\n"
            f"| | |\n|---|---|\n| Berkas | `{out.name}` |\n| Ukuran | {ukuran:.1f} MB |\n| SHA-256 | `{digest}` |\n"
            f"| Server API | {packed_api} |\n| ID extension | {info['id'] if info else '-'} |\n\n"
            "Cara memasang: docs/PASANG_EXTENSION.md. Pembayaran Premium masih **Midtrans Sandbox** (tanpa uang sungguhan).\n",
            encoding="utf-8")
        print(f"Catatan : {rilis.relative_to(ROOT).as_posix()}")
        print("Unggah ke GitHub Releases (dijalankan SENDIRI, butuh GitHub CLI `gh` yang sudah login):")
        print(f'  gh release create {tag} "{out.relative_to(ROOT).as_posix()}" --title "NaraVisi {version}" --notes-file "{rilis.relative_to(ROOT).as_posix()}"')
    return 0


if __name__ == "__main__":
    sys.exit(main())
