import { randomUUID } from 'node:crypto';
import { prisma } from '../db.js';
import { getConfirmationText } from '../i18n/responses.js';
import type {
  AgentIntent,
  AgentPlanResponse,
  AgentSessionState,
  ContactRecord,
  DynamicDisplayCard,
  ExtractedEntities,
  OperatingMode,
  RuntimeKeyConfig,
  SupportedLang,
} from '../types/agent.js';
import { buildActionDeepLink, cancelExecutionLog, executePlanAndVerify } from './executor.js';
import { planWithConfiguredLlm } from './llmClient.js';
import {
  detectLanguage,
  extractAmountInr,
  extractEmailAddress,
  extractPhoneNumber,
  extractReminderTime,
  extractReminderTitle,
  extractWhatsAppMessage,
  extractYouTubeQuery,
  isCancelPhrase,
  matchContact,
  parseUtteranceOffline,
} from './nluParser.js';

const READ_ONLY_INTENTS = new Set<AgentIntent>(['GET_DAILY_SUMMARY', 'ONLINE_CHAT', 'GET_NEWS']);
const ONLINE_ONLY_INTENTS = new Set<AgentIntent>(['SEND_EMAIL', 'ONLINE_CHAT', 'GET_NEWS']);

function hasRuntimeOrEnvOnlineKey(runtimeKeys?: RuntimeKeyConfig): boolean {
  const { cloudMultilingual } = getOptionalKeyStatus();
  if (cloudMultilingual) return true;
  if (runtimeKeys?.apiKey?.trim()) {
    if (runtimeKeys.provider === 'wispr') {
      return Boolean(runtimeKeys.sttUrl?.trim() || process.env.WISPR_FLOW_API_URL?.trim());
    }
    return true;
  }
  return false;
}

export function getOptionalKeyStatus() {
  const sarvamKey = Boolean(process.env.SARVAM_API_KEY?.trim());
  const groqKey = Boolean(process.env.GROQ_API_KEY?.trim());
  const llmKey = Boolean(process.env.LLM_API_KEY?.trim() || groqKey || sarvamKey);
  const llamaUrl = Boolean(process.env.LLAMA_CPP_URL?.trim());
  const wisprKey = Boolean(
    (process.env.WISPR_FLOW_API_KEY?.trim() && process.env.WISPR_FLOW_API_URL?.trim()) ||
      process.env.WISPR_FLOW_API_KEY?.trim() ||
      groqKey ||
      sarvamKey
  );
  const cloudMultilingual = Boolean(
    sarvamKey ||
      groqKey ||
      process.env.LLM_API_KEY?.trim() ||
      (process.env.WISPR_FLOW_API_KEY?.trim() && process.env.WISPR_FLOW_API_URL?.trim())
  );
  return {
    sarvam: sarvamKey ? 'Configured' : 'Key Not Set',
    llm: llmKey ? 'Configured' : 'Key Not Set',
    llamaCpp: llamaUrl ? 'Configured' : 'Not Set',
    wisprFlow: wisprKey ? 'Configured' : 'Key Not Set',
    groq: groqKey ? 'Configured' : 'Key Not Set',
    cloudMultilingual,
  };
}

function getMissingSlots(intent: AgentIntent, entities: ExtractedEntities): string[] {
  switch (intent) {
    case 'SEND_PAYMENT': {
      const missing: string[] = [];
      if (!entities.contactName || !entities.contactUpiId) missing.push('contact');
      if (!entities.amountInr || entities.amountInr <= 0) missing.push('amountInr');
      return missing;
    }
    case 'MAKE_CALL':
      return !entities.contactName || !entities.contactPhone ? ['contact'] : [];
    case 'SEND_WHATSAPP': {
      const missing: string[] = [];
      if (!entities.contactName || !entities.contactPhone) missing.push('contact');
      if (!entities.messageText) missing.push('messageText');
      return missing;
    }
    case 'SEND_EMAIL': {
      const missing: string[] = [];
      if (!entities.emailTo) missing.push('emailTo');
      if (!entities.emailBody) missing.push('emailBody');
      return missing;
    }
    case 'CREATE_REMINDER':
      return !entities.reminderTitle ? ['reminderTitle'] : [];
    case 'ADD_CONTACT': {
      const missing: string[] = [];
      if (!entities.newContactName) missing.push('newContactName');
      if (!entities.newContactPhone) missing.push('newContactPhone');
      return missing;
    }
    case 'PLAY_YOUTUBE':
      return !entities.youtubeQuery ? ['youtubeQuery'] : [];
    case 'CHECK_BALANCE':
    case 'GET_DAILY_SUMMARY':
    case 'ONLINE_CHAT':
    case 'GET_NEWS':
      return [];
    default:
      return ['intent'];
  }
}

