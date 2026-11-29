"""Use case diagram H (fitur tambahan PF-05..PF-13) untuk SRS/SDD NaraVisi v1.3.

Memakai fungsi `render` dari usecase.py (gaya sama dengan diagram A–G). Font DejaVu dipakai bila ada, selain itu Arial
(Windows). Pemakaian: python usecase_v13.py <folder-keluaran>
"""
import os
import sys
from pathlib import Path

src = (Path(__file__).parent / 'usecase.py').read_text(encoding='utf-8')
defs = src.split('G, P = "gratis", "premium"')[0]
if not os.path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'):
    defs = (defs.replace('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 'C:/Windows/Fonts/arialbd.ttf')
                .replace('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 'C:/Windows/Fonts/arial.ttf'))
ns = {}
exec(compile(defs, 'usecase.py', 'exec'), ns)  # noqa: S102 — berkas sendiri di repo

G, P = 'gratis', 'premium'
out = sys.argv[1]
ns['render'](f'{out}/uc-H.png', 'NaraVisi — H. Fitur Tambahan (Lapis Lokal & Cadangan)',
             ['Mendengarkan Deskripsi Kilat (PF-05..09)', 'Membaca Tulisan & Kode QR (PF-06, PF-07)',
              'Membuka Tautan QR dengan Konfirmasi', 'Mendapat Deskripsi Cadangan Offline',
              'Mengelola Model Offline (PF-10)', 'Mengatur Sakelar Lapis Lokal', 'Perintah Suara (PF-12, belum)'],
             [(G, 'Pengguna\nGratis', 2.0), (P, 'Pengguna\nPremium', 5.0)],
             right=[('chrome', 'AI bawaan\nChrome', 3.0)],
             assoc=[(G, 0), (G, 1), (G, 2), (G, 3), (G, 4), (G, 5), (G, 6), ('chrome', 3)], gen=(P, G))
print('ok')
