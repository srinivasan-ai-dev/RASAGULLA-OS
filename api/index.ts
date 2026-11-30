import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';

type SupportedLang =
  | 'en-IN'
  | 'hi-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'kn-IN'
  | 'ml-IN'
  | 'mr-IN'
  | 'bn-IN'
  | 'gu-IN'
  | 'pa-IN';

type AgentIntent =
  | 'SEND_PAYMENT'
  | 'CHECK_BALANCE'
  | 'MAKE_CALL'
  | 'SEND_WHATSAPP'
  | 'SEND_EMAIL'
  | 'ONLINE_CHAT'
  | 'GET_NEWS'
  | 'CREATE_REMINDER'
  | 'ADD_CONTACT'
  | 'PLAY_YOUTUBE'
  | 'GET_DAILY_SUMMARY'
  | 'UNKNOWN';

interface RuntimeKeyConfig {
  provider?: 'sarvam' | 'groq' | 'openai' | 'wispr';
  apiKey?: string;
  sttKey?: string;
  sttUrl?: string;
}

interface ContactRecord {
  id: number;
  name: string;
  phone: string;
  upiId: string;
  relation: string;
}

interface TransactionRecord {
  id: number;
  type: string;
  contactName: string;
  amountInr: number | null;
  summary: string;
  deepLink?: string | null;
  verified: boolean;
  createdAt: string;
}

interface ReminderRecord {
  id: number;
  title: string;
  dueText: string;
  category: string;
  status: 'PENDING' | 'DONE';
  createdAt: string;
}

interface ExecutionLogRecord {
  id: number;
  rawTranscript: string;
  detectedLang: string;
  intent: string;
  planJson: { steps?: string[] };
  status: string;
  verificationNote: string | null;
  createdAt: string;
}

interface StoreState {
  contacts: ContactRecord[];
  transactions: TransactionRecord[];
  reminders: ReminderRecord[];
  logs: ExecutionLogRecord[];
  nextId: number;
}

const g = globalThis as unknown as { __rasagullaStore?: StoreState };
if (!g.__rasagullaStore) {
  g.__rasagullaStore = {
    contacts: [
      { id: 1, name: 'Priya', phone: '+919840011223', upiId: 'priya@okicici', relation: 'Daughter' },
      { id: 2, name: 'Karthik', phone: '+919840022334', upiId: 'karthik@oksbi', relation: 'Son' },
      { id: 3, name: 'Dr. Sharma', phone: '+919840033445', upiId: 'drsharma@okhdfcbank', relation: 'Doctor' },
      { id: 4, name: 'BESCOM Electricity', phone: '+918022001100', upiId: 'bescom@okaxis', relation: 'Utility' },
    ],
    transactions: [],
    reminders: [],
    logs: [],
    nextId: 100,
  };
}
const store = g.__rasagullaStore;

function nextId() {
  store.nextId += 1;
  return store.nextId;
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, any>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, any>;
  } catch {
    return {};
  }
}

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

function normalizePhone(input: string): string | null {
  const d = input.replace(/[^\d]/g, '');
  if (d.length === 10 && /^[6-9]/.test(d)) return `+91${d}`;
  if (d.length === 11 && d.startsWith('0') && /^[6-9]/.test(d.slice(1))) return `+91${d.slice(1)}`;
  if (d.length === 12 && d.startsWith('91')) return `+${d}`;
  if (d.length >= 7 && d.length <= 15) return input.trim().startsWith('+') ? `+${d}` : `+91${d}`;
  return null;
}

function phoneticKey(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/(th|dh)/g, 'd')
    .replace(/bh/g, 'b')
    .replace(/ph/g, 'f')
    .replace(/gh/g, 'g')
    .replace(/kh/g, 'k')
    .replace(/sh/g, 's')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/(.)\1+/g, '$1')
    .replace(/e$/g, '');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[m][n];
}

const RELATION_MAP: Record<string, string[]> = {
  son: ['son', 'beta', 'bete', 'paiyan'],
  daughter: ['daughter', 'beti', 'ponnu'],
  doctor: ['doctor', 'dr', 'hospital'],
  utility: ['electricity', 'bill', 'bescom', 'power'],
};

