// NaraVisi · extension/offscreen/perintah-suara.js
// Fungsi   : Pendengar perintah suara ("deteksi") di dokumen offscreen (PF-12).
//            Mendukung Whisper offline (bila sudah diunduh) dan Web Speech API sebagai cadangan.
//            Otomatis menjeda pendengaran saat TTS NaraVisi berbicara agar tidak terjadi feedback loop.
// Kebutuhan: PF-12
// Terkait  : shared/perintah-suara.js, offscreen/whisper.js, offscreen.js, background.js

import { COOLDOWN_PICU_MS, JEDA_SETELAH_TTS_MS, uraiPerintahSuara } from '../shared/perintah-suara.js';

const SAMPLE_RATE = 16000;
const VAD_RMS_THRESHOLD = 0.018;
const VAD_HANGOVER_MS = 500;
const VAD_MIN_SAMPLES = SAMPLE_RATE * 0.25; // min 250 ms ucapan
const VAD_MAX_SAMPLES = SAMPLE_RATE * 2.4; // maks 2,4 detik per potongan

let aktif = false;
let modeSaatIni = 'webspeech'; // 'whisper' | 'whisper-cb' | 'webspeech'
let sedangJeda = false;
let jedaTimer = null;
let terakhirDipicu = 0;

// Web Speech API state
let recognition = null;
let restartTimer = null;

// Whisper audio capture state
let mediaStream = null;
let audioCtx = null;
let processorNode = null;
let sourceNode = null;
let whisperTranskripFn = null;
let whisperSedangProses = false;
let vadChunks = [];
let vadSampleCount = 0;
let vadTerakhirSuara = 0;

function laporStatus(status, pesan = '') {
  chrome.runtime.sendMessage({ type: 'NV_SUARA_STATUS', status, pesan }).catch(() => {});
}

function picuJikaCocok(teks, { final = true } = {}) {
  if (!aktif || sedangJeda) return false;
  const perintah = uraiPerintahSuara(teks);
  if (!perintah) return false;
  // Untuk "buka ..." dan "cari ...", tunggu hasil final agar kalimat tidak terpotong di tengah.
  if (!final && (perintah.aksi === 'buka' || perintah.aksi === 'cari')) return false;
  const now = Date.now();
  if (now - terakhirDipicu < COOLDOWN_PICU_MS) return false;
  terakhirDipicu = now;
  chrome.runtime.sendMessage({ type: 'NV_SUARA_TERDETEKSI', teks, perintah }).catch(() => {});
  return true;
}

function bersihkanBufferVad() {
  vadChunks = [];
  vadSampleCount = 0;
  vadTerakhirSuara = 0;
}

