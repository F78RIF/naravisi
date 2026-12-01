// NaraVisi · e2e/unit/ngrok-skrip.test.mjs
// Fungsi   : Daftar akhiran domain ngrok di scripts/start-online-ngrok.ps1 SAMA dengan DOMAIN_NGROK di extension; skrip
//            membaca domain dari env NGROK_DOMAIN (tidak ditulis di kode), backend diberi PUBLIC_URL https & TRUST_PROXY=1.
// Kebutuhan: RNF-12, deploy (server tetap ngrok)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

globalThis.chrome ??= { storage: { sync: { get: async () => ({}) }, local: { get: async () => ({}), set: async () => {} } } };
const { DOMAIN_NGROK } = await import('../../extension/shared/config.js');
const skrip = readFileSync(new URL('../../scripts/start-online-ngrok.ps1', import.meta.url), 'utf8');

// [RNF-12] Info saat AI/server mati — diuji: skrip ngrok & extension memakai daftar domain yang sama
test('start-online-ngrok.ps1: $DomainNgrok = DOMAIN_NGROK extension', () => {
  const m = /\$DomainNgrok = @\(([^)]*)\)/.exec(skrip);
  assert.ok(m, '$DomainNgrok tidak ditemukan');
  const dariSkrip = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  assert.deepEqual(dariSkrip, [...DOMAIN_NGROK]);
});

test('start-online-ngrok.ps1: domain dibaca dari NGROK_DOMAIN, bukan ditulis di kode', () => {
  assert.match(skrip, /\$env:NGROK_DOMAIN/);
  assert.doesNotMatch(skrip, /lapped-observant-quirk/i);
});

test('start-online-ngrok.ps1: backend memakai PUBLIC_URL https://<domain> dan TRUST_PROXY=1 (ngrok = 1 hop)', () => {
  assert.match(skrip, /\$url = "https:\/\/\$Domain"/);
  assert.match(skrip, /`\$env:PUBLIC_URL='\$url'/);
  assert.match(skrip, /`\$env:TRUST_PROXY='1'/);
  assert.doesNotMatch(skrip, /[^\x00-\x7F]/, 'harus ASCII (PowerShell 5.1 tanpa BOM)');
});
