import {
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Mail,
  MessageCircle,
  Newspaper,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Volume2,
  Wallet,
  XCircle,
  Youtube,
} from 'lucide-react';
import type { LanguagePack } from '../i18n/uiStrings';
import type { AgentIntent, AgentPlanResponse, Contact } from '../types/agent';

interface DynamicActionCardProps {
  plan: AgentPlanResponse;
  langPack: LanguagePack;
  contacts: Contact[];
  isBusy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onReplayVoice: (text: string, lang: string) => void;
  onQuickIntent: (command: string) => void;
  largeText: boolean;
  highContrast: boolean;
}

function getIntentIcon(intent: AgentIntent) {
  switch (intent) {
    case 'SEND_PAYMENT':
    case 'CHECK_BALANCE':
      return <Wallet className="w-6 h-6 text-emerald-600" />;
    case 'MAKE_CALL':
      return <PhoneCall className="w-6 h-6 text-blue-600" />;
    case 'SEND_WHATSAPP':
      return <MessageCircle className="w-6 h-6 text-green-600" />;
    case 'SEND_EMAIL':
      return <Mail className="w-6 h-6 text-rose-600" />;
    case 'GET_NEWS':
      return <Newspaper className="w-6 h-6 text-sky-600" />;
    case 'ONLINE_CHAT':
      return <Sparkles className="w-6 h-6 text-violet-600" />;
    case 'CREATE_REMINDER':
      return <CalendarPlus className="w-6 h-6 text-amber-600" />;
    case 'PLAY_YOUTUBE':
      return <Youtube className="w-6 h-6 text-red-600" />;
    default:
      return <ShieldCheck className="w-6 h-6 text-indigo-600" />;
  }
}

const STAGE_LABELS = ['Voice', 'AI Understand', 'Plan', 'Confirm', 'Verified'];

function getStageIndex(stage: AgentPlanResponse['stage']): number {
  switch (stage) {
    case 'CAPTURE':
      return 0;
    case 'NLU':
      return 1;
    case 'PLAN':
    case 'NEEDS_INFO':
      return 2;
    case 'AWAITING_CONFIRMATION':
      return 3;
    case 'EXECUTED':
    case 'VERIFIED':
      return 4;
    default:
      return 3;
  }
}