function gabungFloat32(chunks, totalLength) {
  const out = new Float32Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function hitungRms(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

async function prosesPotonganWhisper(pcm) {
  if (!aktif || sedangJeda || whisperSedangProses || typeof whisperTranskripFn !== 'function') return;
  whisperSedangProses = true;
  try {
    const res = await whisperTranskripFn(pcm);
    if (aktif && !sedangJeda && res?.teks) picuJikaCocok(res.teks);
  } catch (err) {
    console.warn('NaraVisi: transkrip Whisper gagal', err);
  } finally {
    whisperSedangProses = false;
  }
}

async function mulaiWhisperCapture(transkripFn) {
  whisperTranskripFn = transkripFn;
  if (!navigator.mediaDevices?.getUserMedia) {
    laporStatus('tanpa_mikrofon', 'Perangkat tidak mendukung akses mikrofon.');
    return false;
  }
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (err) {
    const nama = err?.name || '';
    if (nama === 'NotAllowedError' || nama === 'PermissionDeniedError') {
      laporStatus('izin_ditolak', 'Izin mikrofon ditolak.');
    } else if (nama === 'NotFoundError' || nama === 'DevicesNotFoundError') {
      laporStatus('tanpa_mikrofon', 'Mikrofon tidak ditemukan.');
    } else {
      laporStatus('galat', String(err?.message || err));
    }
    return false;
  }

  audioCtx = new AudioContext({ sampleRate: SAMPLE_RATE });
  sourceNode = audioCtx.createMediaStreamSource(mediaStream);
  processorNode = audioCtx.createScriptProcessor(4096, 1, 1);

  processorNode.onaudioprocess = (ev) => {
    if (!aktif || sedangJeda) {
      if (vadSampleCount > 0) bersihkanBufferVad();
      return;
    }
    const input = ev.inputBuffer.getChannelData(0);
    const rms = hitungRms(input);
    const now = Date.now();

    if (rms >= VAD_RMS_THRESHOLD) {
      vadTerakhirSuara = now;
      vadChunks.push(new Float32Array(input));
      vadSampleCount += input.length;
    } else if (vadSampleCount > 0) {
      vadChunks.push(new Float32Array(input));
      vadSampleCount += input.length;
      if (now - vadTerakhirSuara >= VAD_HANGOVER_MS) {
        const siapProses = vadSampleCount >= VAD_MIN_SAMPLES;
        const pcm = siapProses ? gabungFloat32(vadChunks, vadSampleCount) : null;
        bersihkanBufferVad();
        if (pcm) void prosesPotonganWhisper(pcm);
        return;
      }
    }

    if (vadSampleCount >= VAD_MAX_SAMPLES) {
      const pcm = gabungFloat32(vadChunks, vadSampleCount);
      bersihkanBufferVad();
      void prosesPotonganWhisper(pcm);
    }
  };

  sourceNode.connect(processorNode);
  processorNode.connect(audioCtx.destination);
  return true;
}

function hentikanWhisperCapture() {
  bersihkanBufferVad();
  whisperTranskripFn = null;
  try { processorNode?.disconnect(); } catch { /* abaikan */ }
  try { sourceNode?.disconnect(); } catch { /* abaikan */ }
  processorNode = null;
  sourceNode = null;
  if (audioCtx) {
    void audioCtx.close().catch(() => {});
    audioCtx = null;
  }
  if (mediaStream) {
    for (const track of mediaStream.getTracks()) track.stop();
    mediaStream = null;
  }
}

function mulaiWebSpeech() {
  const SpeechRec = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  if (!SpeechRec) {
    laporStatus('tidak_didukung', 'Pengenalan ucapan browser tidak tersedia.');
    return false;
  }
  if (recognition) return true;

  const rec = new SpeechRec();
  rec.lang = 'id-ID';
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;

  rec.onresult = (event) => {
    if (!aktif || sedangJeda) return;
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const hasil = event.results[i];
      const teks = hasil?.[0]?.transcript || '';
      if (picuJikaCocok(teks, { final: Boolean(hasil?.isFinal) })) break;
    }
  };

  rec.onerror = (event) => {
    const err = event?.error || '';
    if (err === 'aborted' || err === 'no-speech') return;
    if (err === 'not-allowed' || err === 'service-not-allowed') {
      laporStatus('izin_ditolak', 'Izin mikrofon untuk perintah suara ditolak.');
      berhentiPerintahSuara();
      return;
    }
    if (err === 'audio-capture') {
      laporStatus('tanpa_mikrofon', 'Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain.');
      berhentiPerintahSuara();
    }
  };

  rec.onend = () => {
    recognition = null;
    if (!aktif || sedangJeda) return;
    clearTimeout(restartTimer);
    restartTimer = setTimeout(() => {
      if (aktif && !sedangJeda) mulaiWebSpeech();
    }, 300);
  };

  try {
    rec.start();
    recognition = rec;
    return true;
  } catch {
    recognition = null;
    return false;
  }
}

function hentikanWebSpeech() {
  clearTimeout(restartTimer);
  restartTimer = null;
  if (recognition) {
    const rec = recognition;
    recognition = null;
    rec.onend = null;
    rec.onerror = null;
    rec.onresult = null;
    try { rec.abort(); } catch { /* abaikan */ }
  }
}

/**
 * Mulai mendengarkan perintah suara ("deteksi").
 * @param {{ pakaiWhisper?: boolean, transkripWhisper?: (pcm: Float32Array) => Promise<{teks: string}> }} opsi
 */
export async function mulaiPerintahSuara({ pakaiWhisper = false, transkripWhisper = null } = {}) {
  const targetMode = pakaiWhisper && typeof transkripWhisper === 'function' ? 'whisper' : 'webspeech';
  if (aktif && modeSaatIni === targetMode && (targetMode === 'webspeech' ? recognition !== null : mediaStream !== null)) {
    return { ok: true, mode: modeSaatIni, alreadyActive: true };
  }
  berhentiPerintahSuara();
  aktif = true;
  sedangJeda = false;

  if (pakaiWhisper && typeof transkripWhisper === 'function') {
    modeSaatIni = 'whisper';
    const ok = await mulaiWhisperCapture(transkripWhisper);
    if (ok) return { ok: true, mode: 'whisper' };
    aktif = false;
    return { ok: false, mode: 'whisper' };
  }

  modeSaatIni = 'webspeech';
  const ok = mulaiWebSpeech();
  if (!ok) aktif = false;
  return { ok, mode: 'webspeech' };
}

/** Jeda sementara saat TTS berbicara, atau lanjutkan setelah jeda singkat. */
export function setJedaPerintahSuara(jeda) {
  clearTimeout(jedaTimer);
  jedaTimer = null;
  if (jeda) {
    sedangJeda = true;
    bersihkanBufferVad();
    if (modeSaatIni === 'webspeech') hentikanWebSpeech();
    return;
  }
  jedaTimer = setTimeout(() => {
    sedangJeda = false;
    if (aktif && modeSaatIni === 'webspeech') mulaiWebSpeech();
  }, JEDA_SETELAH_TTS_MS);
}

/** Hentikan pendengaran dan lepaskan mikrofon sepenuhnya. */
export function berhentiPerintahSuara() {
  aktif = false;
  sedangJeda = false;
  clearTimeout(jedaTimer);
  jedaTimer = null;
  hentikanWebSpeech();
  hentikanWhisperCapture();
}
