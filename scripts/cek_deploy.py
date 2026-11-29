"""Pemeriksaan statis berkas deploy production (dipakai bila Docker tidak tersedia di laptop).

Memeriksa:
  1. docker-compose.prod.yml: hanya nginx yang membuka port; mysql hanya di jaringan internal; semua layanan punya
     restart unless-stopped dan batas memori; ai-service/backend punya healthcheck (Dockerfile) atau depends_on sehat.
  2. Setiap ${VAR} di compose ada di .env.production.example, dan contoh itu tidak berisi nilai (semua kosong).
  3. Skrip shell di deploy/: diawali shebang, memakai "set -euo pipefail" (bash) / "set -eu" (sh), berakhir-baris LF.
  4. Tidak ada nilai rahasia di berkas deploy (token, kunci) — hanya nama variabel.
  5. nginx: HSTS, CSP, X-Content-Type-Options, Referrer-Policy, client_max_body_size, limit_req untuk auth & descriptions.

Pemakaian (dari folder repo):  ai-service/.venv/Scripts/python -I scripts/cek_deploy.py   (butuh PyYAML)
Keluar 1 bila ada masalah.
"""
import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
problems: list[str] = []


def cek(cond, msg):
    if not cond:
        problems.append(msg)


# 1. compose
compose_text = (ROOT / 'deploy/docker-compose.prod.yml').read_text(encoding='utf-8')
compose = yaml.safe_load(compose_text)
services = compose['services']
for name, svc in services.items():
    cek(svc.get('restart') == 'unless-stopped', f'{name}: restart harus unless-stopped')
    cek('mem_limit' in svc, f'{name}: belum ada mem_limit')
    if name != 'nginx':
        cek('ports' not in svc, f'{name}: tidak boleh membuka port ke luar')
cek(set(services['mysql']['networks']) == {'data'}, 'mysql harus hanya di jaringan data')
cek(compose['networks']['data'].get('internal') is True, 'jaringan data harus internal: true')
cek(services['nginx'].get('ports') == ['80:80', '443:443'], 'nginx harus membuka 80 dan 443 saja')
cek(services['backend']['environment'].get('MIDTRANS_IS_PRODUCTION') == 'false', 'MIDTRANS_IS_PRODUCTION harus "false" (Sandbox)')
cek(services['backend']['environment'].get('DB_DRIVER') == 'mysql', 'backend harus memakai MySQL')
for name in ('backend', 'ai-service'):
    df = (ROOT / 'deploy/docker' / f'{name}.Dockerfile').read_text(encoding='utf-8')
    cek('HEALTHCHECK' in df, f'{name}.Dockerfile: belum ada HEALTHCHECK')
    cek(re.search(r'^USER\s+(?!root)\S+', df, re.M) is not None, f'{name}.Dockerfile: harus berjalan sebagai non-root')
cek('npm ci --omit=dev' in (ROOT / 'deploy/docker/backend.Dockerfile').read_text(encoding='utf-8'), 'backend: npm ci --omit=dev')

# 2. variabel
example = (ROOT / '.env.production.example').read_text(encoding='utf-8')
declared = {}
for line in example.splitlines():
    m = re.match(r'^([A-Z][A-Z0-9_]*)=(.*)$', line)
    if m:
        declared[m.group(1)] = m.group(2)
used = set(re.findall(r'\$\{([A-Z][A-Z0-9_]*)', compose_text))
for var in sorted(used - set(declared)):
    problems.append(f'{var} dipakai di compose tetapi tidak ada di .env.production.example')
for var, value in declared.items():
    cek(value.strip() == '', f'.env.production.example: {var} harus kosong (didapat nilai)')
for var in ('DUCKDNS_TOKEN', 'DUCKDNS_SUBDOMAIN', 'LETSENCRYPT_EMAIL'):
    cek(var in declared, f'.env.production.example belum memuat {var}')

# 3. skrip shell
for path in sorted((ROOT / 'deploy').rglob('*.sh')):
    raw = path.read_bytes()
    rel = path.relative_to(ROOT).as_posix()
    cek(b'\r\n' not in raw, f'{rel}: harus berakhir-baris LF')
    text = raw.decode('utf-8')
    first = text.splitlines()[0] if text else ''
    cek(first.startswith('#!'), f'{rel}: tanpa shebang')
    if 'bash' in first:
        cek('set -euo pipefail' in text, f'{rel}: belum memakai set -euo pipefail')
    else:
        cek('set -eu' in text, f'{rel}: belum memakai set -eu')

# 4. rahasia
pola = re.compile(r'(?:SB-)?Mid-(?:server|client)-[A-Za-z0-9_\-]{8,}|AIza[0-9A-Za-z_\-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|'
                  r'hf_[A-Za-z0-9]{20,}|sk-or-v1-[A-Za-z0-9]{20,}')
for path in list((ROOT / 'deploy').rglob('*')) + [ROOT / '.env.production.example']:
    if path.is_file() and path.suffix not in ('.png',):
        cek(not pola.search(path.read_text(encoding='utf-8', errors='ignore')), f'{path.relative_to(ROOT).as_posix()}: berisi pola rahasia')

# 5. nginx
nginx = (ROOT / 'deploy/nginx/https.conf.template').read_text(encoding='utf-8') + (ROOT / 'deploy/nginx/security-headers.conf').read_text(encoding='utf-8')
for kata in ('Strict-Transport-Security', 'Content-Security-Policy', 'X-Content-Type-Options', 'Referrer-Policy',
             'client_max_body_size', 'limit_req_zone', 'location /api/v1/auth/', 'location = /api/v1/descriptions'):
    cek(kata in nginx, f'nginx https.conf.template belum memuat {kata}')

if problems:
    print('Pemeriksaan deploy: MASALAH')
    for p in problems:
        print(f'  - {p}')
    sys.exit(1)
print(f'Pemeriksaan deploy: OK ({len(services)} layanan, {len(used)} variabel, '
      f'{len(list((ROOT / "deploy").rglob("*.sh")))} skrip shell)')
