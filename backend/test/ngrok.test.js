// Cadangan demo lewat ngrok: header ngrok-skip-browser-warning diizinkan CORS (extension mengirimnya ke domain ngrok).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { corsHeaders } from '../src/http/cors.js';

describe('Deploy: CORS untuk cadangan ngrok', () => {
  it('header ngrok-skip-browser-warning diizinkan untuk origin extension', () => {
    const h = corsHeaders('chrome-extension://abc', ['chrome-extension://abc']);
    assert.match(h['Access-Control-Allow-Headers'], /ngrok-skip-browser-warning/);
    assert.match(h['Access-Control-Allow-Headers'], /authorization/);
  });

  it('origin lain tetap tidak mendapat izin CORS', () => {
    const h = corsHeaders('https://situs-lain.example', ['chrome-extension://abc']);
    assert.equal(h['Access-Control-Allow-Origin'], undefined);
  });
});
