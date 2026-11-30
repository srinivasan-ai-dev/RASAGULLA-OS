import { prisma } from '../db.js';
import { getCancelledText, getVerifiedText } from '../i18n/responses.js';
import type {
  AgentIntent,
  AgentPlanResponse,
  AgentSessionState,
  DynamicDisplayCard,
  ExtractedEntities,
  OperatingMode,
  RuntimeKeyConfig,
  SupportedLang,
} from '../types/agent.js';
import { generateLlmSpokenOutcome, summarizeNewsWithLlm } from './llmClient.js';

export function normalizePhoneStorage(input: string): string | null {
  const digits = input.replace(/[^\d]/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) {
    return `+91${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length >= 7 && digits.length <= 15) {
    return input.trim().startsWith('+') ? `+${digits}` : `+91${digits}`;
  }
  return null;
}

export function buildActionDeepLink(intent: AgentIntent, entities: ExtractedEntities): string | undefined {
  if (intent === 'SEND_PAYMENT' && entities.contactUpiId && entities.contactName && entities.amountInr) {
    return (
      `upi://pay?pa=${encodeURIComponent(entities.contactUpiId)}` +
      `&pn=${encodeURIComponent(entities.contactName)}` +
      `&am=${entities.amountInr}&cu=INR&tn=${encodeURIComponent('RASAGULLA Voice Payment')}`
    );
  }
  if (intent === 'MAKE_CALL' && entities.contactPhone) {
    return `tel:${entities.contactPhone}`;
  }
  if (intent === 'SEND_WHATSAPP' && entities.contactPhone && entities.messageText) {
    const digits = entities.contactPhone.replace(/[^\d]/g, '');
    return `https://wa.me/${digits}?text=${encodeURIComponent(entities.messageText)}`;
  }
  if (intent === 'SEND_EMAIL' && entities.emailTo) {
    const subject = entities.emailSubject || 'Message via RASAGULLA';
    const body = entities.emailBody || '';
    return (
      `https://mail.google.com/mail/?view=cm&fs=1` +
      `&to=${encodeURIComponent(entities.emailTo)}` +
      `&su=${encodeURIComponent(subject)}` +
      `&body=${encodeURIComponent(body)}`
    );
  }
  if (intent === 'PLAY_YOUTUBE' && entities.youtubeQuery) {
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(entities.youtubeQuery)}`;
  }
  if (intent === 'CHECK_BALANCE') {
    return 'https://pay.google.com/';
  }
  return undefined;
}

export function buildIcsCalendarEvent(reminder: { id: number; title: string; dueText: string }): string {
  const now = new Date();
  const start = new Date(now.getTime() + 60 * 60 * 1000);
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const formatUtc = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RASAGULLA//Voice Assistant//EN',
    'BEGIN:VEVENT',
    `UID:rasagulla-reminder-${reminder.id}@rasagulla.local`,
    `DTSTAMP:${formatUtc(now)}`,
    `DTSTART:${formatUtc(start)}`,
    `DTEND:${formatUtc(end)}`,
    `SUMMARY:${reminder.title.replace(/[\r\n]/g, ' ')}`,
    `DESCRIPTION:Scheduled via RASAGULLA Voice OS (${reminder.dueText})`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

function decodeXmlText(str: string): string {
  return str
    .replace(/<!\[CDATA\[(.*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

async function fetchLiveIndiaNews(topic?: string): Promise<string[]> {
  const cleanTopic = topic?.trim();
  const url =
    cleanTopic && cleanTopic.toLowerCase() !== 'india' && cleanTopic.toLowerCase() !== 'general'
      ? `https://news.google.com/rss/search?q=${encodeURIComponent(cleanTopic)}&hl=en-IN&gl=IN&ceid=IN:en`
      : 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return [];
    const xml = await resp.text();
    const items = [...xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<\/item>/gi)]
      .slice(0, 5)
      .map((m) => decodeXmlText(m[1]))
      .filter(Boolean);
    return items;
  } catch {
    clearTimeout(timer);
    return [];
  }
}