function buildFollowUpPrompt(
  intent: AgentIntent,
  missingSlots: string[],
  entities: ExtractedEntities,
  transcript: string,
  ambiguousContact: boolean,
  turnCount: number
): string {
  if (intent === 'UNKNOWN') {
    return `I heard "${transcript}". Please say what you need: pay via GPay, check balance, call, WhatsApp, set a reminder, or play YouTube.`;
  }
  if (missingSlots.includes('contact')) {
    if (ambiguousContact) {
      return 'I found more than one matching contact. Please say their exact name or tap one below.';
    }
    if (turnCount >= 2) {
      return `I heard "${transcript}", which did not match a saved contact. Please tap a contact below or say a 10-digit mobile number.`;
    }
    if (intent === 'SEND_PAYMENT') return 'Who should I send the money to?';
    if (intent === 'MAKE_CALL') return 'Who would you like me to call?';
    if (intent === 'SEND_WHATSAPP') return 'Who should I send the WhatsApp message to?';
    return 'Which contact should I select?';
  }
  if (missingSlots.includes('amountInr')) {
    return `How many rupees should I send to ${entities.contactName}?`;
  }
  if (missingSlots.includes('messageText')) {
    return `What message should I send to ${entities.contactName} on WhatsApp?`;
  }
  if (missingSlots.includes('emailTo')) {
    return 'Which email address should I send this email to?';
  }
  if (missingSlots.includes('emailBody')) {
    return 'What should the email say? Tell me the topic or points to include.';
  }
  if (missingSlots.includes('reminderTitle')) {
    return 'What should I remind you about, and at what time?';
  }
  if (missingSlots.includes('newContactName')) {
    return 'What name should I save for this phone number?';
  }
  if (missingSlots.includes('newContactPhone')) {
    return `What 10-digit mobile number should I save for ${entities.newContactName}?`;
  }
  if (missingSlots.includes('youtubeQuery')) {
    return 'Which video or song should I play on YouTube?';
  }
  return 'Could you please repeat that?';
}

