import type {
  AgentIntent,
  AgentSessionState,
  ContactRecord,
  OperatingMode,
  RuntimeKeyConfig,
  SupportedLang,
} from '../types/agent.js';

export interface LlmTurnPlan {
  intent: AgentIntent;
  detectedLang?: SupportedLang;
  contactName?: string;
  amountInr?: number;
  messageText?: string;
  emailTo?: string;
  emailSubject?: string;
  emailBody?: string;
  chatPrompt?: string;
  chatAnswer?: string;
  newsTopic?: string;
  reminderTitle?: string;
  reminderDueText?: string;
  youtubeQuery?: string;
  newContactName?: string;
  newContactPhone?: string;
  newContactRelation?: string;
  spokenConfirmation?: string;
  spokenFollowUp?: string;
}

function getLlmConfig(runtimeKeys?: RuntimeKeyConfig, mode: OperatingMode = 'online') {
  if (mode === 'offline') return null;

  const rtProvider = runtimeKeys?.provider;
  const rtKey = runtimeKeys?.apiKey?.trim();
  if (rtKey) {
    if (rtProvider === 'sarvam') {
      return {
        endpoint: 'https://api.sarvam.ai/v1/chat/completions',
        apiKey: rtKey,
        model: 'sarvam-105b-conversations',
        engineLabel: 'Sarvam AI (sarvam-105b-conversations)',
        isSarvam: true,
      };
    }
    if (rtProvider === 'groq') {
      return {
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        apiKey: rtKey,
        model: 'llama-3.3-70b-versatile',
        engineLabel: 'Groq Cloud AI (llama-3.3-70b-versatile)',
        isSarvam: false,
      };
    }
    if (rtProvider === 'openai') {
      return {
        endpoint: 'https://api.openai.com/v1/chat/completions',
        apiKey: rtKey,
        model: 'gpt-4o-mini',
        engineLabel: 'OpenAI Cloud (gpt-4o-mini)',
        isSarvam: false,
      };
    }
  }

  const llamaUrl = process.env.LLAMA_CPP_URL?.trim();
  const sarvamKey = process.env.SARVAM_API_KEY?.trim();
  const apiKey = process.env.LLM_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!llamaUrl && !sarvamKey && !apiKey && !groqKey) return null;

  if (llamaUrl) {
    const model = process.env.LLM_MODEL?.trim() || 'local-model';
    return {
      endpoint: `${llamaUrl.replace(/\/$/, '')}/chat/completions`,
      apiKey,
      model,
      engineLabel: `Local LLM (${model})`,
      isSarvam: false,
    };
  }

  if (sarvamKey && !apiKey && !groqKey) {
    const model = process.env.LLM_MODEL?.trim() || 'sarvam-105b-conversations';
    return {
      endpoint: 'https://api.sarvam.ai/v1/chat/completions',
      apiKey: sarvamKey,
      model,
      engineLabel: `Sarvam AI (${model})`,
      isSarvam: true,
    };
  }

  if (groqKey && !apiKey) {
    const model = process.env.LLM_MODEL?.trim() || 'llama-3.3-70b-versatile';
    return {
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: groqKey,
      model,
      engineLabel: `Groq Cloud AI (${model})`,
      isSarvam: false,
    };
  }

  const baseUrl = process.env.LLM_BASE_URL?.trim() || 'https://api.openai.com/v1';
  const model = process.env.LLM_MODEL?.trim() || 'gpt-4o-mini';
  return {
    endpoint: `${baseUrl.replace(/\/$/, '')}/chat/completions`,
    apiKey,
    model,
    engineLabel: `Cloud LLM (${model})`,
    isSarvam: false,
  };
}

