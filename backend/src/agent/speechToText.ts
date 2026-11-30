import { pipeline } from '@huggingface/transformers';
import type { OperatingMode, RuntimeKeyConfig, SupportedLang } from '../types/agent.js';

const WHISPER_MODEL_ID = 'Xenova/whisper-base';

type AsrPipeline = (
  audio: Float32Array,
  options?: {
    language?: string;
    task?: 'transcribe' | 'translate';
    condition_on_prev_tokens?: boolean;
    temperature?: number;
  }
) => Promise<{ text?: string } | Array<{ text?: string }>>;

function postProcessIndianTranscript(text: string): string {
  return text
    .replace(/\b(?:what's up|whats up|water up|whatsap)\b/gi, 'WhatsApp')
    .replace(/\b(?:g pay|ji pay|gee pay)\b/gi, 'GPay')
    .replace(/\b(?:you tube|u tube)\b/gi, 'YouTube')
    .replace(/\s+/g, ' ')
    .trim();
}

let asrPromise: Promise<AsrPipeline | null> | null = null;
let whisperReady = false;

const WHISPER_LANG_MAP: Record<SupportedLang, string> = {
  'en-IN': 'english',
  'hi-IN': 'hindi',
  'ta-IN': 'tamil',
  'te-IN': 'telugu',
  'kn-IN': 'kannada',
  'ml-IN': 'malayalam',
  'mr-IN': 'marathi',
  'bn-IN': 'bengali',
  'gu-IN': 'gujarati',
  'pa-IN': 'punjabi',
};

export function getWhisperStatus() {
  return {
    ready: whisperReady,
    model: WHISPER_MODEL_ID,
  };
}

export async function initWhisperModel(): Promise<AsrPipeline | null> {
  if (asrPromise) return asrPromise;

  asrPromise = (async () => {
    try {
      const asr = (await pipeline('automatic-speech-recognition', WHISPER_MODEL_ID, {
        dtype: 'q8',
      })) as unknown as AsrPipeline;
      whisperReady = true;
      console.log(`Offline Whisper ASR ready: ${WHISPER_MODEL_ID}`);
      return asr;
    } catch (err) {
      whisperReady = false;
      console.warn('Offline Whisper load error:', err);
      return null;
    }
  })();

  return asrPromise;
}

/**
 * Removes DC offset and boosts quiet laptop microphone recordings to ~0.85 peak
 * so Whisper hears soft voices clearly without clipping.
 */
function normalizePcmAudio(samples: Float32Array): { normalized: Float32Array; hasAudio: boolean } {
  let mean = 0;
  for (let i = 0; i < samples.length; i++) {
    mean += samples[i];
  }
  mean /= samples.length || 1;

  let peak = 0;
  const centered = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const val = samples[i] - mean;
    centered[i] = val;
    const abs = Math.abs(val);
    if (abs > peak) peak = abs;
  }

  if (peak < 0.0025) {
    return { normalized: centered, hasAudio: false };
  }

  const gain = Math.min(0.85 / peak, 22);
  for (let i = 0; i < centered.length; i++) {
    centered[i] = Math.max(-1, Math.min(1, centered[i] * gain));
  }
  return { normalized: centered, hasAudio: true };
}

function encodeWav16k(samples: Float32Array): Buffer {
  const byteLength = samples.length * 2;
  const buffer = Buffer.alloc(44 + byteLength);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + byteLength, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(16000, 24); // sample rate
  buffer.writeUInt32LE(32000, 28); // byte rate
  buffer.writeUInt16LE(2, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(byteLength, 40);

  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return buffer;
}

async function tryCloudStt(
  pcm16k: Float32Array,
  lang: SupportedLang,
  runtimeKeys?: RuntimeKeyConfig
): Promise<{ text: string; engine: string } | null> {
  const sarvamKey = process.env.SARVAM_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const wisprKey = process.env.WISPR_FLOW_API_KEY?.trim();
  const llmKey = process.env.LLM_API_KEY?.trim();
  const llmBase = process.env.LLM_BASE_URL?.trim() || '';

  const rtProvider = runtimeKeys?.provider;
  const rtKey = runtimeKeys?.sttKey?.trim() || runtimeKeys?.apiKey?.trim();

  // Handle Sarvam AI STT (saaras:v4 with api-subscription-key)
  if ((rtKey && rtProvider === 'sarvam') || (!rtKey && sarvamKey)) {
    const activeSarvamKey = rtKey && rtProvider === 'sarvam' ? rtKey : sarvamKey!;
    try {
      const wavBuffer = encodeWav16k(pcm16k);
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(wavBuffer)], { type: 'audio/wav' }), 'voice.wav');
      form.append('model', 'saaras:v4');
      form.append('mode', lang === 'en-IN' ? 'transcribe' : 'codemix');
      form.append('language_code', lang);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const resp = await fetch('https://api.sarvam.ai/speech-to-text', {
        method: 'POST',
        headers: { 'api-subscription-key': activeSarvamKey },
        body: form,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (resp.ok) {
        const data = (await resp.json()) as { transcript?: string };
        const text = data.transcript?.trim() || '';
        return {
          text: text ? postProcessIndianTranscript(text) : '',
          engine: 'Sarvam Cloud STT (saaras:v4)',
        };
      }
    } catch {
      return null;
    }
    return null;
  }

  let endpoint = '';
  let apiKey = '';
  let model = '';
  let engine = '';

  if (rtKey && rtProvider === 'groq') {
    endpoint = 'https://api.groq.com/openai/v1/audio/transcriptions';
    apiKey = rtKey;
    model = 'whisper-large-v3-turbo';
    engine = 'Groq Cloud Whisper (whisper-large-v3-turbo)';
  } else if (rtKey && rtProvider === 'wispr' && (runtimeKeys?.sttUrl?.trim() || process.env.WISPR_FLOW_API_URL?.trim())) {
    endpoint = (runtimeKeys?.sttUrl?.trim() || process.env.WISPR_FLOW_API_URL?.trim())!;
    apiKey = rtKey;
    model = 'whisper-1';
    engine = 'Wispr Flow STT';
  } else if (rtKey && rtProvider === 'openai') {
    endpoint = 'https://api.openai.com/v1/audio/transcriptions';
    apiKey = rtKey;
    model = 'whisper-1';
    engine = 'OpenAI Whisper STT';
  } else if (groqKey) {
    endpoint = 'https://api.groq.com/openai/v1/audio/transcriptions';
    apiKey = groqKey;
    model = 'whisper-large-v3-turbo';
    engine = 'Groq Cloud Whisper (whisper-large-v3-turbo)';
  } else if (wisprKey && process.env.WISPR_FLOW_API_URL?.trim()) {
    endpoint = process.env.WISPR_FLOW_API_URL.trim();
    apiKey = wisprKey;
    model = 'whisper-1';
    engine = 'Wispr Flow STT';
  } else if (llmKey) {
    const isGroqBase = llmBase.includes('groq.com');
    endpoint = `${(llmBase || 'https://api.openai.com/v1').replace(/\/$/, '')}/audio/transcriptions`;
    apiKey = llmKey;
    model = isGroqBase ? 'whisper-large-v3-turbo' : 'whisper-1';
    engine = isGroqBase ? 'Groq Cloud Whisper (whisper-large-v3-turbo)' : 'Cloud Whisper STT';
  } else {
    return null;
  }

  try {
    const wavBuffer = encodeWav16k(pcm16k);
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(wavBuffer)], { type: 'audio/wav' }), 'voice.wav');
    form.append('model', model);
    form.append('language', lang.split('-')[0]);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return null;

    const data = (await resp.json()) as { text?: string };
    const text = data.text?.trim() || '';
    return { text: text ? postProcessIndianTranscript(text) : '', engine };
  } catch {
    return null;
  }
}