function buildStepsForPlan(intent: AgentIntent, entities: ExtractedEntities): string[] {
  switch (intent) {
    case 'SEND_PAYMENT':
      return [
        `1. Matched contact ${entities.contactName} (${entities.contactUpiId})`,
        `2. Prepared ₹${entities.amountInr} GPay/UPI request`,
        '3. Pause for spoken confirmation aloud',
        '4. Open GPay/UPI pre-filled & verify log',
      ];
    case 'MAKE_CALL':
      return [
        `1. Matched contact ${entities.contactName} (${entities.contactPhone})`,
        '2. Pause for spoken confirmation aloud',
        '3. Open phone dialer & verify log',
      ];
    case 'SEND_WHATSAPP':
      return [
        `1. Matched contact ${entities.contactName} (${entities.contactPhone})`,
        `2. Drafted WhatsApp text (${(entities.messageText || '').length} chars)`,
        '3. Pause for spoken confirmation aloud',
        '4. Open WhatsApp pre-filled & verify log',
      ];
    case 'SEND_EMAIL':
      return [
        `1. Prepared Gmail draft to ${entities.emailTo}`,
        `2. Subject: "${entities.emailSubject || 'Draft Message'}"`,
        '3. Pause for spoken confirmation aloud',
        '4. Open Gmail compose & verify log',
      ];
    case 'ONLINE_CHAT':
      return [
        '1. Analyzed question via Online AI key',
        '2. Generated verified spoken & visual answer',
      ];
    case 'GET_NEWS':
      return [
        `1. Fetching live headlines (${entities.newsTopic || 'India'})`,
        '2. Summarizing & reading headlines aloud',
      ];
    case 'CREATE_REMINDER':
      return [
        `1. Extracted reminder "${entities.reminderTitle}" (${entities.reminderDueText})`,
        '2. Pause for spoken confirmation aloud',
        '3. Save to PostgreSQL, verify & create .ics calendar file',
      ];
    case 'ADD_CONTACT':
      return [
        `1. Prepared new contact ${entities.newContactName} (${entities.newContactPhone})`,
        '2. Pause for spoken confirmation aloud',
        '3. Save contact in PostgreSQL & verify',
      ];
    case 'PLAY_YOUTUBE':
      return [
        `1. Parsed YouTube query "${entities.youtubeQuery}"`,
        '2. Pause for spoken confirmation aloud',
        '3. Open YouTube & verify log',
      ];
    case 'CHECK_BALANCE':
      return [
        '1. Identified Google Pay bank balance request',
        '2. Pause for spoken confirmation aloud',
        '3. Open Google Pay balance screen & verify log',
      ];
    case 'GET_DAILY_SUMMARY':
      return [
        '1. Read pending reminders & recent verified actions from PostgreSQL',
        '2. Speak daily summary aloud',
      ];
    default:
      return ['1. Waiting for user clarification'];
  }
}

function buildPreviewCard(intent: AgentIntent, entities: ExtractedEntities, deepLink?: string): DynamicDisplayCard {
  switch (intent) {
    case 'SEND_PAYMENT':
      return {
        kind: intent,
        title: `Pay ₹${entities.amountInr} to ${entities.contactName}`,
        subtitle: `${entities.contactRelation || 'Contact'} • ${entities.contactUpiId}`,
        primaryValue: `₹${entities.amountInr}`,
        secondaryValue: 'GPay / UPI Ready',
        deepLink,
      };
    case 'MAKE_CALL':
      return {
        kind: intent,
        title: `Call ${entities.contactName}`,
        subtitle: `${entities.contactRelation || 'Contact'} • ${entities.contactPhone}`,
        primaryValue: entities.contactPhone,
        deepLink,
      };
    case 'SEND_WHATSAPP':
      return {
        kind: intent,
        title: `WhatsApp → ${entities.contactName}`,
        subtitle: entities.contactPhone || '',
        primaryValue: entities.messageText && entities.messageText.length <= 90 ? `"${entities.messageText}"` : undefined,
        summaryItems:
          entities.messageText && entities.messageText.length > 90 ? [entities.messageText] : undefined,
        deepLink,
      };
    case 'SEND_EMAIL':
      return {
        kind: intent,
        title: `Gmail → ${entities.emailTo}`,
        subtitle: `Subject: ${entities.emailSubject || 'Draft Message'}`,
        summaryItems: entities.emailBody ? entities.emailBody.split('\n\n').filter(Boolean) : undefined,
        deepLink,
      };
    case 'CREATE_REMINDER':
      return {
        kind: intent,
        title: entities.reminderTitle || 'Reminder',
        subtitle: `${entities.reminderCategory || 'GENERAL'} • ${entities.reminderDueText}`,
        primaryValue: entities.reminderDueText,
      };
    case 'ADD_CONTACT':
      return {
        kind: intent,
        title: `Save ${entities.newContactName}`,
        subtitle: `${entities.newContactRelation || 'Family'} • ${entities.newContactPhone}`,
        primaryValue: entities.newContactPhone,
      };
    case 'PLAY_YOUTUBE':
      return {
        kind: intent,
        title: `Open YouTube: ${entities.youtubeQuery}`,
        subtitle: 'Waiting for your Yes or Cancel',
        primaryValue: entities.youtubeQuery,
        youtubeQuery: entities.youtubeQuery,
        deepLink,
      };
    case 'CHECK_BALANCE':
      return {
        kind: intent,
        title: 'Check Bank Balance in GPay',
        subtitle: 'Requires your UPI PIN inside Google Pay',
        primaryValue: 'Google Pay',
        deepLink,
      };
    default:
      return {
        kind: intent,
        title: 'Listening...',
        subtitle: 'Tell me what you need help with',
      };
  }
}