export async function verifyRuntimeApiKey(
  runtimeKeys: RuntimeKeyConfig
): Promise<{ valid: boolean; provider: string; message: string }> {
  const provider = runtimeKeys.provider || 'sarvam';
  const key = runtimeKeys.apiKey?.trim() || '';
  if (!key) {
    return { valid: false, provider, message: 'API key cannot be empty.' };
  }

  if (provider === 'wispr') {
    const sttUrl = runtimeKeys.sttUrl?.trim() || '';
    if (!sttUrl || !/^https?:\/\//i.test(sttUrl)) {
      return {
        valid: false,
        provider,
        message: 'Wispr Flow requires a valid HTTPS STT endpoint URL alongside the key.',
      };
    }
    return { valid: true, provider: 'Wispr Flow STT', message: 'Wispr Flow credentials ready.' };
  }

  if (provider === 'sarvam') {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const resp = await fetch('https://api.sarvam.ai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'api-subscription-key': key,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: 'sarvam-105b-conversations',
          max_tokens: 5,
          messages: [{ role: 'user', content: 'Hi' }],
        }),
      });
      clearTimeout(timer);
      if (!resp.ok) {
        return {
          valid: false,
          provider: 'Sarvam AI',
          message: `Sarvam rejected the API key (HTTP ${resp.status}). Please double-check it.`,
        };
      }
      return {
        valid: true,
        provider: 'Sarvam AI (Saaras v4 + Sarvam-105B)',
        message: 'Sarvam API key verified! Online Mode unlocked.',
      };
    } catch {
      return {
        valid: false,
        provider: 'Sarvam AI',
        message: 'Could not reach Sarvam API right now. Check your internet connection.',
      };
    }
  }

  const modelsUrl =
    provider === 'groq'
      ? 'https://api.groq.com/openai/v1/models'
      : 'https://api.openai.com/v1/models';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const resp = await fetch(modelsUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${key}` },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) {
      return {
        valid: false,
        provider,
        message: `${provider.toUpperCase()} rejected the API key (HTTP ${resp.status}). Please double-check it.`,
      };
    }
    return {
      valid: true,
      provider: provider === 'groq' ? 'Groq Cloud (Whisper Large v3 + Llama 3.3)' : 'OpenAI (Whisper + GPT-4o-mini)',
      message: 'API key verified! Online Mode is unlocked.',
    };
  } catch {
    return {
      valid: false,
      provider,
      message: 'Could not reach API provider right now. Check your internet connection.',
    };
  }
}

async function postChatJson(
  messages: Array<{ role: 'system' | 'user'; content: string }>,
  jsonMode: boolean,
  runtimeKeys?: RuntimeKeyConfig,
  mode: OperatingMode = 'online'
): Promise<{ content: string; engineLabel: string } | null> {
  const cfg = getLlmConfig(runtimeKeys, mode);
  if (!cfg) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 11000);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (cfg.apiKey) {
      if (cfg.isSarvam) {
        headers['api-subscription-key'] = cfg.apiKey;
      } else {
        headers.Authorization = `Bearer ${cfg.apiKey}`;
      }
    }

    const resp = await fetch(cfg.endpoint, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.model,
        temperature: jsonMode ? 0 : 0.35,
        ...(jsonMode && !cfg.isSarvam ? { response_format: { type: 'json_object' } } : {}),
        messages,
      }),
    });
    clearTimeout(timer);
    if (!resp.ok) return null;

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) return null;
    return { content, engineLabel: cfg.engineLabel };
  } catch {
    return null;
  }
}

function normalizeSupportedLang(code?: string, fallback: SupportedLang = 'en-IN'): SupportedLang {
  if (!code) return fallback;
  const trimmed = code.trim();
  const VALID: SupportedLang[] = ['en-IN', 'hi-IN', 'ta-IN', 'te-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'bn-IN', 'gu-IN', 'pa-IN'];
  if (VALID.includes(trimmed as SupportedLang)) return trimmed as SupportedLang;
  const shortMap: Record<string, SupportedLang> = {
    en: 'en-IN', english: 'en-IN',
    hi: 'hi-IN', hindi: 'hi-IN',
    ta: 'ta-IN', tamil: 'ta-IN',
    te: 'te-IN', telugu: 'te-IN',
    kn: 'kn-IN', kannada: 'kn-IN',
    ml: 'ml-IN', malayalam: 'ml-IN',
    mr: 'mr-IN', marathi: 'mr-IN',
    bn: 'bn-IN', bengali: 'bn-IN',
    gu: 'gu-IN', gujarati: 'gu-IN',
    pa: 'pa-IN', punjabi: 'pa-IN',
  };
  return shortMap[trimmed.toLowerCase()] || fallback;
}

export async function planWithConfiguredLlm(
  transcript: string,
  contacts: ContactRecord[],
  preferredLang?: SupportedLang,
  session?: AgentSessionState,
  mode: OperatingMode = 'online',
  runtimeKeys?: RuntimeKeyConfig
): Promise<{ result: LlmTurnPlan; engineLabel: string } | null> {
  if (mode === 'offline') return null;

  const contactSummary = contacts.map((c) => `${c.name} (${c.relation}, ${c.phone})`).join('; ');
  const systemPrompt =
    'You are RASAGULLA, an everyday voice-first Agentic AI Mobile OS for everyone in India (students, professionals, families, shopkeepers, and seniors). ' +
    'Return ONLY valid raw JSON with keys: intent, detectedLang, contactName, amountInr, messageText, emailTo, emailSubject, emailBody, chatPrompt, chatAnswer, newsTopic, reminderTitle, reminderDueText, youtubeQuery, newContactName, newContactPhone, newContactRelation, spokenConfirmation, spokenFollowUp. ' +
    'Strict intent rules: ' +
    'SEND_PAYMENT = user wants to transfer money or pay a bill (needs contactName & amountInr); ' +
    'CHECK_BALANCE = check own bank/UPI balance; ' +
    'MAKE_CALL = dial/call someone; ' +
    'SEND_WHATSAPP = send or draft a WhatsApp message (put full warm/detailed multi-sentence message in messageText when asked for a long message); ' +
    'SEND_EMAIL = write/draft/send an email or Gmail (put full Subject in emailSubject & complete multi-paragraph email in emailBody); ' +
    'ONLINE_CHAT = answer ANY general knowledge question, explanation, "explain X", "what is Y", coding/study/life advice (put clear 2-5 sentence answer in chatAnswer); ' +
    'GET_NEWS = user specifically asks for latest news or headlines; ' +
    'GET_DAILY_SUMMARY = user asks ONLY about their own pending reminders/schedule today; ' +
    'CREATE_REMINDER = create a new reminder/alarm; ADD_CONTACT = save new phone contact; PLAY_YOUTUBE = search/play video/song on YouTube. ' +
    'spokenConfirmation MUST ALWAYS be a question asking permission and telling the user to say Yes to confirm or Cancel (NEVER claim the action was already sent/dialed!). ' +
    'detectedLang MUST be one of exact BCP-47 strings: en-IN | hi-IN | ta-IN | te-IN | kn-IN | ml-IN | mr-IN | bn-IN | gu-IN | pa-IN. ' +
    `Preferred locale: ${preferredLang || 'en-IN'}. Known contacts: ${contactSummary}. ` +
    (session ? `Previous turn state: ${JSON.stringify({ intent: session.intent, entities: session.entities })}` : '');

  const reply = await postChatJson(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: transcript },
    ],
    true,
    runtimeKeys,
    mode
  );
  if (!reply) return null;

  try {
    const cleaned = reply.content
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    const jsonText =
      firstBrace >= 0 && lastBrace > firstBrace ? cleaned.slice(firstBrace, lastBrace + 1) : cleaned;
    const parsed = JSON.parse(jsonText) as LlmTurnPlan;
    if (!parsed.intent) return null;
    parsed.detectedLang = normalizeSupportedLang(parsed.detectedLang, preferredLang || 'en-IN');
    if (
      parsed.chatAnswer &&
      (parsed.intent === 'GET_DAILY_SUMMARY' || parsed.intent === 'GET_NEWS') &&
      !/\b(news|headlines|samachar|reminder|reminders|schedule|pending)\b/i.test(transcript)
    ) {
      parsed.intent = 'ONLINE_CHAT';
    }
    return { result: parsed, engineLabel: reply.engineLabel };
  } catch {
    return null;
  }
}

export async function summarizeNewsWithLlm(
  headlines: string[],
  topic: string,
  lang: SupportedLang,
  runtimeKeys?: RuntimeKeyConfig
): Promise<string | null> {
  if (headlines.length === 0) return null;
  const reply = await postChatJson(
    [
      {
        role: 'system',
        content:
          `Summarize these real news headlines about ${topic || 'India'} into 2-3 crisp, natural spoken sentences in locale ${lang}. Use ONLY the facts in the headlines.`,
      },
      {
        role: 'user',
        content: headlines.join('\n'),
      },
    ],
    false,
    runtimeKeys,
    'online'
  );
  return reply?.content ?? null;
}

export async function generateLlmSpokenOutcome(params: {
  lang: SupportedLang;
  intent: AgentIntent;
  actionSummary: string;
  mode?: OperatingMode;
  runtimeKeys?: RuntimeKeyConfig;
}): Promise<string | null> {
  if (params.mode === 'offline') return null;
  const reply = await postChatJson(
    [
      {
        role: 'system',
        content:
          `You are RASAGULLA, an everyday voice-first Mobile AI OS assistant. Reply in 1 short, clear spoken sentence in locale ${params.lang}. ` +
          'Never invent or change numbers, names, or amounts. Confirm the action cleanly.',
      },
      {
        role: 'user',
        content: `Intent: ${params.intent}. Verified fact: ${params.actionSummary}`,
      },
    ],
    false,
    params.runtimeKeys,
    params.mode || 'online'
  );
  return reply?.content ?? null;
}