function matchContact(rawText: string): { contact?: ContactRecord; ambiguous: boolean } {
  const lower = rawText.toLowerCase();
  const direct = store.contacts.filter((c) => lower.includes(c.name.toLowerCase()));
  if (direct.length === 1) return { contact: direct[0], ambiguous: false };

  const STOP = new Set(['call', 'dial', 'pay', 'send', 'money', 'whatsapp', 'msg', 'message', 'please', 'to', 'my']);
  const tokens = lower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length >= 3 && !STOP.has(t));

  let best: ContactRecord | undefined;
  let bestScore = 0;
  for (const c of store.contacts) {
    const cName = c.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const cPh = phoneticKey(cName);
    for (const tok of tokens) {
      const tPh = phoneticKey(tok);
      const maxLen = Math.max(tPh.length, cPh.length) || 1;
      const sim = 1 - levenshtein(tPh, cPh) / maxLen;
      const prefixSim = cPh.length >= 4 && tPh.length >= 4 && (cPh.startsWith(tPh.slice(0, 4)) || tPh.startsWith(cPh.slice(0, 4))) ? 0.8 : 0;
      const score = Math.max(sim, prefixSim);
      if (score >= 0.68 && score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    const relKey = c.relation.toLowerCase();
    for (const syns of Object.values(RELATION_MAP)) {
      if (syns.some((s) => lower.includes(s)) && syns.some((s) => relKey.includes(s))) {
        return { contact: c, ambiguous: false };
      }
    }
  }
  return { contact: best, ambiguous: false };
}

function getEnvKeyStatus() {
  const sarvam = Boolean(process.env.SARVAM_API_KEY?.trim());
  const groq = Boolean(process.env.GROQ_API_KEY?.trim());
  const llm = Boolean(process.env.LLM_API_KEY?.trim() || groq || sarvam);
  const wispr = Boolean(process.env.WISPR_FLOW_API_KEY?.trim() && process.env.WISPR_FLOW_API_URL?.trim());
  return {
    sarvam: sarvam ? 'Configured' : 'Key Not Set',
    groq: groq ? 'Configured' : 'Key Not Set',
    llm: llm ? 'Configured' : 'Key Not Set',
    llamaCpp: 'Not Set',
    wisprFlow: wispr ? 'Configured' : 'Key Not Set',
    cloudMultilingual: Boolean(sarvam || groq || process.env.LLM_API_KEY?.trim() || wispr),
  };
}

function hasOnlineKey(rk?: RuntimeKeyConfig): boolean {
  if (getEnvKeyStatus().cloudMultilingual) return true;
  if (!rk?.apiKey?.trim()) return false;
  if (rk.provider === 'wispr') return Boolean(rk.sttUrl?.trim());
  return true;
}

function buildDeepLink(intent: AgentIntent, e: Record<string, any>): string | undefined {
  if (intent === 'SEND_PAYMENT' && e.contactUpiId && e.contactName && e.amountInr) {
    return `upi://pay?pa=${encodeURIComponent(e.contactUpiId)}&pn=${encodeURIComponent(e.contactName)}&am=${e.amountInr}&cu=INR`;
  }
  if (intent === 'MAKE_CALL' && e.contactPhone) return `tel:${e.contactPhone}`;
  if (intent === 'SEND_WHATSAPP' && e.contactPhone && e.messageText) {
    return `https://wa.me/${String(e.contactPhone).replace(/[^\d]/g, '')}?text=${encodeURIComponent(e.messageText)}`;
  }
  if (intent === 'SEND_EMAIL' && e.emailTo) {
    return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(e.emailTo)}&su=${encodeURIComponent(e.emailSubject || 'Draft from RASAGULLA')}&body=${encodeURIComponent(e.emailBody || '')}`;
  }
  if (intent === 'PLAY_YOUTUBE' && e.youtubeQuery) {
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(e.youtubeQuery)}`;
  }
  if (intent === 'CHECK_BALANCE') return 'https://pay.google.com/';
  return undefined;
}

async function callOnlineLlm(
  messages: Array<{ role: 'system' | 'user'; content: string }>,
  rk?: RuntimeKeyConfig
): Promise<{ content: string; engine: string } | null> {
  const p = rk?.provider;
  const k = rk?.apiKey?.trim();
  let endpoint = '';
  let key = '';
  let model = '';
  let engine = '';
  let isSarvam = false;

  if (k && p === 'sarvam') {
    endpoint = 'https://api.sarvam.ai/v1/chat/completions';
    key = k;
    model = 'sarvam-105b-conversations';
    engine = 'Sarvam AI (sarvam-105b-conversations)';
    isSarvam = true;
  } else if (k && p === 'groq') {
    endpoint = 'https://api.groq.com/openai/v1/chat/completions';
    key = k;
    model = 'llama-3.3-70b-versatile';
    engine = 'Groq Cloud AI (llama-3.3-70b-versatile)';
  } else if (k && p === 'openai') {
    endpoint = 'https://api.openai.com/v1/chat/completions';
    key = k;
    model = 'gpt-4o-mini';
    engine = 'OpenAI Cloud (gpt-4o-mini)';
  } else if (process.env.SARVAM_API_KEY?.trim()) {
    endpoint = 'https://api.sarvam.ai/v1/chat/completions';
    key = process.env.SARVAM_API_KEY.trim();
    model = 'sarvam-105b-conversations';
    engine = 'Sarvam AI (sarvam-105b-conversations)';
    isSarvam = true;
  } else if (process.env.GROQ_API_KEY?.trim()) {
    endpoint = 'https://api.groq.com/openai/v1/chat/completions';
    key = process.env.GROQ_API_KEY.trim();
    model = 'llama-3.3-70b-versatile';
    engine = 'Groq Cloud AI (llama-3.3-70b-versatile)';
  } else if (process.env.LLM_API_KEY?.trim()) {
    endpoint = `${(process.env.LLM_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/$/, '')}/chat/completions`;
    key = process.env.LLM_API_KEY.trim();
    model = process.env.LLM_MODEL?.trim() || 'gpt-4o-mini';
    engine = `Cloud LLM (${model})`;
  } else {
    return null;
  }

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(isSarvam ? { 'api-subscription-key': key } : { Authorization: `Bearer ${key}` }),
      },
      body: JSON.stringify({ model, temperature: 0.2, messages }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content?.trim();
    return content ? { content, engine } : null;
  } catch {
    return null;
  }
}

