import { Lock, Mail, MessageCircle, Send, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Contact, OperatingMode, TransactionRecord } from '../types/agent';

interface WhatsAppTabProps {
  contacts: Contact[];
  transactions: TransactionRecord[];
  mode: OperatingMode;
  onlineUnlocked: boolean;
  onTriggerVoiceCommand: (cmd: string) => void;
  onOpenOnlineUnlock: () => void;
  highContrast: boolean;
  largeText: boolean;
}

export function WhatsAppTab({
  contacts,
  transactions,
  mode,
  onlineUnlocked,
  onTriggerVoiceCommand,
  onOpenOnlineUnlock,
  highContrast,
  largeText,
}: WhatsAppTabProps) {
  const [channel, setChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [selectedContact, setSelectedContact] = useState(contacts[0]?.name || '');
  const [message, setMessage] = useState('');
  const [longDraftAi, setLongDraftAi] = useState(false);

  const [emailTo, setEmailTo] = useState('');
  const [emailTopic, setEmailTopic] = useState('');

  const commLogs = transactions.filter((t) => t.type === 'WHATSAPP' || t.type === 'EMAIL');
  const canOnline = mode === 'online' && onlineUnlocked;

  const handleSendWhatsApp = (e: FormEvent) => {
    e.preventDefault();
    const target = selectedContact || contacts[0]?.name || '';
    if (!target || !message.trim()) return;
    if (longDraftAi && canOnline) {
      onTriggerVoiceCommand(`Write a detailed long WhatsApp message to ${target} about: ${message.trim()}`);
    } else {
      onTriggerVoiceCommand(`WhatsApp ${target} saying ${message.trim()}`);
    }
    setMessage('');
  };

  const handleDraftEmail = (e: FormEvent) => {
    e.preventDefault();
    if (!canOnline) {
      onOpenOnlineUnlock();
      return;
    }
    if (!emailTo.trim() || !emailTopic.trim()) return;
    onTriggerVoiceCommand(`Write a complete professional email to ${emailTo.trim()} about ${emailTopic.trim()}`);
    setEmailTopic('');
  };

  return (
    <div className="space-y-3">
      {/* Channel Toggle: WhatsApp vs Gmail Email */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setChannel('whatsapp')}
          className={`py-2.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5 border transition ${
            channel === 'whatsapp'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
              : highContrast
                ? 'bg-zinc-900 border-zinc-700 text-zinc-300'
                : 'bg-white/80 border-white text-slate-700 shadow-sm'
          }`}
        >
          <MessageCircle className="w-4 h-4" />
          WhatsApp
        </button>
        <button
          type="button"
          onClick={() => setChannel('email')}
          className={`py-2.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5 border transition ${
            channel === 'email'
              ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white border-transparent shadow-sm'
              : highContrast
                ? 'bg-zinc-900 border-zinc-700 text-zinc-300'
                : 'bg-white/80 border-white text-slate-700 shadow-sm'
          }`}
        >
          <Mail className="w-4 h-4" />
          Gmail {!canOnline && <Lock className="w-3 h-3 opacity-80" />}
        </button>
      </div>

      {channel === 'whatsapp' ? (
        <div
          className={`rounded-3xl p-4 border ${
            highContrast
              ? 'bg-zinc-900 border-zinc-700 text-white'
              : 'bg-white/85 backdrop-blur border-white text-slate-900 shadow-sm'
          }`}
        >
          <h2 className={`font-extrabold mb-3 flex items-center gap-2 ${largeText ? 'text-xl' : 'text-lg'}`}>
            <MessageCircle className="w-5 h-5 text-emerald-600" />
            WhatsApp Messaging
          </h2>

          <form onSubmit={handleSendWhatsApp} className="space-y-2.5 mb-4">
            <select
              value={selectedContact || contacts[0]?.name || ''}
              onChange={(e) => setSelectedContact(e.target.value)}
              aria-label="Select contact for WhatsApp"
              className={`w-full rounded-xl px-3 py-2.5 text-sm border font-semibold ${
                highContrast ? 'bg-zinc-800 border-zinc-600 text-white' : 'bg-stone-50 border-stone-200 text-slate-900'
              }`}
            >
              {contacts.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name} ({c.relation})
                </option>
              ))}
            </select>

            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                longDraftAi && canOnline
                  ? 'Describe points & Online AI writes a full detailed message...'
                  : 'Type your message (or brief note)...'
              }
              className={`w-full rounded-xl px-3 py-2.5 text-sm border resize-none ${
                highContrast
                  ? 'bg-zinc-800 border-zinc-600 text-white placeholder-zinc-400'
                  : 'bg-stone-50 border-stone-200 text-slate-900'
              }`}
            />

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!canOnline) {
                    onOpenOnlineUnlock();
                    return;
                  }
                  setLongDraftAi((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition ${
                  longDraftAi && canOnline
                    ? 'bg-violet-600 text-white border-violet-600'
                    : highContrast
                      ? 'bg-zinc-800 border-zinc-600 text-zinc-200'
                      : 'bg-violet-50 border-violet-200 text-violet-800'
                }`}
              >
                {canOnline ? <Sparkles className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {canOnline
                  ? longDraftAi
                    ? 'AI Long Draft: ON'
                    : 'AI Long Draft'
                  : 'Long AI Draft (Online Key)'}
              </button>

              <button
                type="submit"
                disabled={!message.trim()}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold text-sm flex items-center gap-1.5 disabled:opacity-40 hover:bg-emerald-700"
              >
                <Send className="w-4 h-4" />
                Prepare
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {contacts.map((c) => (
              <a
                key={c.id}
                href={`https://wa.me/${c.phone.replace(/[^\d]/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`rounded-2xl p-3 border flex items-center justify-between ${
                  highContrast ? 'bg-zinc-800 border-zinc-700' : 'bg-stone-50 border-stone-200 hover:bg-emerald-50'
                }`}
              >
                <div>
                  <p className={`font-bold ${largeText ? 'text-base' : 'text-sm'}`}>{c.name}</p>
                  <p className="text-xs opacity-70">{c.relation} • {c.phone}</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                  Chat →
                </span>
              </a>
            ))}
          </div>
        </div>
      ) : (
        <div
          className={`rounded-3xl p-4 border space-y-3 ${
            highContrast
              ? 'bg-zinc-900 border-zinc-700 text-white'
              : 'bg-white/85 backdrop-blur border-white text-slate-900 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className={`font-extrabold flex items-center gap-2 ${largeText ? 'text-xl' : 'text-lg'}`}>
              <Mail className="w-5 h-5 text-violet-600" />
              Compose Gmail Email
            </h2>
            {!canOnline && (
              <button
                type="button"
                onClick={onOpenOnlineUnlock}
                className="px-2.5 py-1 rounded-full bg-violet-100 text-violet-800 text-xs font-bold flex items-center gap-1"
              >
                <Lock className="w-3 h-3" /> Unlock Online
              </button>
            )}
          </div>

          <p className="text-xs opacity-75">
            Speak or enter the recipient & key points — AI drafts the full subject & multi-paragraph body, asks your confirmation, and opens Gmail ready to send.
          </p>

          <form onSubmit={handleDraftEmail} className="space-y-2.5">
            <input
              type="email"
              required
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              placeholder="Recipient email (e.g. manager@company.com)"
              className={`w-full rounded-xl px-3 py-2.5 text-sm border ${
                highContrast ? 'bg-zinc-800 border-zinc-600 text-white' : 'bg-stone-50 border-stone-200 text-slate-900'
              }`}
            />
            <textarea
              rows={3}
              required
              value={emailTopic}
              onChange={(e) => setEmailTopic(e.target.value)}
              placeholder="What should the email say? (e.g., Requesting 2 days leave next week due to family travel...)"
              className={`w-full rounded-xl px-3 py-2.5 text-sm border resize-none ${
                highContrast ? 'bg-zinc-800 border-zinc-600 text-white' : 'bg-stone-50 border-stone-200 text-slate-900'
              }`}
            />
            <button
              type="submit"
              disabled={!emailTo.trim() || !emailTopic.trim()}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-bold text-sm flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Sparkles className="w-4 h-4" />
              {canOnline ? 'Draft Full Email & Preview' : 'Unlock Online Mode to Draft Email'}
            </button>
          </form>
        </div>
      )}

      {commLogs.length > 0 && (
        <div
          className={`rounded-3xl p-4 border ${
            highContrast
              ? 'bg-zinc-900 border-zinc-700 text-white'
              : 'bg-white/80 backdrop-blur border-white text-slate-900 shadow-sm'
          }`}
        >
          <h3 className="font-bold text-sm mb-2">Recent WhatsApp & Email Actions</h3>
          <div className="space-y-1.5">
            {commLogs.map((t) => (
              <p key={t.id} className="text-xs opacity-80">• {t.summary}</p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
