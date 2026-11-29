# Sumber diagram SRS & SDD

Diagram v1.1 (Oktober 2026) dan v1.3 (29 November 2026). Setiap PNG punya berkas sumber di folder ini.

| PNG | Sumber | Dipakai di | Versi | Perlu digambar ulang di draw.io agar seragam? |
|---|---|---|---|---|
| `arsitektur-v1.3.png` | `arch-v1.3.dot` (Graphviz) | SDD Gambar 1 | v1.3 | **Ya** — gaya Graphviz berbeda dengan DFD/activity lain |
| `cadangan-v1.3.png` | `cadangan-v1.3.mmd` (Mermaid) | SDD Gambar 1a | v1.3 (baru) | **Ya** |
| `act-gbr04-v1.3.png` | `act-gbr04-v1.3.mmd` (Mermaid) | SDD Gambar 23 | v1.3 | **Ya** — swimlane activity lain digambar dengan gaya berbeda |
| `seq-gbr04-v1.3.png` | `seq-gbr04-v1.3.mmd` (Mermaid) | SDD Gambar 53 | v1.3 | Opsional — sama gayanya dengan `seq-gbr04.png` v1.1 |
| `erd-v1.3.png` | `erd-v1.3.dot` (Graphviz) | SDD Gambar 2 | v1.3 (kolom v1.2 bertanda hijau) | Tidak (gaya sama dengan `erd-v1.1.png`) |
| `uc-H.png` | `usecase_v13.py` (Pillow, memakai `usecase.py`) | SRS Gambar 8, SDD Gambar 14a | v1.3 (baru) | Tidak (gaya sama dengan `uc-A..G.png`) |
| `arsitektur.png`, `erd-v1.1.png`, `act-gbr04.png`, `seq-gbr04.png`, `seq-prm03.png`, `uc-A..G.png` | `arch.dot`, `erd.dot`, `*.mmd`, `usecase.py` | v1.1 | v1.1 | – |

Belum digambar ulang (perubahan v1.2 hanya dijelaskan di Lampiran B SDD): Sequence UC-PRM-03 (verifikasi pembayaran
tiga lapis) dan Sequence UC-ADM-04 (hapus pengguna: konfirmasi email, satu transaksi).

Cara merender ulang:

- Graphviz: `dot -Tpng arch-v1.3.dot -o arsitektur-v1.3.png` (PNG di repo dirender dengan `@viz-js/viz` 3.11, setara Graphviz).
- Mermaid: `mmdc -i seq-gbr04-v1.3.mmd -o seq-gbr04-v1.3.png -s 2` (PNG di repo dirender dengan `mermaid` 11.4.1 di Chromium).
- Use case: `python usecase_v13.py .` (butuh Pillow; memakai font DejaVu bila ada, Arial bila tidak).