export async function planAgentTurn(params: {
  transcript: string;
  preferredLang?: SupportedLang;
  session?: AgentSessionState | null;
  mode?: OperatingMode;
  runtimeKeys?: RuntimeKeyConfig;
}): Promise<AgentPlanResponse> {
  const transcript = params.transcript.trim();
  const effectiveMode: OperatingMode = params.mode === 'online' ? 'online' : 'offline';
  const onlineKeyAvailable = hasRuntimeOrEnvOnlineKey(params.runtimeKeys);

  if (effectiveMode === 'online' && !onlineKeyAvailable) {
    const sid = params.session?.sessionId || randomUUID();
    const prompt =
      'Online Mode requires a Sarvam AI, Groq, OpenAI, or Wispr Flow API key. Tap Online Mode or Settings to add your key, or switch to Offline Mode.';
    return {
      sessionId: sid,
      logId: null,
      stage: 'NEEDS_INFO',
      intent: 'UNKNOWN',
      detectedLang: 'en-IN',
      confidence: 1,
      aiEngine: 'Online Mode Locked (API Key Required)',
      entities: {},
      missingSlots: ['intent'],
      steps: [
        '1. Online Mode selected',
        '2. No API key found in browser session or .env',
        '3. Waiting for API key or switch to Offline Mode',
      ],
      requiresConfirmation: false,
      spokenPrompt: prompt,
      displayCard: {
        kind: 'UNKNOWN',
        title: 'API Key Required for Online Mode',
        subtitle: prompt,
      },
      session: {
        sessionId: sid,
        intent: 'UNKNOWN',
        detectedLang: 'en-IN',
        entities: {},
        missingSlots: ['intent'],
        rawHistory: [transcript],
      },
    };
  }

  const isOnlineActive = effectiveMode === 'online' && onlineKeyAvailable;
  const effectivePreferredLang: SupportedLang = isOnlineActive
    ? params.preferredLang || 'en-IN'
    : 'en-IN';

  if (!isOnlineActive && /[\u0900-\u0DFF]/.test(transcript)) {
    const sid = params.session?.sessionId || randomUUID();
    const prompt =
      'Offline Mode supports English only. Switch to Online Mode with your API key for other Indian languages.';
    return {
      sessionId: sid,
      logId: null,
      stage: 'NEEDS_INFO',
      intent: 'UNKNOWN',
      detectedLang: 'en-IN',
      confidence: 1,
      aiEngine: 'Offline Mode (English Only)',
      entities: {},
      missingSlots: ['intent'],
      steps: [
        '1. Offline Mode active (English only)',
        '2. 9 other Indian languages unlock in Online Mode with an API key',
        '3. Waiting for an English command',
      ],
      requiresConfirmation: false,
      spokenPrompt: prompt,
      displayCard: {
        kind: 'UNKNOWN',
        title: 'Offline Mode: English Only',
        subtitle: prompt,
      },
      session: {
        sessionId: sid,
        intent: 'UNKNOWN',
        detectedLang: 'en-IN',
        entities: {},
        missingSlots: ['intent'],
        rawHistory: [transcript],
      },
    };
  }

  const contacts = await prisma.contact.findMany({ orderBy: { name: 'asc' } });
  const incomingSession = params.session;
  const isFollowUpTurn = Boolean(incomingSession && incomingSession.missingSlots.length > 0);

  if (isFollowUpTurn && isCancelPhrase(transcript) && incomingSession) {
    const cancelResult = await cancelExecutionLog(null, incomingSession, incomingSession.detectedLang);
    return {
      sessionId: incomingSession.sessionId,
      logId: cancelResult.logId,
      stage: 'CANCELLED',
      intent: incomingSession.intent,
      detectedLang: incomingSession.detectedLang,
      confidence: 1,
      aiEngine: 'Agent State Machine',
      entities: incomingSession.entities,
      missingSlots: [],
      steps: ['Cancelled by user before execution'],
      requiresConfirmation: false,
      spokenPrompt: cancelResult.spokenPrompt,
      displayCard: {
        kind: incomingSession.intent,
        title: 'Cancelled',
        subtitle: 'Nothing was sent or modified',
      },
      verificationNote: cancelResult.verificationNote,
      session: {
        ...incomingSession,
        missingSlots: [],
      },
    };
  }

  let intent: AgentIntent = 'UNKNOWN';
  let detectedLang: SupportedLang = isOnlineActive
    ? detectLanguage(transcript, effectivePreferredLang)
    : 'en-IN';
  let confidence = 0.85;
  let aiEngine = 'ONNX (Xenova/paraphrase-multilingual-MiniLM-L12-v2)';
  let entities: ExtractedEntities = {};
  let ambiguousContact = false;
  let llmConfirmationPrompt: string | undefined;
  let llmFollowUpPrompt: string | undefined;

  const sessionId = isFollowUpTurn && incomingSession ? incomingSession.sessionId : randomUUID();
  const rawHistory = isFollowUpTurn && incomingSession ? [...incomingSession.rawHistory, transcript] : [transcript];

  const looksLikeNewCommand =
    isFollowUpTurn &&
    /\b(youtube|yt|call|whatsapp|email|gmail|mail|news|remind|reminder|pay|send|summary|balance)\b/i.test(transcript);

  // Only invoke external/cloud LLM when user explicitly runs in Online Mode with an API key
  const llmReply = isOnlineActive
    ? await planWithConfiguredLlm(
        transcript,
        contacts,
        effectivePreferredLang,
        isFollowUpTurn && !looksLikeNewCommand && incomingSession ? incomingSession : undefined,
        'online',
        params.runtimeKeys
      )
    : null;

  if (llmReply) {
    intent = llmReply.result.intent;
    detectedLang = llmReply.result.detectedLang || detectedLang;
    aiEngine = llmReply.engineLabel;
    confidence = 0.95;
    llmConfirmationPrompt = llmReply.result.spokenConfirmation;
    llmFollowUpPrompt = llmReply.result.spokenFollowUp;

    const baseEntities =
      isFollowUpTurn && !looksLikeNewCommand && incomingSession ? { ...incomingSession.entities } : {};
    entities = { ...baseEntities };

    if (llmReply.result.contactName) {
      const found = contacts.find(
        (c) => c.name.toLowerCase() === llmReply.result.contactName?.toLowerCase()
      );
      if (found) {
        entities.contactId = found.id;
        entities.contactName = found.name;
        entities.contactPhone = found.phone;
        entities.contactUpiId = found.upiId;
        entities.contactRelation = found.relation;
      }
    }
    if (llmReply.result.amountInr) entities.amountInr = llmReply.result.amountInr;
    if (llmReply.result.messageText) entities.messageText = llmReply.result.messageText;
    if (llmReply.result.emailTo) entities.emailTo = llmReply.result.emailTo;
    if (llmReply.result.emailSubject) entities.emailSubject = llmReply.result.emailSubject;
    if (llmReply.result.emailBody) entities.emailBody = llmReply.result.emailBody;
    if (llmReply.result.chatPrompt) entities.chatPrompt = llmReply.result.chatPrompt;
    if (llmReply.result.chatAnswer) entities.chatAnswer = llmReply.result.chatAnswer;
    if (llmReply.result.newsTopic) entities.newsTopic = llmReply.result.newsTopic;
    if (llmReply.result.reminderTitle) entities.reminderTitle = llmReply.result.reminderTitle;
    if (llmReply.result.reminderDueText) entities.reminderDueText = llmReply.result.reminderDueText;
    if (llmReply.result.youtubeQuery) entities.youtubeQuery = llmReply.result.youtubeQuery;
    if (llmReply.result.newContactName) entities.newContactName = llmReply.result.newContactName;
    if (llmReply.result.newContactPhone) entities.newContactPhone = llmReply.result.newContactPhone;
    if (llmReply.result.newContactRelation) entities.newContactRelation = llmReply.result.newContactRelation;
  } else if (isFollowUpTurn && !looksLikeNewCommand && incomingSession && incomingSession.intent !== 'UNKNOWN') {
    intent = incomingSession.intent;
    detectedLang = isOnlineActive ? detectLanguage(transcript, incomingSession.detectedLang) : 'en-IN';
    entities = { ...incomingSession.entities };

    if (incomingSession.missingSlots.includes('contact')) {
      const contactMatch = await matchContact(transcript, contacts);
      ambiguousContact = contactMatch.ambiguous;
      if (contactMatch.contact) {
        entities.contactId = contactMatch.contact.id;
        entities.contactName = contactMatch.contact.name;
        entities.contactPhone = contactMatch.contact.phone;
        entities.contactUpiId = contactMatch.contact.upiId;
        entities.contactRelation = contactMatch.contact.relation;
      } else {
        const directPhone = extractPhoneNumber(transcript);
        if (directPhone) {
          const digits10 = directPhone.replace(/[^\d]/g, '').slice(-10);
          const byPhone = contacts.find(
            (c) => c.phone.replace(/[^\d]/g, '').slice(-10) === digits10
          );
          if (byPhone) {
            entities.contactId = byPhone.id;
            entities.contactName = byPhone.name;
            entities.contactPhone = byPhone.phone;
            entities.contactUpiId = byPhone.upiId;
            entities.contactRelation = byPhone.relation;
          } else {
            entities.contactPhone = directPhone;
            entities.contactName = directPhone;
            entities.contactUpiId = `${digits10}@upi`;
            entities.contactRelation = 'Phone Number';
          }
        }
      }
    }
    if (incomingSession.missingSlots.includes('amountInr')) {
      const amt = extractAmountInr(transcript);
      if (amt) entities.amountInr = amt;
    }
    if (incomingSession.missingSlots.includes('messageText')) {
      const msg = extractWhatsAppMessage(transcript, entities.contactName) || transcript;
      if (msg.length >= 2) entities.messageText = msg;
    }
    if (incomingSession.missingSlots.includes('emailTo')) {
      const em = extractEmailAddress(transcript);
      if (em) entities.emailTo = em;
    }
    if (incomingSession.missingSlots.includes('emailBody') && transcript.length >= 2) {
      entities.emailBody = transcript;
      if (!entities.emailSubject) entities.emailSubject = 'Message from RASAGULLA';
    }
    if (incomingSession.missingSlots.includes('reminderTitle')) {
      entities.reminderDueText = extractReminderTime(transcript) || entities.reminderDueText || 'Today';
      entities.reminderTitle = extractReminderTitle(transcript) || transcript;
    }
    if (incomingSession.missingSlots.includes('newContactName')) {
      const phone = extractPhoneNumber(transcript);
      if (phone) entities.newContactPhone = phone;
      const cleanedName = transcript.replace(/(?:\+?91)?[6-9]\d{9}/g, '').trim();
      if (cleanedName.length >= 2) entities.newContactName = cleanedName;
    }
    if (incomingSession.missingSlots.includes('newContactPhone')) {
      const phone = extractPhoneNumber(transcript);
      if (phone) entities.newContactPhone = phone;
    }
    if (incomingSession.missingSlots.includes('youtubeQuery')) {
      entities.youtubeQuery = extractYouTubeQuery(transcript) || transcript;
    }
    aiEngine = 'Multi-Turn Agent State Machine + ONNX';
  } else {
    const offline = await parseUtteranceOffline(transcript, contacts, effectivePreferredLang);
    intent = offline.intent;
    detectedLang = isOnlineActive ? offline.detectedLang : 'en-IN';
    confidence = offline.confidence;
    aiEngine = offline.aiEngine;
    entities = offline.entities;
    ambiguousContact = offline.ambiguousContact;

    if (intent === 'SEND_EMAIL') {
      entities.emailTo = extractEmailAddress(transcript);
    }
  }

  // Block online-only features cleanly when running in Offline Mode
  if (!isOnlineActive && ONLINE_ONLY_INTENTS.has(intent)) {
    const sid = sessionId;
    const prompt =
      'Gmail Email drafting, Long AI Messages, Online Chat, News, and 9 more Indian languages unlock in Online Mode. Tap Online Mode to add your API key.';
    return {
      sessionId: sid,
      logId: null,
      stage: 'NEEDS_INFO',
      intent: 'UNKNOWN',
      detectedLang: 'en-IN',
      confidence: 1,
      aiEngine: 'Offline Mode (English Only)',
      entities: {},
      missingSlots: ['intent'],
      steps: [
        `1. Recognized Online Mode request (${intent})`,
        '2. Offline Mode runs locally without API keys for Call, WhatsApp, Pay, Reminders & YouTube',
        '3. Switch to Online Mode with an API key to run this',
      ],
      requiresConfirmation: false,
      spokenPrompt: prompt,
      displayCard: {
        kind: intent,
        title: 'Unlocks in Online Mode (API Key)',
        subtitle: prompt,
      },
      session: {
        sessionId: sid,
        intent: 'UNKNOWN',
        detectedLang: 'en-IN',
        entities: {},
        missingSlots: ['intent'],
        rawHistory,
      },
    };
  }

  const missingSlots = getMissingSlots(intent, entities);
  const nextSession: AgentSessionState = {
    sessionId,
    intent,
    detectedLang,
    entities,
    missingSlots,
    rawHistory,
  };

  if (missingSlots.length > 0) {
    const spokenPrompt =
      llmFollowUpPrompt ||
      buildFollowUpPrompt(intent, missingSlots, entities, transcript, ambiguousContact, rawHistory.length);

    return {
      sessionId,
      logId: null,
      stage: 'NEEDS_INFO',
      intent,
      detectedLang,
      confidence,
      aiEngine,
      entities,
      missingSlots,
      steps: [
        `1. Understood intent: ${intent}`,
        `2. Need missing detail: ${missingSlots.join(', ')}`,
        '3. Asking user aloud & listening hands-free',
      ],
      requiresConfirmation: false,
      spokenPrompt,
      displayCard: {
        kind: intent,
        title: intent === 'UNKNOWN' ? 'Did you mean one of these?' : `Need one detail (${missingSlots.join(', ')})`,
        subtitle: spokenPrompt,
      },
      session: nextSession,
    };
  }

  const steps = buildStepsForPlan(intent, entities);

  if (READ_ONLY_INTENTS.has(intent)) {
    return executePlanAndVerify({
      session: nextSession,
      rawTranscript: rawHistory.join(' -> '),
      detectedLang,
      confidence,
      aiEngine,
      steps,
      mode: effectiveMode,
      runtimeKeys: params.runtimeKeys,
    });
  }

  const log = await prisma.executionLog.create({
    data: {
      rawTranscript: rawHistory.join(' -> '),
      detectedLang,
      intent,
      planJson: { steps, entities: JSON.parse(JSON.stringify(entities)) },
      status: 'AWAITING_CONFIRMATION',
      verificationNote: 'Waiting for spoken or tapped human confirmation.',
    },
  });

  const deepLink = buildActionDeepLink(intent, entities);
  const spokenPrompt = llmConfirmationPrompt || getConfirmationText(detectedLang, intent, entities);

  return {
    sessionId,
    logId: log.id,
    stage: 'AWAITING_CONFIRMATION',
    intent,
    detectedLang,
    confidence,
    aiEngine,
    entities,
    missingSlots: [],
    steps,
    requiresConfirmation: true,
    spokenPrompt,
    displayCard: buildPreviewCard(intent, entities, deepLink),
    deepLink,
    session: nextSession,
  };
}