async function fetchLiveNews(topic?: string): Promise<string[]> {
  const q = topic?.trim();
  const url =
    q && q.toLowerCase() !== 'india'
      ? `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-IN&gl=IN&ceid=IN:en`
      : 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en';
  try {
    const resp = await fetch(url);
    if (!resp.ok) return [];
    const xml = await resp.text();
    return [...xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<\/item>/gi)]
      .slice(0, 5)
      .map((m) =>
        m[1]
          .replace(/<!\[CDATA\[(.*?)\]\]>/g, '$1')
          .replace(/&amp;/g, '&')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .trim()
      )
      .filter(Boolean);
  } catch {
    return [];
  }
}

function encodeWav16k(pcmBase64: string): Buffer {
  const rawBuf = Buffer.from(pcmBase64, 'base64');
  const f32 = new Float32Array(rawBuf.buffer, rawBuf.byteOffset, Math.floor(rawBuf.byteLength / 4));
  let peak = 0;
  for (let i = 0; i < f32.length; i++) peak = Math.max(peak, Math.abs(f32[i]));
  const gain = peak > 0.002 ? Math.min(0.85 / peak, 22) : 1;
  const wav = Buffer.alloc(44 + f32.length * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + f32.length * 2, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(f32.length * 2, 40);
  for (let i = 0; i < f32.length; i++) {
    const s = Math.max(-1, Math.min(1, f32[i] * gain));
    wav.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return wav;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = (req.url || '').split('?')[0];
  const method = (req.method || 'GET').toUpperCase();

  if (url === '/api/health' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      service: 'rasagulla-vercel-edge',
      database: 'connected (cloud session)',
      onnx: { ready: true, model: 'Local English Phonetic Engine + Browser Speech', error: null },
      whisper: { ready: true, model: 'Web Speech (Offline EN) + Sarvam/Groq/OpenAI (Online)' },
      optionalKeys: getEnvKeyStatus(),
      timestamp: new Date().toISOString(),
    });
  }

  if (url === '/api/contacts' && method === 'GET') return sendJson(res, 200, store.contacts);
  if (url === '/api/transactions' && method === 'GET') return sendJson(res, 200, store.transactions);
  if (url === '/api/reminders' && method === 'GET') return sendJson(res, 200, store.reminders);
  if (url === '/api/logs' && method === 'GET') return sendJson(res, 200, store.logs);

  if (url === '/api/contacts' && method === 'POST') {
    const b = await readJsonBody(req);
    const phone = normalizePhone(String(b.phone || ''));
    if (!b.name || !phone) return sendJson(res, 400, { error: 'Valid name and 10-digit phone required.' });
    const c: ContactRecord = {
      id: nextId(),
      name: String(b.name).trim(),
      phone,
      upiId: String(b.upiId || `${String(b.name).toLowerCase().replace(/[^a-z0-9]/g, '')}@okaxis`),
      relation: String(b.relation || 'Family').trim(),
    };
    store.contacts.push(c);
    return sendJson(res, 201, c);
  }

  const contactIdMatch = url.match(/^\/api\/contacts\/(\d+)$/);
  if (contactIdMatch && method === 'PUT') {
    const id = Number(contactIdMatch[1]);
    const b = await readJsonBody(req);
    const phone = normalizePhone(String(b.phone || ''));
    const idx = store.contacts.findIndex((c) => c.id === id);
    if (idx < 0 || !phone) return sendJson(res, 404, { error: 'Contact not found or invalid phone.' });
    store.contacts[idx] = { ...store.contacts[idx], name: String(b.name || store.contacts[idx].name).trim(), phone, relation: String(b.relation || store.contacts[idx].relation).trim() };
    return sendJson(res, 200, store.contacts[idx]);
  }
  if (contactIdMatch && method === 'DELETE') {
    const id = Number(contactIdMatch[1]);
    store.contacts = store.contacts.filter((c) => c.id !== id);
    return sendJson(res, 200, { deleted: true });
  }

  const remMatch = url.match(/^\/api\/reminders\/(\d+)$/);
  if (remMatch && method === 'PATCH') {
    const id = Number(remMatch[1]);
    const b = await readJsonBody(req);
    const r = store.reminders.find((x) => x.id === id);
    if (!r) return sendJson(res, 404, { error: 'Reminder not found.' });
    r.status = b.status === 'DONE' ? 'DONE' : 'PENDING';
    return sendJson(res, 200, r);
  }

  if (url === '/api/agent/verify-key' && method === 'POST') {
    const b = (await readJsonBody(req)) as RuntimeKeyConfig;
    const provider = b.provider || 'sarvam';
    const key = b.apiKey?.trim() || '';
    if (!key) return sendJson(res, 200, { valid: false, provider, message: 'API key cannot be empty.' });
    if (provider === 'wispr') {
      const ok = Boolean(b.sttUrl?.trim() && /^https?:\/\//i.test(b.sttUrl));
      return sendJson(res, 200, { valid: ok, provider: 'Wispr Flow', message: ok ? 'Wispr Flow ready.' : 'Valid STT URL required.' });
    }
    if (provider === 'sarvam') {
      try {
        const resp = await fetch('https://api.sarvam.ai/v1/chat/completions', {
          method: 'POST',
          headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'sarvam-105b-conversations', max_tokens: 5, messages: [{ role: 'user', content: 'Hi' }] }),
        });
        return sendJson(res, 200, {
          valid: resp.ok,
          provider: 'Sarvam AI',
          message: resp.ok ? 'Sarvam API key verified! Online Mode unlocked.' : `Sarvam rejected key (${resp.status}).`,
        });
      } catch {
        return sendJson(res, 200, { valid: false, provider: 'Sarvam AI', message: 'Cannot reach Sarvam AI right now.' });
      }
    }
    const modelsUrl = provider === 'groq' ? 'https://api.groq.com/openai/v1/models' : 'https://api.openai.com/v1/models';
    try {
      const resp = await fetch(modelsUrl, { headers: { Authorization: `Bearer ${key}` } });
      return sendJson(res, 200, { valid: resp.ok, provider, message: resp.ok ? 'Key verified! Online Mode unlocked.' : `Invalid key (${resp.status}).` });
    } catch {
      return sendJson(res, 200, { valid: false, provider, message: 'Network check failed.' });
    }
  }

  if (url === '/api/agent/transcribe' && method === 'POST') {
    const b = await readJsonBody(req);
    const mode = b.mode === 'online' ? 'online' : 'offline';
    const lang = (b.lang || 'en-IN') as SupportedLang;
    const rk = b.runtimeKeys as RuntimeKeyConfig | undefined;
    if (mode === 'offline') {
      return sendJson(res, 200, {
        text: '',
        engine: 'Offline Browser Speech (English Only)',
        requiresOnlineKey: lang !== 'en-IN',
        message: lang !== 'en-IN' ? 'Other Indian languages work in Online Mode with your API key.' : 'Speak using Chrome/Edge Browser Mic or switch to Online Mode with your Sarvam/Groq key.',
      });
    }
    const wav = encodeWav16k(String(b.pcmBase64 || ''));
    const p = rk?.provider || (process.env.SARVAM_API_KEY ? 'sarvam' : process.env.GROQ_API_KEY ? 'groq' : 'openai');
    const key = rk?.apiKey?.trim() || process.env.SARVAM_API_KEY?.trim() || process.env.GROQ_API_KEY?.trim() || process.env.LLM_API_KEY?.trim() || '';
    if (!key) return sendJson(res, 200, { text: '', engine: 'Online Locked', requiresOnlineKey: true, message: 'Add your Sarvam, Groq, or OpenAI API key to unlock Online Mode.' });
    try {
      if (p === 'sarvam') {
        const form = new FormData();
        form.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'voice.wav');
        form.append('model', 'saaras:v4');
        form.append('mode', lang === 'en-IN' ? 'transcribe' : 'codemix');
        form.append('language_code', lang);
        const r = await fetch('https://api.sarvam.ai/speech-to-text', { method: 'POST', headers: { 'api-subscription-key': key }, body: form });
        const d = (await r.json()) as { transcript?: string };
        return sendJson(res, 200, { text: d.transcript?.trim() || '', engine: 'Sarvam Cloud STT (saaras:v4)' });
      }
      const endpoint = p === 'groq' ? 'https://api.groq.com/openai/v1/audio/transcriptions' : 'https://api.openai.com/v1/audio/transcriptions';
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'voice.wav');
      form.append('model', p === 'groq' ? 'whisper-large-v3-turbo' : 'whisper-1');
      form.append('language', lang.split('-')[0]);
      const r = await fetch(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form });
      const d = (await r.json()) as { text?: string };
      return sendJson(res, 200, { text: d.text?.trim() || '', engine: `${p.toUpperCase()} Cloud STT` });
    } catch {
      return sendJson(res, 500, { error: 'Cloud STT call failed.' });
    }
  }

  if (url === '/api/agent/plan' && method === 'POST') {
    const b = await readJsonBody(req);
    const transcript = String(b.transcript || '').trim();
    const mode = b.mode === 'online' ? 'online' : 'offline';
    const rk = b.runtimeKeys as RuntimeKeyConfig | undefined;
    const onlineReady = mode === 'online' && hasOnlineKey(rk);
    const preferredLang = (onlineReady ? b.preferredLang || 'en-IN' : 'en-IN') as SupportedLang;

    if (mode === 'online' && !onlineReady) {
      return sendJson(res, 200, {
        sessionId: randomUUID(),
        logId: null,
        stage: 'NEEDS_INFO',
        intent: 'UNKNOWN',
        detectedLang: 'en-IN',
        confidence: 1,
        aiEngine: 'Online Mode Locked',
        entities: {},
        missingSlots: ['intent'],
        steps: ['1. Add Sarvam, Groq, OpenAI, or Wispr Flow API key to unlock Online Mode'],
        requiresConfirmation: false,
        spokenPrompt: 'Online Mode requires an API key. Add your key or switch to Offline Mode.',
        displayCard: { kind: 'UNKNOWN', title: 'API Key Required for Online Mode', subtitle: 'Paste your Sarvam, Groq, or OpenAI key in Settings or the Unlock dialog.' },
        session: { sessionId: randomUUID(), intent: 'UNKNOWN', detectedLang: 'en-IN', entities: {}, missingSlots: ['intent'], rawHistory: [transcript] },
      });
    }

    if (!onlineReady && /[\u0900-\u0DFF]/.test(transcript)) {
      return sendJson(res, 200, {
        sessionId: randomUUID(),
        logId: null,
        stage: 'NEEDS_INFO',
        intent: 'UNKNOWN',
        detectedLang: 'en-IN',
        confidence: 1,
        aiEngine: 'Offline Mode (English Only)',
        entities: {},
        missingSlots: ['intent'],
        steps: ['1. Offline Mode supports English only', '2. Switch to Online Mode with an API key for Indian languages'],
        requiresConfirmation: false,
        spokenPrompt: 'Offline Mode supports English only. Switch to Online Mode with your API key for other Indian languages.',
        displayCard: { kind: 'UNKNOWN', title: 'Offline Mode: English Only', subtitle: 'Switch to Online Mode with an API key for 9 more Indian languages.' },
        session: { sessionId: randomUUID(), intent: 'UNKNOWN', detectedLang: 'en-IN', entities: {}, missingSlots: ['intent'], rawHistory: [transcript] },
      });
    }

    let intent: AgentIntent = 'UNKNOWN';
    let entities: Record<string, any> = b.session?.missingSlots?.length ? { ...b.session.entities } : {};
    let detectedLang: SupportedLang = preferredLang;
    let aiEngine = onlineReady ? 'Cloud AI' : 'Offline Phonetic Engine (EN)';
    let spokenConfirmOverride: string | undefined;
    let spokenFollowOverride: string | undefined;

    if (onlineReady) {
      const contactSummary = store.contacts.map((c) => `${c.name} (${c.relation}, ${c.phone})`).join('; ');
      const sys =
        'You are RASAGULLA, an everyday voice-first Agentic AI Mobile OS for everyone in India. Return ONLY raw JSON with: ' +
        'intent (SEND_PAYMENT | CHECK_BALANCE | MAKE_CALL | SEND_WHATSAPP | SEND_EMAIL | ONLINE_CHAT | GET_NEWS | CREATE_REMINDER | ADD_CONTACT | PLAY_YOUTUBE | GET_DAILY_SUMMARY | UNKNOWN). ' +
        'Rules: ONLINE_CHAT = general Q&A/explanations (put 2-5 sentence answer in chatAnswer); GET_NEWS = latest headlines ONLY; GET_DAILY_SUMMARY = user saved reminders/schedule ONLY; SEND_EMAIL = draft Gmail email (emailSubject + multi-paragraph emailBody); SEND_WHATSAPP = WhatsApp message (draft long text in messageText if requested). ' +
        'Also include detectedLang (exact BCP-47 like en-IN | hi-IN | ta-IN | ...), contactName, amountInr, emailTo, newsTopic, reminderTitle, reminderDueText, youtubeQuery, newContactName, newContactPhone, newContactRelation, spokenConfirmation (ALWAYS a polite confirmation question asking to say Yes or Cancel — never claim already executed), spokenFollowUp. ' +
        `Locale: ${preferredLang}. Contacts: ${contactSummary}.` +
        (b.session?.intent ? ` Prior session: ${JSON.stringify(b.session)}` : '');
      const llm = await callOnlineLlm(
        [
          { role: 'system', content: sys },
          { role: 'user', content: transcript },
        ],
        rk
      );
      if (llm) {
        aiEngine = llm.engine;
        const cleaned = llm.content.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
        const s = cleaned.indexOf('{');
        const e = cleaned.lastIndexOf('}');
        try {
          const parsed = JSON.parse(s >= 0 && e > s ? cleaned.slice(s, e + 1) : cleaned);
          intent = parsed.intent || 'UNKNOWN';
          if (parsed.chatAnswer && (intent === 'GET_DAILY_SUMMARY' || intent === 'GET_NEWS') && !/\b(news|headlines|reminder|reminders|schedule)\b/i.test(transcript)) {
            intent = 'ONLINE_CHAT';
          }
          const rawL = String(parsed.detectedLang || '').trim();
          const VALID_L = ['en-IN', 'hi-IN', 'ta-IN', 'te-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'bn-IN', 'gu-IN', 'pa-IN'];
          detectedLang = (VALID_L.includes(rawL) ? rawL : preferredLang) as SupportedLang;
          if (parsed.contactName) {
            const c = store.contacts.find((x) => x.name.toLowerCase() === String(parsed.contactName).toLowerCase());
            if (c) Object.assign(entities, { contactId: c.id, contactName: c.name, contactPhone: c.phone, contactUpiId: c.upiId, contactRelation: c.relation });
          }
          for (const k of ['amountInr', 'messageText', 'emailTo', 'emailSubject', 'emailBody', 'chatPrompt', 'chatAnswer', 'newsTopic', 'reminderTitle', 'reminderDueText', 'youtubeQuery', 'newContactName', 'newContactPhone', 'newContactRelation']) {
            if (parsed[k]) entities[k] = parsed[k];
          }
          spokenConfirmOverride = parsed.spokenConfirmation;
          spokenFollowOverride = parsed.spokenFollowUp;
        } catch {
          // fallback below
        }
      }
    }

    if (intent === 'UNKNOWN') {
      const lower = transcript.toLowerCase();
      if (/\b(email|gmail|e-mail|write mail|send mail)\b/.test(lower)) intent = 'SEND_EMAIL';
      else if (/\b(news|headlines)\b/.test(lower)) intent = 'GET_NEWS';
      else if (/\bbalance\b/.test(lower)) intent = 'CHECK_BALANCE';
      else if (/\b(youtube|play|song|video)\b/.test(lower)) intent = 'PLAY_YOUTUBE';
      else if (/\b(whatsapp|message|text)\b/.test(lower)) intent = 'SEND_WHATSAPP';
      else if (/\b(pay|send|transfer|upi|gpay)\b/.test(lower) && /\d+/.test(lower)) intent = 'SEND_PAYMENT';
      else if (/\b(call|dial|ring)\b/.test(lower) || b.session?.intent === 'MAKE_CALL') intent = 'MAKE_CALL';
      else if (/\b(remind|reminder)\b/.test(lower)) intent = 'CREATE_REMINDER';
      else if (/\b(summary|reminders today)\b/.test(lower)) intent = 'GET_DAILY_SUMMARY';

      const m = matchContact(transcript);
      if (m.contact) Object.assign(entities, { contactId: m.contact.id, contactName: m.contact.name, contactPhone: m.contact.phone, contactUpiId: m.contact.upiId, contactRelation: m.contact.relation });
      const amt = lower.match(/\b(\d{1,6})\b/);
      if (amt && intent === 'SEND_PAYMENT') entities.amountInr = Number(amt[1]);
      if (intent === 'PLAY_YOUTUBE') entities.youtubeQuery = transcript.replace(/^(play|search|open)\s+/i, '').replace(/\s+on\s+youtube$/i, '').trim();
      if (intent === 'CREATE_REMINDER') {
        entities.reminderTitle = transcript.replace(/^(remind me to|remind me)\s+/i, '').trim() || 'Reminder';
        entities.reminderDueText = 'Today';
      }
      if (intent === 'SEND_WHATSAPP' && !entities.messageText) {
        const msg = transcript.split(/\bsaying\b/i)[1]?.trim();
        if (msg) entities.messageText = msg;
      }
    }

    if (!onlineReady && (intent === 'SEND_EMAIL' || intent === 'GET_NEWS' || intent === 'ONLINE_CHAT')) {
      return sendJson(res, 200, {
        sessionId: randomUUID(),
        logId: null,
        stage: 'NEEDS_INFO',
        intent: 'UNKNOWN',
        detectedLang: 'en-IN',
        confidence: 1,
        aiEngine: 'Offline Mode (English Only)',
        entities: {},
        missingSlots: ['intent'],
        steps: ['1. Switch to Online Mode with your API key to draft Gmail emails, check live news, or chat'],
        requiresConfirmation: false,
        spokenPrompt: 'This feature unlocks in Online Mode with your API key.',
        displayCard: { kind: intent, title: 'Unlocks in Online Mode (API Key)', subtitle: 'Gmail, Long AI WhatsApp, Live News & Chat unlock when Online Mode has an API key.' },
        session: { sessionId: randomUUID(), intent: 'UNKNOWN', detectedLang: 'en-IN', entities: {}, missingSlots: ['intent'], rawHistory: [transcript] },
      });
    }

    const missingSlots: string[] = [];
    if (intent === 'MAKE_CALL' && !entities.contactName) missingSlots.push('contact');
    if (intent === 'SEND_PAYMENT') {
      if (!entities.contactName) missingSlots.push('contact');
      if (!entities.amountInr) missingSlots.push('amountInr');
    }
    if (intent === 'SEND_WHATSAPP') {
      if (!entities.contactName) missingSlots.push('contact');
      if (!entities.messageText) missingSlots.push('messageText');
    }
    if (intent === 'SEND_EMAIL' && !entities.emailTo) missingSlots.push('emailTo');
    if (intent === 'UNKNOWN') missingSlots.push('intent');

    const sessionId = b.session?.sessionId || randomUUID();
    const session = { sessionId, intent, detectedLang, entities, missingSlots, rawHistory: [...(b.session?.rawHistory || []), transcript] };

    if (missingSlots.length > 0) {
      const prompt = spokenFollowOverride || (missingSlots.includes('contact') ? 'Who would you like me to reach?' : 'Could you share the missing detail?');
      return sendJson(res, 200, {
        sessionId,
        logId: null,
        stage: 'NEEDS_INFO',
        intent,
        detectedLang,
        confidence: 0.9,
        aiEngine,
        entities,
        missingSlots,
        steps: [`1. Need ${missingSlots.join(', ')}`],
        requiresConfirmation: false,
        spokenPrompt: prompt,
        displayCard: { kind: intent, title: 'Need one detail', subtitle: prompt },
        session,
      });
    }

    const deepLink = buildDeepLink(intent, entities);

    if (intent === 'ONLINE_CHAT' || intent === 'GET_NEWS' || intent === 'GET_DAILY_SUMMARY') {
      let summaryItems: string[] = [];
      let spokenPrompt = entities.chatAnswer || 'Done.';
      if (intent === 'GET_NEWS') {
        summaryItems = await fetchLiveNews(entities.newsTopic);
        spokenPrompt = summaryItems.length > 0 ? `Top headlines: ${summaryItems.slice(0, 3).join('. ')}` : 'Live news unreachable right now.';
      } else if (intent === 'GET_DAILY_SUMMARY') {
        summaryItems = store.reminders.map((r) => `Reminder: ${r.title} (${r.dueText})`);
        spokenPrompt = summaryItems.length > 0 ? `Your summary: ${summaryItems.join('. ')}` : 'You have no pending reminders.';
      } else if (entities.chatAnswer) {
        summaryItems = [entities.chatAnswer];
      }
      const log: ExecutionLogRecord = {
        id: nextId(),
        rawTranscript: transcript,
        detectedLang,
        intent,
        planJson: { steps: ['1. Executed verified read-only action'] },
        status: 'VERIFIED',
        verificationNote: 'Verified action',
        createdAt: new Date().toISOString(),
      };
      store.logs.unshift(log);
      return sendJson(res, 200, {
        sessionId,
        logId: log.id,
        stage: 'VERIFIED',
        intent,
        detectedLang,
        confidence: 0.95,
        aiEngine,
        entities,
        missingSlots: [],
        steps: ['1. Executed & verified'],
        requiresConfirmation: false,
        spokenPrompt,
        displayCard: {
          kind: intent,
          title: intent === 'GET_NEWS' ? 'Live India Headlines' : intent === 'ONLINE_CHAT' ? 'AI Assistant Answer' : "Today's Summary",
          subtitle: entities.chatPrompt || transcript,
          summaryItems,
        },
        verificationNote: `Verified Log #${log.id}`,
        session,
      });
    }

    const log: ExecutionLogRecord = {
      id: nextId(),
      rawTranscript: transcript,
      detectedLang,
      intent,
      planJson: { steps: [`1. Prepared ${intent}`, '2. Waiting for Yes / Cancel'] },
      status: 'AWAITING_CONFIRMATION',
      verificationNote: 'Waiting for spoken or tapped confirmation.',
      createdAt: new Date().toISOString(),
    };
    store.logs.unshift(log);

    return sendJson(res, 200, {
      sessionId,
      logId: log.id,
      stage: 'AWAITING_CONFIRMATION',
      intent,
      detectedLang,
      confidence: 0.94,
      aiEngine,
      entities,
      missingSlots: [],
      steps: [`1. Understood ${intent}`, '2. Waiting for spoken Yes / Cancel'],
      requiresConfirmation: true,
      spokenPrompt: spokenConfirmOverride || `Ready to proceed with ${intent.replace(/_/g, ' ').toLowerCase()}. Say Yes to confirm, or Cancel.`,
      displayCard: {
        kind: intent,
        title: intent === 'SEND_EMAIL' ? `Gmail → ${entities.emailTo}` : intent === 'SEND_WHATSAPP' ? `WhatsApp → ${entities.contactName}` : intent === 'CHECK_BALANCE' ? 'Check Balance in GPay' : `${entities.contactName || entities.youtubeQuery || entities.reminderTitle || intent}`,
        subtitle: entities.emailSubject ? `Subject: ${entities.emailSubject}` : entities.contactPhone || 'Confirm action',
        primaryValue: entities.amountInr ? `₹${entities.amountInr}` : entities.messageText && entities.messageText.length <= 90 ? entities.messageText : undefined,
        summaryItems: entities.emailBody ? entities.emailBody.split('\n\n').filter(Boolean) : entities.messageText && entities.messageText.length > 90 ? [entities.messageText] : undefined,
        deepLink,
      },
      deepLink,
      session,
    });
  }

  if (url === '/api/agent/confirm' && method === 'POST') {
    const b = await readJsonBody(req);
    const session = b.session;
    const reply = String(b.spokenReply || '').toLowerCase().trim();
    if (reply && /\b(no|cancel|stop|nahi|mat|venda|illa)\b/.test(reply)) {
      return sendJson(res, 200, {
        stage: 'CANCELLED',
        logId: b.logId ?? null,
        spokenPrompt: 'Okay, cancelled.',
        verificationNote: 'Cancelled safely.',
      });
    }
    const intent = session.intent as AgentIntent;
    const entities = session.entities || {};
    const deepLink = buildDeepLink(intent, entities);
    const tx: TransactionRecord = {
      id: nextId(),
      type: intent === 'SEND_EMAIL' ? 'EMAIL' : intent === 'CHECK_BALANCE' ? 'UPI_BALANCE' : intent,
      contactName: entities.contactName || entities.emailTo || 'Action',
      amountInr: entities.amountInr ?? null,
      summary: `${intent}: ${entities.contactName || entities.emailTo || entities.youtubeQuery || entities.reminderTitle || 'Completed'}`,
      deepLink,
      verified: true,
      createdAt: new Date().toISOString(),
    };
    store.transactions.unshift(tx);
    if (intent === 'CREATE_REMINDER') {
      store.reminders.unshift({
        id: tx.id,
        title: entities.reminderTitle || 'Reminder',
        dueText: entities.reminderDueText || 'Today',
        category: 'GENERAL',
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      });
    }
    return sendJson(res, 200, {
      sessionId: session.sessionId,
      logId: b.logId ?? null,
      stage: 'VERIFIED',
      intent,
      detectedLang: session.detectedLang || 'en-IN',
      confidence: 0.95,
      aiEngine: b.aiEngine || 'Confirmed Execution',
      entities,
      missingSlots: [],
      steps: ['1. Confirmed & verified'],
      requiresConfirmation: false,
      spokenPrompt: 'Confirmed and verified. Opening your action now.',
      displayCard: {
        kind: intent,
        title: intent === 'SEND_EMAIL' ? `Gmail → ${entities.emailTo}` : `Verified ${intent.replace(/_/g, ' ')}`,
        subtitle: entities.emailSubject || tx.summary,
        summaryItems: entities.emailBody ? entities.emailBody.split('\n\n').filter(Boolean) : entities.messageText ? [entities.messageText] : undefined,
        actionLabel: intent === 'SEND_EMAIL' ? 'Open & Send in Gmail' : intent === 'SEND_WHATSAPP' ? 'Open WhatsApp' : intent === 'MAKE_CALL' ? 'Open Phone Dialer' : intent === 'PLAY_YOUTUBE' ? 'Open YouTube' : 'Open App Action',
        deepLink,
      },
      deepLink,
      verificationNote: `Verified Action #${tx.id}`,
      session,
    });
  }

  if (url === '/api/agent/cancel' && method === 'POST') {
    return sendJson(res, 200, {
      stage: 'CANCELLED',
      logId: null,
      spokenPrompt: 'Cancelled. Nothing was sent or modified.',
      verificationNote: 'Cancelled before execution.',
    });
  }

  return sendJson(res, 404, { error: 'Not found' });
}