export async function transcribePcmOffline(
  pcmBase64: string,
  lang: SupportedLang = 'en-IN',
  mode: OperatingMode = 'offline',
  runtimeKeys?: RuntimeKeyConfig
): Promise<{ text: string; engine: string; requiresOnlineKey?: boolean; message?: string }> {
  const buf = Buffer.from(pcmBase64, 'base64');
  const rawFloat32 = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));

  if (rawFloat32.length < 1600) {
    return { text: '', engine: 'Offline Whisper ONNX' };
  }

  const { normalized, hasAudio } = normalizePcmAudio(rawFloat32);
  if (!hasAudio) {
    return { text: '', engine: 'Silence detected' };
  }

  if (mode === 'online') {
    const cloud = await tryCloudStt(normalized, lang, runtimeKeys);
    if (cloud) {
      return cloud;
    }
    return {
      text: '',
      engine: 'Online Mode Locked',
      requiresOnlineKey: true,
      message: 'Online Mode requires a valid Groq, OpenAI, or Wispr Flow API key for Cloud voice recognition.',
    };
  }

  // Offline mode (works without internet/keys) is strictly English-only for reliable local recognition
  if (lang !== 'en-IN') {
    return {
      text: '',
      engine: 'Offline Mode (English Only)',
      requiresOnlineKey: true,
      message:
        'Other Indian languages work in Online Mode with API keys (Groq, OpenAI, or Wispr Flow). Switch to English for Offline Mode.',
    };
  }

  const asr = await initWhisperModel();
  if (!asr) {
    throw new Error('Offline Whisper model is unavailable.');
  }

  const whisperLang = WHISPER_LANG_MAP['en-IN'];
  const output = await asr(normalized, {
    language: whisperLang,
    task: 'transcribe',
    condition_on_prev_tokens: false,
    temperature: 0,
  });

  const rawText = Array.isArray(output) ? output[0]?.text || '' : output?.text || '';
  const cleaned = postProcessIndianTranscript(
    rawText.replace(/\[BLANK_AUDIO\]/gi, '').replace(/\(.*?\)/g, '')
  );

  return {
    text: cleaned,
    engine: `Offline Whisper (${WHISPER_MODEL_ID})`,
  };
}