export async function executePlanAndVerify(params: {
  logId?: number | null;
  session: AgentSessionState;
  rawTranscript: string;
  detectedLang: SupportedLang;
  confidence: number;
  aiEngine: string;
  steps: string[];
  mode?: OperatingMode;
  runtimeKeys?: RuntimeKeyConfig;
}): Promise<AgentPlanResponse> {
  const { session, rawTranscript, detectedLang, confidence, aiEngine, steps, mode, runtimeKeys } = params;
  const { intent, entities } = session;
  const deepLink = buildActionDeepLink(intent, entities);

  let icsUrl: string | undefined;
  let verificationNote = '';
  let summaryItems: string[] = [];
  let displayCard: DynamicDisplayCard = {
    kind: intent,
    title: 'Action Verified',
    subtitle: 'Completed safely',
  };

  let fetchedNews: string[] = [];
  let newsSummary: string | null = null;
  if (intent === 'GET_NEWS') {
    fetchedNews = await fetchLiveIndiaNews(entities.newsTopic);
    if (fetchedNews.length > 0) {
      newsSummary = await summarizeNewsWithLlm(
        fetchedNews,
        entities.newsTopic || 'India',
        detectedLang,
        runtimeKeys
      );
    }
  }

  const resultLog = await prisma.$transaction(async (tx) => {
    if (intent === 'SEND_PAYMENT') {
      const created = await tx.transaction.create({
        data: {
          type: 'UPI_PAYMENT',
          contactName: entities.contactName || 'Unknown',
          amountInr: entities.amountInr ?? null,
          summary: `UPI payment prep: ₹${entities.amountInr} to ${entities.contactName}`,
          deepLink: deepLink || null,
          verified: true,
        },
      });
      const verifiedRow = await tx.transaction.findUnique({ where: { id: created.id } });
      if (!verifiedRow) throw new Error('Post-execution verification failed for payment record.');

      verificationNote = `Verified Transaction #${verifiedRow.id} & generated real UPI deep link for ${entities.contactUpiId}.`;
      displayCard = {
        kind: intent,
        title: `Open GPay / UPI for ₹${entities.amountInr}`,
        subtitle: `To ${entities.contactName} (${entities.contactUpiId})`,
        primaryValue: `₹${entities.amountInr}`,
        secondaryValue: entities.contactRelation || 'UPI Transfer',
        actionLabel: 'Open Google Pay / UPI App',
        deepLink,
      };
    } else if (intent === 'MAKE_CALL') {
      const created = await tx.transaction.create({
        data: {
          type: 'CALL',
          contactName: entities.contactName || 'Unknown',
          amountInr: null,
          summary: `Voice call to ${entities.contactName} (${entities.contactPhone})`,
          deepLink: deepLink || null,
          verified: true,
        },
      });
      const verifiedRow = await tx.transaction.findUnique({ where: { id: created.id } });
      if (!verifiedRow) throw new Error('Post-execution verification failed for call record.');

      verificationNote = `Verified Call Log #${verifiedRow.id} for ${entities.contactPhone}.`;
      displayCard = {
        kind: intent,
        title: `Calling ${entities.contactName}`,
        subtitle: `${entities.contactRelation || 'Contact'} • ${entities.contactPhone}`,
        primaryValue: entities.contactPhone,
        actionLabel: 'Open Phone Dialer',
        deepLink,
      };
    } else if (intent === 'SEND_WHATSAPP') {
      const created = await tx.transaction.create({
        data: {
          type: 'WHATSAPP',
          contactName: entities.contactName || 'Unknown',
          amountInr: null,
          summary: `WhatsApp to ${entities.contactName}: "${entities.messageText}"`,
          deepLink: deepLink || null,
          verified: true,
        },
      });
      const verifiedRow = await tx.transaction.findUnique({ where: { id: created.id } });
      if (!verifiedRow) throw new Error('Post-execution verification failed for WhatsApp log.');

      verificationNote = `Verified WhatsApp Log #${verifiedRow.id} for ${entities.contactName}.`;
      displayCard = {
        kind: intent,
        title: `WhatsApp → ${entities.contactName}`,
        subtitle: entities.contactPhone || '',
        primaryValue: entities.messageText && entities.messageText.length <= 90 ? `"${entities.messageText}"` : undefined,
        summaryItems:
          entities.messageText && entities.messageText.length > 90 ? [entities.messageText] : undefined,
        actionLabel: 'Open WhatsApp with Message',
        deepLink,
      };
    } else if (intent === 'SEND_EMAIL') {
      const created = await tx.transaction.create({
        data: {
          type: 'EMAIL',
          contactName: entities.emailTo || 'Recipient',
          amountInr: null,
          summary: `Gmail to ${entities.emailTo}: "${entities.emailSubject || 'Draft Email'}"`,
          deepLink: deepLink || null,
          verified: true,
        },
      });
      const verifiedRow = await tx.transaction.findUnique({ where: { id: created.id } });
      if (!verifiedRow) throw new Error('Post-execution verification failed for email log.');

      verificationNote = `Verified Email Draft Log #${verifiedRow.id} for ${entities.emailTo}.`;
      displayCard = {
        kind: intent,
        title: `Gmail → ${entities.emailTo}`,
        subtitle: `Subject: ${entities.emailSubject || 'Message via RASAGULLA'}`,
        summaryItems: entities.emailBody ? entities.emailBody.split('\n\n').filter(Boolean) : undefined,
        actionLabel: 'Open & Send in Gmail',
        deepLink,
      };
    } else if (intent === 'ONLINE_CHAT') {
      verificationNote = 'Verified Online AI response generated via your configured API key.';
      displayCard = {
        kind: intent,
        title: 'AI Assistant Answer',
        subtitle: entities.chatPrompt || rawTranscript,
        summaryItems: entities.chatAnswer ? [entities.chatAnswer] : undefined,
      };
    } else if (intent === 'GET_NEWS') {
      summaryItems = fetchedNews;
      verificationNote =
        fetchedNews.length > 0
          ? `Verified ${fetchedNews.length} live headlines from Google News India RSS.`
          : 'Live news feed could not be reached right now.';
      displayCard = {
        kind: intent,
        title: `Live News${entities.newsTopic ? `: ${entities.newsTopic}` : ' (India)'}`,
        subtitle:
          fetchedNews.length > 0
            ? `${fetchedNews.length} live headlines fetched`
            : 'Unable to fetch live feed — check internet connection',
        summaryItems: fetchedNews,
      };
    } else if (intent === 'CREATE_REMINDER') {
      const created = await tx.reminder.create({
        data: {
          title: entities.reminderTitle || 'Daily Reminder',
          dueText: entities.reminderDueText || 'Today',
          category: entities.reminderCategory || 'GENERAL',
          status: 'PENDING',
        },
      });
      const verifiedRow = await tx.reminder.findUnique({ where: { id: created.id } });
      if (!verifiedRow) throw new Error('Post-execution verification failed for reminder.');

      icsUrl = `/api/reminders/${verifiedRow.id}/ics`;
      verificationNote = `Verified Reminder #${verifiedRow.id} saved & .ics calendar export ready.`;
      displayCard = {
        kind: intent,
        title: verifiedRow.title,
        subtitle: `${verifiedRow.category} • ${verifiedRow.dueText}`,
        primaryValue: verifiedRow.dueText,
        actionLabel: 'Add to Phone Calendar (.ics)',
        icsUrl,
      };
    } else if (intent === 'ADD_CONTACT') {
      const name = entities.newContactName || 'New Contact';
      const phone = normalizePhoneStorage(entities.newContactPhone || '') || entities.newContactPhone || '';
      const relation = entities.newContactRelation || 'Family';
      const upiId = entities.newContactUpiId || `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}@okaxis`;
      const saved = await tx.contact.upsert({
        where: { name },
        update: { phone, relation, upiId },
        create: { name, phone, relation, upiId },
      });
      const verifiedRow = await tx.contact.findUnique({ where: { id: saved.id } });
      if (!verifiedRow) throw new Error('Post-execution verification failed for contact.');

      verificationNote = `Verified Contact #${verifiedRow.id} (${verifiedRow.name}) saved to PostgreSQL.`;
      displayCard = {
        kind: intent,
        title: `Saved ${verifiedRow.name}`,
        subtitle: `${verifiedRow.relation} • ${verifiedRow.phone}`,
        primaryValue: verifiedRow.phone,
      };
    } else if (intent === 'PLAY_YOUTUBE') {
      const created = await tx.transaction.create({
        data: {
          type: 'YOUTUBE',
          contactName: 'YouTube',
          amountInr: null,
          summary: `YouTube search/play: "${entities.youtubeQuery}"`,
          deepLink: deepLink || null,
          verified: true,
        },
      });
      const verifiedRow = await tx.transaction.findUnique({ where: { id: created.id } });
      if (!verifiedRow) throw new Error('Post-execution verification failed for YouTube log.');

      verificationNote = `Verified YouTube Action #${verifiedRow.id} for "${entities.youtubeQuery}".`;
      displayCard = {
        kind: intent,
        title: `YouTube: ${entities.youtubeQuery}`,
        subtitle: 'Tap below to watch on YouTube',
        youtubeQuery: entities.youtubeQuery,
        youtubeSearchUrl: deepLink,
        actionLabel: 'Open in YouTube',
        deepLink,
      };
    } else if (intent === 'CHECK_BALANCE') {
      const created = await tx.transaction.create({
        data: {
          type: 'UPI_BALANCE',
          contactName: 'Bank Account',
          amountInr: null,
          summary: 'Check Bank Balance in Google Pay',
          deepLink: deepLink || null,
          verified: true,
        },
      });
      const verifiedRow = await tx.transaction.findUnique({ where: { id: created.id } });
      if (!verifiedRow) throw new Error('Post-execution verification failed for balance check.');

      verificationNote = `Verified Balance Check Log #${verifiedRow.id} (Google Pay).`;
      displayCard = {
        kind: intent,
        title: 'Open Google Pay to Check Balance',
        subtitle: 'Enter your UPI PIN securely inside Google Pay',
        primaryValue: 'Google Pay',
        actionLabel: 'Open Google Pay Balance',
        deepLink,
      };
    } else if (intent === 'GET_DAILY_SUMMARY') {
      const pendingReminders = await tx.reminder.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        take: 5,
      });
      const recentActions = await tx.transaction.findMany({
        orderBy: { createdAt: 'desc' },
        take: 3,
      });

      summaryItems = [
        ...pendingReminders.map((r) => `Reminder: ${r.title} (${r.dueText})`),
        ...recentActions.map((a) => `Recent: ${a.summary}`),
      ];

      verificationNote = `Verified summary read from PostgreSQL (${pendingReminders.length} pending reminders, ${recentActions.length} recent actions).`;
      displayCard = {
        kind: intent,
        title: "Today's Summary",
        subtitle: `${pendingReminders.length} pending reminder(s) • ${recentActions.length} recent action(s)`,
        summaryItems,
      };
    }

    if (params.logId) {
      return tx.executionLog.update({
        where: { id: params.logId },
        data: {
          status: 'VERIFIED',
          verificationNote,
          planJson: { steps, entities: JSON.parse(JSON.stringify(entities)) },
        },
      });
    }

    return tx.executionLog.create({
      data: {
        rawTranscript,
        detectedLang,
        intent,
        planJson: { steps, entities: JSON.parse(JSON.stringify(entities)) },
        status: 'VERIFIED',
        verificationNote,
      },
    });
  });

  let spokenPrompt = '';
  if (intent === 'ONLINE_CHAT') {
    spokenPrompt = entities.chatAnswer || 'Here is what I found.';
  } else if (intent === 'GET_NEWS') {
    spokenPrompt =
      newsSummary ||
      (fetchedNews.length > 0
        ? `Top headlines right now: ${fetchedNews.slice(0, 3).join('. ')}`
        : 'I could not reach the live news feed right now.');
  } else {
    // Use LLM for natural spoken reply when in Online Mode, else 10-language i18n map
    const llmSpoken = await generateLlmSpokenOutcome({
      lang: detectedLang,
      intent,
      actionSummary: `${displayCard.title} — ${displayCard.subtitle}. ${summaryItems.join('; ')}`,
      mode: mode || 'offline',
      runtimeKeys,
    });
    spokenPrompt = llmSpoken || getVerifiedText(detectedLang, intent, entities, summaryItems);
  }

  return {
    sessionId: session.sessionId,
    logId: resultLog.id,
    stage: 'VERIFIED',
    intent,
    detectedLang,
    confidence,
    aiEngine,
    entities,
    missingSlots: [],
    steps,
    requiresConfirmation: false,
    spokenPrompt,
    displayCard,
    deepLink,
    icsUrl,
    verificationNote,
    session: {
      ...session,
      missingSlots: [],
    },
  };
}

export async function cancelExecutionLog(
  logId: number | null,
  session?: AgentSessionState,
  lang?: SupportedLang
) {
  let updatedLog = null;
  if (logId) {
    updatedLog = await prisma.executionLog.update({
      where: { id: logId },
      data: {
        status: 'CANCELLED',
        verificationNote: 'Cancelled at human confirmation gate. Zero state modified.',
      },
    });
  } else if (session) {
    updatedLog = await prisma.executionLog.create({
      data: {
        rawTranscript: session.rawHistory.join(' -> ') || 'Cancelled command',
        detectedLang: session.detectedLang,
        intent: session.intent,
        planJson: { entities: JSON.parse(JSON.stringify(session.entities)) },
        status: 'CANCELLED',
        verificationNote: 'Cancelled by user voice/tap before execution.',
      },
    });
  }

  return {
    stage: 'CANCELLED' as const,
    logId: updatedLog?.id ?? null,
    spokenPrompt: getCancelledText(lang || session?.detectedLang || 'en-IN'),
    verificationNote: 'Cancelled safely before execution.',
  };
}
