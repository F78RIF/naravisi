// NaraVisi · backend/test/support/geminiTiruan.js
// Fungsi   : Server Gemini API tiruan (POST /models/<model>:generateContent) untuk tes mode AI direct dan uji
//            "vercel lokal" tanpa kunci asli & tanpa kuota. Perilaku per model bisa diatur: jawaban JSON, 429 dengan
//            RetryInfo, 503, safety block, lambat. Mencatat permintaan (tanpa menyimpan gambar) untuk diperiksa tes.
// Terkait  : test/aiDirect.test.js, test/vercel.test.js, scripts/vercel-lokal.mjs

import http from 'node:http';

export const JAWABAN_BAKU = {
  jenis: 'foto', ringkasan: 'Seekor kucing oranye tidur di atas sofa', detail: 'Sofa berwarna biru.',
  teks_dalam_gambar: '', keyakinan: 'tinggi',
};

export async function startGeminiTiruan() {
  const state = { calls: [], perilaku: {} }; // perilaku[model] = { status, body, delayMs, sekali }
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    const m = /\/models\/([^/:]+):generateContent$/.exec(req.url);
    const model = m ? decodeURIComponent(m[1]) : '?';
    let body = {};
    try {
      body = JSON.parse(raw);
    } catch { /* bukan JSON */ }
    const part = body?.contents?.[0]?.parts?.[0]?.inlineData;
    state.calls.push({
      model, apiKey: req.headers['x-goog-api-key'], mime: part?.mimeType, adaGambar: Boolean(part?.data),
      jsonMode: body?.generationConfig?.responseMimeType === 'application/json', system: Boolean(body?.systemInstruction),
    });
    const p = state.perilaku[model] ?? state.perilaku['*'] ?? {};
    if (p.sekali) delete state.perilaku[model];
    if (p.delayMs) await new Promise((r) => setTimeout(r, p.delayMs));
    const kirim = (status, isi) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(isi));
    };
    if (p.status && p.status !== 200) return kirim(p.status, p.body ?? { error: { code: p.status, message: 'galat tiruan' } });
    const jawaban = p.body ?? JAWABAN_BAKU;
    return kirim(200, { candidates: [{ content: { parts: [{ text: typeof jawaban === 'string' ? jawaban : JSON.stringify(jawaban) }] }, finishReason: p.finishReason ?? 'STOP' }] });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  state.base = `http://127.0.0.1:${server.address().port}`;
  state.close = () => new Promise((r) => server.close(r));
  return state;
}

/** Badan galat 429 Gemini dengan RetryInfo (detik) atau kuota harian. */
export function galat429({ detik = 30, harian = false } = {}) {
  return {
    error: {
      code: 429, status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota.',
      details: [
        { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: harian ? 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' : 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier' }] },
        { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: `${detik}s` },
      ],
    },
  };
}