export function DynamicActionCard({
  plan,
  langPack,
  contacts,
  isBusy,
  onConfirm,
  onCancel,
  onReplayVoice,
  onQuickIntent,
  largeText,
  highContrast,
}: DynamicActionCardProps) {
  const activeIdx = getStageIndex(plan.stage);
  const isVerified = plan.stage === 'VERIFIED';
  const isCancelled = plan.stage === 'CANCELLED';
  const isConfirming = plan.stage === 'AWAITING_CONFIRMATION';
  const isNeedsInfo = plan.stage === 'NEEDS_INFO';

  return (
    <section
      className={`rounded-3xl p-5 border-2 transition-all ${
        isVerified
          ? highContrast
            ? 'bg-zinc-900 border-emerald-500 text-white'
            : 'bg-white border-emerald-400 text-stone-900 shadow-md'
          : isConfirming
            ? highContrast
              ? 'bg-zinc-900 border-orange-400 text-white'
              : 'bg-white border-orange-300 text-stone-900 shadow-md'
            : isCancelled
              ? highContrast
                ? 'bg-zinc-900 border-zinc-600 text-zinc-200'
                : 'bg-stone-50 border-stone-300 text-stone-700'
              : highContrast
                ? 'bg-zinc-900 border-amber-400 text-white'
                : 'bg-amber-50/70 border-amber-300 text-stone-900 shadow-sm'
      }`}
    >
      {/* 5-Stage Pipeline Tracker */}
      <div className="flex items-center justify-between gap-1 mb-4">
        {STAGE_LABELS.map((label, idx) => {
          const done = !isCancelled && idx <= activeIdx;
          return (
            <div key={label} className="flex-1 flex flex-col items-center">
              <div
                className={`h-1.5 w-full rounded-full ${
                  isCancelled && idx >= 3
                    ? 'bg-rose-400'
                    : done
                      ? isVerified
                        ? 'bg-emerald-500'
                        : 'bg-orange-500'
                      : highContrast
                        ? 'bg-zinc-700'
                        : 'bg-stone-200'
                }`}
              />
              <span
                className={`mt-1 text-[10px] font-semibold ${
                  done
                    ? highContrast
                      ? 'text-white'
                      : 'text-stone-800'
                    : 'text-stone-400'
                }`}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Metadata Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-2xl bg-stone-100 text-stone-800">
            {getIntentIcon(plan.intent)}
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-violet-600">
              {plan.detectedLang} • {Math.round(plan.confidence * 100)}% match
            </span>
            <h2 className={`font-extrabold leading-tight ${largeText ? 'text-xl' : 'text-lg'}`}>
              {plan.displayCard.title}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onReplayVoice(plan.spokenPrompt, plan.detectedLang)}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold ${
            highContrast ? 'bg-zinc-800 text-amber-300' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
          }`}
          title="Read aloud again"
        >
          <Volume2 className="w-3.5 h-3.5" />
          Speak
        </button>
      </div>

      {/* Primary Card Details */}
      <p className={`${largeText ? 'text-base' : 'text-sm'} opacity-85 mb-3`}>
        {plan.displayCard.subtitle}
      </p>

      {plan.displayCard.primaryValue && (
        <div
          className={`rounded-2xl px-4 py-3 mb-3 font-bold text-center ${
            largeText ? 'text-2xl' : 'text-xl'
          } ${highContrast ? 'bg-zinc-800 text-amber-300' : 'bg-stone-50 text-stone-900 border border-stone-200'}`}
        >
          {plan.displayCard.primaryValue}
        </div>
      )}

      {/* Spoken Question / Readback Box */}
      <div
        className={`rounded-2xl p-3.5 mb-3 text-sm leading-relaxed flex items-start gap-2.5 ${
          highContrast ? 'bg-zinc-800/90 text-zinc-100' : 'bg-violet-50 text-slate-800 border border-violet-100'
        }`}
      >
        <Volume2 className="w-4 h-4 mt-0.5 shrink-0 text-violet-600" />
        <span>“{plan.spokenPrompt}”</span>
      </div>

      {/* Daily Summary / Draft Paragraphs / Live News */}
      {plan.displayCard.summaryItems && plan.displayCard.summaryItems.length > 0 && (
        <ul className="space-y-1.5 mb-3">
          {plan.displayCard.summaryItems.map((item, i) => (
            <li
              key={i}
              className={`text-sm rounded-xl px-3 py-2 whitespace-pre-wrap leading-relaxed ${
                highContrast ? 'bg-zinc-800 text-zinc-100' : 'bg-white/90 border border-violet-100'
              }`}
            >
              {item}
            </li>
          ))}
        </ul>
      )}

      {/* Quick Clarification Chips when Contact is Missing */}
      {isNeedsInfo && plan.missingSlots.includes('contact') && contacts.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {contacts.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onQuickIntent(c.name)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-white border border-orange-300 text-stone-800 hover:bg-orange-100"
            >
              {c.name} <span className="opacity-65">({c.relation})</span>
            </button>
          ))}
        </div>
      )}

      {/* Quick Clarification Chips when UNKNOWN */}
      {isNeedsInfo && plan.intent === 'UNKNOWN' && (
        <div className="flex flex-wrap gap-2 mb-3">
          {[
            { label: 'Pay via GPay', cmd: 'Send 500 to my son' },
            { label: 'Call Doctor', cmd: 'Call Dr. Sharma' },
            { label: 'WhatsApp Family', cmd: 'WhatsApp Priya saying I am fine' },
            { label: 'Set Reminder', cmd: 'Remind me BP medicine 8 PM' },
            { label: 'Play YouTube', cmd: 'Play Hanuman Chalisa on YouTube' },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => onQuickIntent(opt.cmd)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-white border border-amber-300 text-stone-800 hover:bg-amber-100"
            >
              <HelpCircle className="w-3.5 h-3.5 text-amber-600" />
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Mandatory Human Confirmation Gate Buttons */}
      {isConfirming && (
        <div className="grid grid-cols-2 gap-3 mt-3">
          <button
            type="button"
            disabled={isBusy}
            onClick={onConfirm}
            className="py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm active:scale-95 disabled:opacity-50"
          >
            <CheckCircle2 className="w-5 h-5" />
            {langPack.confirmBtn}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="py-3.5 px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm active:scale-95 disabled:opacity-50"
          >
            <XCircle className="w-5 h-5" />
            {langPack.cancelBtn}
          </button>
        </div>
      )}

      {/* Verified Real Action Trigger (upi://pay, tel:, wa.me, YouTube, .ics) */}
      {isVerified && (plan.deepLink || plan.icsUrl) && (
        <a
          href={plan.deepLink || plan.icsUrl}
          target={plan.deepLink?.startsWith('http') ? '_blank' : undefined}
          rel="noopener noreferrer"
          className="mt-2 w-full py-3.5 px-4 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm"
        >
          <ExternalLink className="w-5 h-5" />
          {plan.displayCard.actionLabel || 'Open App Action'}
        </a>
      )}

      {/* Verification Note + Steps */}
      <div className="mt-3 pt-3 border-t border-stone-200/70 text-xs space-y-1 opacity-80">
        {isVerified && plan.verificationNote && (
          <p className="font-bold text-emerald-600 flex items-center gap-1">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            VERIFIED ✓ — {plan.verificationNote}
          </p>
        )}
        <p className="font-medium">Engine: {plan.aiEngine}</p>
        <details>
          <summary className="cursor-pointer font-semibold">View Agent Steps ({plan.steps.length})</summary>
          <ul className="mt-1 space-y-0.5 pl-2">
            {plan.steps.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}
