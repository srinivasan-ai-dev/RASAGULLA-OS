export type OperatingMode = 'offline' | 'online';

export interface RuntimeKeyConfig {
  provider?: 'sarvam' | 'groq' | 'openai' | 'wispr';
  apiKey?: string;
  sttKey?: string;
  sttUrl?: string;
}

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

export interface Contact {
  id: number;
  name: string;
  phone: string;
  upiId: string;
  relation: string;
  createdAt: string;
}

export interface TransactionRecord {
  id: number;
  type: string;
  contactName: string;
  amountInr: number | null;
  summary: string;
  deepLink: string | null;
  verified: boolean;
  createdAt: string;
}

export interface ReminderRecord {
  id: number;
  title: string;
  dueText: string;
  category: string;
  status: 'PENDING' | 'DONE';
  createdAt: string;
}

export interface ExecutionLogRecord {
  id: number;
  rawTranscript: string;
  detectedLang: string;
  intent: string;
  planJson: { steps?: string[] };
  status: string;
  verificationNote: string | null;
  createdAt: string;
}

export interface AgentSessionState {
  sessionId: string;
  intent: AgentIntent;
  detectedLang: SupportedLang;
  entities: Record<string, unknown>;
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
  entities: Record<string, unknown>;
  missingSlots: string[];
  steps: string[];
  requiresConfirmation: boolean;
  spokenPrompt: string;
  displayCard: DynamicDisplayCard;
  deepLink?: string;
  icsUrl?: string;
  verificationNote?: string;
  session: AgentSessionState;
  needsRetryVoice?: boolean;
}

export interface HealthStatus {
  ok: boolean;
  database: string;
  onnx: { ready: boolean; model: string; error: string | null };
  whisper?: { ready: boolean; model: string };
  optionalKeys: {
    llm: string;
    llamaCpp: string;
    wisprFlow: string;
    groq?: string;
    cloudMultilingual?: boolean;
  };
}
