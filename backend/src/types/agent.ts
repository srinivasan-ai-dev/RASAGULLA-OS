export type SupportedLang =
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

export type OperatingMode = 'offline' | 'online';

export interface RuntimeKeyConfig {
  provider?: 'sarvam' | 'groq' | 'openai' | 'wispr';
  apiKey?: string;
  sttKey?: string;
  sttUrl?: string;
}

export type AgentIntent =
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

export type PipelineStage =
  | 'CAPTURE'
  | 'NLU'
  | 'PLAN'
  | 'NEEDS_INFO'
  | 'AWAITING_CONFIRMATION'
  | 'EXECUTED'
  | 'VERIFIED'
  | 'CANCELLED';

export type ReminderCategory = 'MEDICINE' | 'BILL' | 'FAMILY' | 'GENERAL';

export interface ContactRecord {
  id: number;
  name: string;
  phone: string;
  upiId: string;
  relation: string;
}

export interface ExtractedEntities {
  contactId?: number;
  contactName?: string;
  contactPhone?: string;
  contactUpiId?: string;
  contactRelation?: string;
  amountInr?: number;
  messageText?: string;
  reminderTitle?: string;
  reminderDueText?: string;
  reminderCategory?: ReminderCategory;
  youtubeQuery?: string;
  newContactName?: string;
  newContactPhone?: string;
  newContactRelation?: string;
  newContactUpiId?: string;
  emailTo?: string;
  emailSubject?: string;
  emailBody?: string;
  chatPrompt?: string;
  chatAnswer?: string;
  newsTopic?: string;
}

export interface AgentSessionState {
  sessionId: string;
  intent: AgentIntent;
  detectedLang: SupportedLang;
  entities: ExtractedEntities;
  missingSlots: string[];
  rawHistory: string[];
}

export interface DynamicDisplayCard {
  kind: AgentIntent;
  title: string;
  subtitle: string;
  primaryValue?: string;
  secondaryValue?: string;
  actionLabel?: string;
  deepLink?: string;
  icsUrl?: string;
  youtubeSearchUrl?: string;
  youtubeQuery?: string;
  summaryItems?: string[];
}

export interface AgentPlanResponse {
  sessionId: string;
  logId: number | null;
  stage: PipelineStage;
  intent: AgentIntent;
  detectedLang: SupportedLang;
  confidence: number;
  aiEngine: string;
  entities: ExtractedEntities;
  missingSlots: string[];
  steps: string[];
  requiresConfirmation: boolean;
  spokenPrompt: string;
  displayCard: DynamicDisplayCard;
  deepLink?: string;
  icsUrl?: string;
  verificationNote?: string;
  session: AgentSessionState;
}
