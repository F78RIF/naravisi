// NaraVisi · backend/src/services/aiFactory.js
// Fungsi   : Memilih klien AI sesuai AI_MODE: 'service' = layanan FastAPI (AI_SERVICE_URL; server lokal, ngrok,
//            Hugging Face Space, termasuk cadangan BLIP) atau 'direct' = rantai Gemini → OpenRouter dari Node (Vercel).
// Kebutuhan: RF-09, PF-13
// Terkait  : services/aiClient.js, services/ai/directAiClient.js, server.js, api/index.js, config.js (aiModeFrom)

import { createAiClient } from './aiClient.js';
import { createDbRestStore, createDirectAiClient } from './ai/directAiClient.js';

export function createAiFor({ config, db, fetchImpl = globalThis.fetch }) {
  if (config.aiMode === 'direct') {
    return createDirectAiClient({ ai: config.ai, timeoutMs: config.aiTimeoutMs, restStore: createDbRestStore({ db }), fetchImpl });
  }
  return createAiClient({ baseUrl: config.aiServiceUrl, timeoutMs: config.aiTimeoutMs, fetchImpl });
}
