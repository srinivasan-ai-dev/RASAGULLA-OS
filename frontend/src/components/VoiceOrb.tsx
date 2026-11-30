import { AudioLines, Info, Lock, Mic, MicOff, Send, Sparkles, Unlock, Volume2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { LanguagePack } from '../i18n/uiStrings';
import type { OperatingMode } from '../types/agent';

interface VoiceOrbProps {
  langPack: LanguagePack;
  mode: OperatingMode;
  onlineUnlocked: boolean;
  compact: boolean;
  isListening: boolean;
  isBusy: boolean;
  isSpeaking: boolean;
  handsFree: boolean;
  onToggleHandsFree: () => void;
  onMicToggle: () => void;
  onSubmitText: (text: string) => void;
  onOpenOnlineUnlock: () => void;
  liveTranscript: string;
  micSupported: boolean;
  sttEngine: 'browser' | 'whisper';
  onToggleSttEngine: () => void;
  largeText: boolean;
  highContrast: boolean;
}

export function VoiceOrb({
  langPack,
  mode,
  onlineUnlocked,
  compact,
  isListening,
  isBusy,
  isSpeaking,
  handsFree,
  onToggleHandsFree,
  onMicToggle,
  onSubmitText,
  onOpenOnlineUnlock,
  liveTranscript,
  micSupported,
  sttEngine,
  onToggleSttEngine,
  largeText,
  highContrast,
}: VoiceOrbProps) {
  const [typedText, setTypedText] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = typedText.trim();
    if (!trimmed || isBusy) return;
    onSubmitText(trimmed);
    setTypedText('');
  };

  const quickPrompts =
    mode === 'online'
      ? [
          'Write an email to team@company.com about tomorrow project demo',
          'Write a long WhatsApp message to Karthik inviting him to this weekend hackathon meetup',
          'Read today top India news',
          'Explain how UPI AutoPay works in simple points',
        ]
      : langPack.sampleCommands;

  return (
    <section className="flex flex-col items-center text-center space-y-3">
      {/* Subtle Top Mini Pills (Hands-Free & Engine) */}
      <div className="w-full flex items-center justify-between gap-2 px-1">
        <button
          type="button"
          onClick={onToggleHandsFree}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
            handsFree
              ? highContrast
                ? 'bg-emerald-950 border-emerald-500 text-emerald-300'
                : 'bg-white/80 border-violet-200/80 text-violet-700 shadow-sm'
              : highContrast
                ? 'bg-zinc-800 border-zinc-600 text-zinc-300'
                : 'bg-white/60 border-white/80 text-stone-500'
          }`}
        >
          <Sparkles className="w-3 h-3" />
          <span>{langPack.handsFreeLabel}: {handsFree ? 'ON' : 'OFF'}</span>
        </button>

        {isSpeaking ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-700 animate-pulse">
            <Volume2 className="w-3.5 h-3.5" />
            Speaking...
          </span>
        ) : (
          <button
            type="button"
            onClick={onToggleSttEngine}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
              highContrast
                ? 'bg-zinc-800 border-zinc-600 text-zinc-200'
                : 'bg-white/80 border-violet-200/80 text-indigo-700 shadow-sm'
            }`}
            title="Switch between Browser Speech and Whisper / Cloud STT"
          >
            {mode === 'online'
              ? onlineUnlocked
                ? 'Cloud AI STT'
                : 'Online Locked'
              : sttEngine === 'whisper'
                ? 'Offline Whisper (EN)'
                : 'Browser Mic (EN)'}
          </button>
        )}
      </div>

      {/* Hero Headline (Full in idle state, condensed when action card is active) */}
      {!compact && (
        <div className="pt-1 space-y-2 max-w-[330px]">
          <h2
            className={`font-extrabold tracking-tight leading-[1.12] ${
              largeText ? 'text-[26px]' : 'text-[23px]'
            } ${highContrast ? 'text-white' : 'text-slate-900'}`}
          >
            Your Voice Assistant
            <span
              className={`block bg-clip-text text-transparent bg-gradient-to-r ${
                mode === 'online'
                  ? 'from-indigo-600 via-violet-600 to-fuchsia-600'
                  : 'from-violet-700 via-purple-600 to-fuchsia-500'
              }`}
            >
              for Everyday Life
            </span>
          </h2>

          <div className="flex items-center justify-center gap-2 opacity-60">
            <span className="h-[1px] w-12 bg-gradient-to-r from-transparent to-violet-400" />
            <AudioLines className="w-4 h-4 text-violet-600" />
            <span className="h-[1px] w-12 bg-gradient-to-l from-transparent to-violet-400" />
          </div>

          <p
            className={`${largeText ? 'text-sm' : 'text-[13px]'} leading-snug ${
              highContrast ? 'text-zinc-300' : 'text-slate-600'
            }`}
          >
            {mode === 'online'
              ? 'Speak in 10 languages. Write long WhatsApp & Gmail drafts, check live news, or ask AI anything.'
              : "Speak naturally in English. I'll call, send WhatsApp, play videos, set reminders, and pay for you."}
          </p>
        </div>
      )}

      {/* Luminous 3D Iridescent Glass Sphere */}
      <div className="relative flex flex-col items-center justify-center py-1">
        <div
          className={`rounded-full flex items-center justify-center transition-all ${
            compact ? 'p-2' : 'p-3.5'
          } ${
            highContrast
              ? 'bg-zinc-800/60 border border-zinc-700'
              : 'bg-white/45 border border-white/80 shadow-[0_0_40px_rgba(167,139,250,0.22)]'
          }`}
        >
          <button
            type="button"
            onClick={onMicToggle}
            disabled={isBusy || !micSupported}
            aria-label={isListening ? 'Stop listening' : 'Start voice command'}
            className={`relative rounded-full flex items-center justify-center text-white transition-all active:scale-95 disabled:opacity-60 glass-sphere-orb ${
              compact ? 'w-20 h-20' : 'w-32 h-32'
            } ${isListening ? 'orb-listening' : 'hover:scale-[1.03]'}`}
          >
            {micSupported ? (
              <Mic className={`${compact ? 'w-8 h-8' : 'w-12 h-12'} drop-shadow-md`} />
            ) : (
              <MicOff className={`${compact ? 'w-8 h-8' : 'w-11 h-11'} drop-shadow-md`} />
            )}
          </button>
        </div>

        {/* Frosted Tap-to-Speak Pill */}
        <button
          type="button"
          onClick={onMicToggle}
          disabled={isBusy || !micSupported}
          className={`mt-2.5 inline-flex items-center gap-2 px-5 py-2 rounded-full font-bold transition active:scale-95 ${
            largeText ? 'text-base' : 'text-sm'
          } ${
            highContrast
              ? 'bg-zinc-800 border border-zinc-600 text-white'
              : 'bg-white/90 border border-white text-slate-900 shadow-[0_8px_20px_rgba(109,40,217,0.12)] hover:bg-white'
          }`}
        >
          <AudioLines className={`w-4 h-4 ${isListening ? 'text-fuchsia-600 animate-pulse' : 'text-violet-600'}`} />
          <span>
            {isBusy
              ? langPack.thinking
              : isListening
                ? langPack.listening
                : langPack.tapToSpeak}
          </span>
        </button>
      </div>

      {!micSupported && (
        <p className="text-xs text-amber-700 bg-amber-50/90 px-3 py-1 rounded-full">
          Microphone unavailable — type or tap any prompt below.
        </p>
      )}

      {liveTranscript && (
        <div
          className={`w-full rounded-2xl px-3.5 py-2 text-sm font-medium ${
            highContrast
              ? 'bg-zinc-800 text-amber-300 border border-zinc-700'
              : 'bg-white/85 text-slate-800 border border-violet-200/80 shadow-sm'
          }`}
        >
          “{liveTranscript}”
        </div>
      )}

      {/* Compact Command Bar */}
      <form onSubmit={handleSubmit} className="w-full flex gap-2">
        <input
          type="text"
          value={typedText}
          onChange={(e) => setTypedText(e.target.value)}
          placeholder={
            mode === 'online'
              ? 'Ask anything, write an email, long WhatsApp, news...'
              : langPack.inputPlaceholder
          }
          className={`flex-1 rounded-full px-4 py-2.5 text-sm border focus:outline-none focus:ring-2 focus:ring-violet-400 ${
            highContrast
              ? 'bg-zinc-900 border-zinc-700 text-white placeholder-zinc-400'
              : 'bg-white/85 border-white text-slate-900 placeholder-slate-400 shadow-sm'
          }`}
        />
        <button
          type="submit"
          disabled={isBusy || !typedText.trim()}
          aria-label="Send command"
          className="px-4 py-2.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-semibold text-sm flex items-center gap-1.5 disabled:opacity-40 shadow-md shadow-violet-500/20"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* Online Mode Unlocks Card / Quick Action Showcase (matches bottom banner in mockup) */}
      {!compact && (
        <>
          <button
            type="button"
            onClick={() => {
              if (mode === 'offline' || !onlineUnlocked) {
                onOpenOnlineUnlock();
              } else {
                onSubmitText('Read today top India news');
              }
            }}
            className={`w-full rounded-3xl p-3.5 border flex items-center justify-between gap-3 text-left transition active:scale-[0.99] ${
              highContrast
                ? 'bg-zinc-900 border-zinc-700 text-white'
                : 'bg-white/80 backdrop-blur-md border-white shadow-[0_10px_28px_rgba(124,58,237,0.08)] hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                {onlineUnlocked && mode === 'online' ? (
                  <Unlock className="w-4 h-4" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
              </div>
              <div>
                <p className="text-xs font-extrabold leading-tight">
                  {mode === 'online' && onlineUnlocked ? 'Online AI Active' : 'Online Mode Unlocks'}
                </p>
                <p className="text-[11px] opacity-70">
                  {mode === 'online' && onlineUnlocked ? 'All features ready' : 'Tap to connect key'}
                </p>
              </div>
            </div>

            <div className="h-8 w-[1px] bg-violet-200/70 shrink-0" />

            <div className="flex-1 min-w-0">
              <p className="text-xs font-extrabold truncate">
                Gmail • Long Chat • News • 10 Langs
              </p>
              <p className="text-[11px] opacity-70 flex items-center gap-1">
                {onlineUnlocked ? (
                  <span>Sarvam / Groq / OpenAI ready</span>
                ) : (
                  <>
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>With your API Key</span>
                  </>
                )}
              </p>
            </div>
          </button>

          {/* Compact Sample Voice Chips */}
          <div className="w-full flex flex-wrap justify-center gap-1.5 pt-0.5">
            {quickPrompts.map((cmd) => (
              <button
                key={cmd}
                type="button"
                disabled={isBusy}
                onClick={() => onSubmitText(cmd)}
                className={`text-left rounded-full px-3 py-1 text-[11px] font-semibold border transition active:scale-95 disabled:opacity-50 ${
                  highContrast
                    ? 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-violet-400'
                    : 'bg-white/75 border-white text-slate-700 hover:bg-violet-50 hover:border-violet-200 shadow-sm'
                }`}
              >
                {cmd.length > 42 ? `${cmd.slice(0, 40)}...` : cmd}
              </button>
            ))}
          </div>

          <p className="text-[11px] opacity-60 flex items-center justify-center gap-1 pt-1">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>No mandatory login. Start speaking offline or add an API key.</span>
          </p>
        </>
      )}
    </section>
  );
}
