import type {
  AgentPlanResponse,
  AgentSessionState,
  Contact,
  ExecutionLogRecord,
  HealthStatus,
  OperatingMode,
  ReminderRecord,
  RuntimeKeyConfig,
  SupportedLang,
  TransactionRecord,
} from '../types/agent';

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getHealth: () => apiJson<HealthStatus>('/api/health'),

  verifyKey: (runtimeKeys: RuntimeKeyConfig) =>
    apiJson<{ valid: boolean; provider: string; message: string }>('/api/agent/verify-key', {
      method: 'POST',
      body: JSON.stringify(runtimeKeys),
    }),

  transcribePcm: (
    pcmFloat32: Float32Array,
    lang: SupportedLang,
    mode: OperatingMode = 'offline',
    runtimeKeys?: RuntimeKeyConfig
  ) => {
    const bytes = new Uint8Array(pcmFloat32.buffer, pcmFloat32.byteOffset, pcmFloat32.byteLength);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const pcmBase64 = btoa(binary);
    return apiJson<{
      text: string;
      engine: string;
      requiresOnlineKey?: boolean;
      message?: string;
    }>('/api/agent/transcribe', {
      method: 'POST',
      body: JSON.stringify({ pcmBase64, lang, mode, runtimeKeys }),
    });
  },

  planTurn: (
    transcript: string,
    preferredLang: SupportedLang,
    session: AgentSessionState | null,
    mode: OperatingMode = 'offline',
    runtimeKeys?: RuntimeKeyConfig
  ) =>
    apiJson<AgentPlanResponse>('/api/agent/plan', {
      method: 'POST',
      body: JSON.stringify({ transcript, preferredLang, session, mode, runtimeKeys }),
    }),

  confirmTurn: (payload: {
    logId: number | null;
    session: AgentSessionState;
    spokenReply?: string;
    aiEngine?: string;
    confidence?: number;
    steps?: string[];
    mode?: OperatingMode;
    runtimeKeys?: RuntimeKeyConfig;
  }) =>
    apiJson<AgentPlanResponse>('/api/agent/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  cancelTurn: (logId: number | null, session?: AgentSessionState | null) =>
    apiJson<{ stage: 'CANCELLED'; logId: number | null; spokenPrompt: string; verificationNote: string }>(
      '/api/agent/cancel',
      {
        method: 'POST',
        body: JSON.stringify({ logId, session }),
      }
    ),

  getContacts: () => apiJson<Contact[]>('/api/contacts'),
  saveContact: (contact: { name: string; phone: string; upiId?: string; relation: string }) =>
    apiJson<Contact>('/api/contacts', {
      method: 'POST',
      body: JSON.stringify(contact),
    }),
  updateContact: (id: number, contact: { name: string; phone: string; upiId?: string; relation: string }) =>
    apiJson<Contact>(`/api/contacts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(contact),
    }),
  deleteContact: (id: number) =>
    apiJson<{ deleted: boolean }>(`/api/contacts/${id}`, { method: 'DELETE' }),

  getTransactions: () => apiJson<TransactionRecord[]>('/api/transactions'),
  getReminders: () => apiJson<ReminderRecord[]>('/api/reminders'),
  toggleReminder: (id: number, status: 'PENDING' | 'DONE') =>
    apiJson<ReminderRecord>(`/api/reminders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  getLogs: () => apiJson<ExecutionLogRecord[]>('/api/logs'),
};
