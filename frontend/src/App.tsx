import {
  Bell,
  CheckCircle2,
  Contrast,
  HelpCircle,
  History,
  KeyRound,
  Lock,
  MessageCircle,
  Mic,
  PhoneCall,
  Settings,
  Type,
  Unlock,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuditTab } from './components/AuditTab';
import { ContactsTab } from './components/ContactsTab';
import { DynamicActionCard } from './components/DynamicActionCard';
import { PayBillsTab } from './components/PayBillsTab';
import { RemindersYouTubeTab } from './components/RemindersYouTubeTab';
import { VoiceOrb } from './components/VoiceOrb';
import { WhatsAppTab } from './components/WhatsAppTab';
import { LANGUAGES, getLangPack } from './i18n/uiStrings';
import { api } from './services/api';
import { startPcmCapture, type ActiveAudioCapture } from './utils/audioRecorder';
import type {
  AgentPlanResponse,
  Contact,
  ExecutionLogRecord,
  HealthStatus,
  OperatingMode,
  ReminderRecord,
  RuntimeKeyConfig,
  SupportedLang,
  TransactionRecord,
} from './types/agent';

interface SpeechRecEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecEvent) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type TabKey = 'call' | 'whatsapp' | 'voice' | 'pay' | 'media' | 'history';

const STORAGE_KEY = 'rasagulla_runtime_keys';

function loadSavedRuntimeKeys(): RuntimeKeyConfig | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as RuntimeKeyConfig;
    return parsed?.apiKey?.trim() ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export default function App() {
  const [selectedLang, setSelectedLang] = useState<SupportedLang>('en-IN');
  const [activeTab, setActiveTab] = useState<TabKey>('voice');
  const [mode, setMode] = useState<OperatingMode>('offline');
  const [runtimeKeys, setRuntimeKeys] = useState<RuntimeKeyConfig | undefined>(() => loadSavedRuntimeKeys());
  const [largeText, setLargeText] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [handsFree, setHandsFree] = useState(true);
  const [showStatusDrawer, setShowStatusDrawer] = useState(false);
  const [showHelpSheet, setShowHelpSheet] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);

  const [keyProvider, setKeyProvider] = useState<'sarvam' | 'groq' | 'openai' | 'wispr'>(
    () => runtimeKeys?.provider || 'sarvam'
  );
  const [keyInput, setKeyInput] = useState(() => runtimeKeys?.apiKey || '');
  const [wisprUrlInput, setWisprUrlInput] = useState(() => runtimeKeys?.sttUrl || '');
  const [keyStatusMsg, setKeyStatusMsg] = useState<string | null>(null);
  const [verifyingKey, setVerifyingKey] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sttEngine, setSttEngine] = useState<'browser' | 'whisper'>(() => {
    if (typeof navigator !== 'undefined' && 'brave' in navigator) return 'whisper';
    return 'browser';
  });

  const [activePlan, setActivePlan] = useState<AgentPlanResponse | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [logs, setLogs] = useState<ExecutionLogRecord[]>([]);

  const recRef = useRef<BrowserSpeechRecognition | null>(null);
  const whisperCaptureRef = useRef<ActiveAudioCapture | null>(null);
  const activePlanRef = useRef<AgentPlanResponse | null>(null);
  const handsFreeRef = useRef(handsFree);
  const selectedLangRef = useRef(selectedLang);
  const sttEngineRef = useRef(sttEngine);
  const modeRef = useRef<OperatingMode>(mode);
  const runtimeKeysRef = useRef<RuntimeKeyConfig | undefined>(runtimeKeys);
  const lastInputWasVoiceRef = useRef(false);

  const onlineUnlocked = Boolean(health?.optionalKeys?.cloudMultilingual || runtimeKeys?.apiKey?.trim());
  const onlineActive = mode === 'online' && onlineUnlocked;
  const onlineActiveRef = useRef(onlineActive);

  activePlanRef.current = activePlan;
  handsFreeRef.current = handsFree;
  selectedLangRef.current = selectedLang;
  sttEngineRef.current = sttEngine;
  modeRef.current = mode;
  runtimeKeysRef.current = runtimeKeys;
  onlineActiveRef.current = onlineActive;

  const speechCtor =
    typeof window !== 'undefined'
      ? (window as unknown as {
          SpeechRecognition?: new () => BrowserSpeechRecognition;
          webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
        }).SpeechRecognition ||
        (window as unknown as {
          webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
        }).webkitSpeechRecognition
      : undefined;

  const mediaSupported =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  const micSupported = Boolean(speechCtor) || mediaSupported;
  const langPack = getLangPack(onlineActive ? selectedLang : 'en-IN');

  const refreshData = useCallback(async () => {
    try {
      const [h, c, t, r, l] = await Promise.all([
        api.getHealth(),
        api.getContacts(),
        api.getTransactions(),
        api.getReminders(),
        api.getLogs(),
      ]);
      setHealth(h);
      setContacts(c);
      setTransactions(t);
      setReminders(r);
      setLogs(l);
      if (h.optionalKeys?.cloudMultilingual) {
        setMode('online');
      }
    } catch {
      // Backend may still be warming up on first load
    }
  }, []);

  useEffect(() => {
    refreshData();
    const timer = setInterval(() => {
      api.getHealth().then(setHealth).catch(() => {});
    }, 8000);
    return () => clearInterval(timer);
  }, [refreshData]);

  useEffect(() => {
    if (!onlineActive && selectedLang !== 'en-IN') {
      setSelectedLang('en-IN');
    }
  }, [onlineActive, selectedLang]);

  const handleSwitchMode = (target: OperatingMode) => {
    setErrorMsg(null);
    setActivePlan(null);
    if (target === 'offline') {
      setMode('offline');
      setSelectedLang('en-IN');
      return;
    }
    if (!onlineUnlocked) {
      setKeyStatusMsg(null);
      setShowKeyModal(true);
      return;
    }
    setMode('online');
  };

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setKeyStatusMsg('Please paste your Groq, OpenAI, or Wispr Flow API key.');
      return;
    }
    const candidate: RuntimeKeyConfig = {
      provider: keyProvider,
      apiKey: trimmed,
      sttUrl: keyProvider === 'wispr' ? wisprUrlInput.trim() : undefined,
    };
    setVerifyingKey(true);
    setKeyStatusMsg(null);
    try {
      const check = await api.verifyKey(candidate);
      if (!check.valid) {
        setKeyStatusMsg(check.message);
        setVerifyingKey(false);
        return;
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(candidate));
      setRuntimeKeys(candidate);
      setMode('online');
      setShowKeyModal(false);
      setErrorMsg(null);
    } catch {
      setKeyStatusMsg('Could not verify API key right now.');
    } finally {
      setVerifyingKey(false);
    }
  };

  const handleClearRuntimeKey = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setRuntimeKeys(undefined);
    setKeyInput('');
    setWisprUrlInput('');
    setKeyStatusMsg(null);
    if (!health?.optionalKeys?.cloudMultilingual) {
      setMode('offline');
      setSelectedLang('en-IN');
    }
  };

  const startWhisperListening = useCallback(async () => {
    const useOnline = modeRef.current === 'online' && onlineActiveRef.current;
    setErrorMsg(null);
    setLiveTranscript(
      useOnline
        ? 'Listening via Cloud AI...'
        : 'Listening offline via Whisper (English)...'
    );
    setIsListening(true);
    try {
      const capture = await startPcmCapture({
        onSpeechDetected: () => {
          setLiveTranscript('Hearing your voice... pause when done');
        },
        onComplete: async (pcm) => {
          whisperCaptureRef.current = null;
          setIsListening(false);
          setIsBusy(true);
          const isOnlineNow = modeRef.current === 'online' && onlineActiveRef.current;
          setLiveTranscript(
            isOnlineNow
              ? 'Transcribing with Cloud AI...'
              : 'Transcribing offline with Whisper (English)...'
          );
          try {
            const activeLang = isOnlineNow ? selectedLangRef.current : 'en-IN';
            const res = await api.transcribePcm(
              pcm,
              activeLang,
              modeRef.current,
              isOnlineNow ? runtimeKeysRef.current : undefined
            );
            if (res.requiresOnlineKey) {
              setLiveTranscript('');
              setErrorMsg(
                res.message ||
                  'Other Indian languages work online with API keys (Groq / OpenAI / Wispr Flow).'
              );
              setIsBusy(false);
              return;
            }
            if (!res.text) {
              setLiveTranscript('');
              setErrorMsg('No speech detected. Tap the mic orb and speak clearly.');
              setIsBusy(false);
              return;
            }
            lastInputWasVoiceRef.current = true;
            await processUserInput(res.text);
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Transcription failed.');
            setIsBusy(false);
          }
        },
        onError: (msg) => {
          whisperCaptureRef.current = null;
          setIsListening(false);
          setErrorMsg(msg);
        },
      });
      whisperCaptureRef.current = capture;
    } catch (err) {
      setIsListening(false);
      setErrorMsg(err instanceof Error ? err.message : 'Microphone permission denied.');
    }
  }, []);

  const startListening = useCallback(() => {
    if (sttEngineRef.current === 'whisper' || !speechCtor) {
      void startWhisperListening();
      return;
    }
    try {
      recRef.current?.abort();
    } catch {
      // ignore
    }

    const recognition = new speechCtor();
    recognition.lang = onlineActiveRef.current ? selectedLangRef.current : 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalTranscript = '';

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalTranscript += res[0].transcript + ' ';
        } else {
          interim += res[0].transcript;
        }
      }
      setLiveTranscript((finalTranscript || interim).trim());
    };

    recognition.onerror = (ev) => {
      setIsListening(false);
      if (ev.error === 'network' || ev.error === 'service-not-allowed') {
        // Browser blocked cloud Web Speech (e.g. Brave or offline) — seamlessly switch to Offline Whisper
        setSttEngine('whisper');
        sttEngineRef.current = 'whisper';
        void startWhisperListening();
        return;
      }
      if (ev.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setErrorMsg(`Mic error: ${ev.error}`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      const spoken = finalTranscript.trim();
      if (spoken) {
        lastInputWasVoiceRef.current = true;
        void processUserInput(spoken);
      }
    };

    recRef.current = recognition;
    setErrorMsg(null);
    setLiveTranscript('');
    setIsListening(true);
    try {
      recognition.start();
    } catch {
      setIsListening(false);
    }
  }, [speechCtor, startWhisperListening]);

  const speakPrompt = useCallback(
    (text: string, lang: string, autoListenAfter = false) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang;
        utterance.rate = 0.96;

        const voices = window.speechSynthesis.getVoices();
        const langPrefix = lang.split('-')[0].toLowerCase();
        const matchedVoice =
          voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
          voices.find((v) => v.lang.toLowerCase().includes('in'));
        if (matchedVoice) utterance.voice = matchedVoice;

        setIsSpeaking(true);
        utterance.onend = () => {
          setIsSpeaking(false);
          if (autoListenAfter && handsFreeRef.current && micSupported) {
            setTimeout(() => startListening(), 280);
          }
        };
        utterance.onerror = () => {
          setIsSpeaking(false);
        };
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    [micSupported, startListening]
  );

  const launchVerifiedAction = useCallback((plan: AgentPlanResponse) => {
    if (plan.stage !== 'VERIFIED') return;
    const target = plan.deepLink || plan.icsUrl;
    if (!target) return;

    if (target.startsWith('http')) {
      const opened = window.open(target, '_blank', 'noopener,noreferrer');
      if (!opened) {
        setErrorMsg('Popup blocked by browser — please allow popups for localhost:3000 (or tap the button below).');
      }
      return;
    }

    // Trigger custom OS scheme (upi://pay, tel:) or .ics calendar download automatically
    const anchor = document.createElement('a');
    anchor.href = target;
    if (plan.icsUrl && target === plan.icsUrl) {
      anchor.download = '';
    }
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }, []);

  const processUserInput = async (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;
    setIsBusy(true);
    setErrorMsg(null);
    setLiveTranscript(text);

    try {
      const current = activePlanRef.current;

      // If waiting at the Confirmation Gate, evaluate spoken Yes / Cancel hands-free
      if (current && current.stage === 'AWAITING_CONFIRMATION') {
        const res = await api.confirmTurn({
          logId: current.logId,
          session: current.session,
          spokenReply: text,
          aiEngine: current.aiEngine,
          confidence: current.confidence,
          steps: current.steps,
          mode: modeRef.current,
          runtimeKeys: modeRef.current === 'online' ? runtimeKeysRef.current : undefined,
        });

        if (res.needsRetryVoice) {
          speakPrompt(res.spokenPrompt, current.detectedLang, lastInputWasVoiceRef.current);
          return;
        }

        if (res.stage === 'CANCELLED') {
          setActivePlan({
            ...current,
            stage: 'CANCELLED',
            spokenPrompt: res.spokenPrompt,
            verificationNote: res.verificationNote,
            requiresConfirmation: false,
            displayCard: {
              kind: current.intent,
              title: 'Cancelled',
              subtitle: 'Nothing was sent or changed',
            },
          });
          speakPrompt(res.spokenPrompt, current.detectedLang, false);
          await refreshData();
          return;
        }

        setActivePlan(res);
        speakPrompt(res.spokenPrompt, res.detectedLang, false);
        launchVerifiedAction(res);
        await refreshData();
        return;
      }

      // Otherwise plan a new turn (or merge into NEEDS_INFO multi-turn session)
      const activeSession =
        current && current.stage === 'NEEDS_INFO' ? current.session : null;
      const plan = await api.planTurn(
        text,
        onlineActiveRef.current ? selectedLangRef.current : 'en-IN',
        activeSession,
        modeRef.current,
        modeRef.current === 'online' ? runtimeKeysRef.current : undefined
      );
      setActivePlan(plan);

      const shouldAutoListen =
        lastInputWasVoiceRef.current &&
        (plan.stage === 'AWAITING_CONFIRMATION' || plan.stage === 'NEEDS_INFO');

      speakPrompt(plan.spokenPrompt, plan.detectedLang, shouldAutoListen);
      if (plan.stage === 'VERIFIED') {
        launchVerifiedAction(plan);
      }
      if (plan.stage === 'VERIFIED' || plan.stage === 'CANCELLED' || plan.stage === 'AWAITING_CONFIRMATION') {
        await refreshData();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmClick = async () => {
    const current = activePlanRef.current;
    if (!current || isBusy) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await api.confirmTurn({
        logId: current.logId,
        session: current.session,
        aiEngine: current.aiEngine,
        confidence: current.confidence,
        steps: current.steps,
        mode: modeRef.current,
        runtimeKeys: modeRef.current === 'online' ? runtimeKeysRef.current : undefined,
      });
      setActivePlan(res);
      speakPrompt(res.spokenPrompt, res.detectedLang, false);
      launchVerifiedAction(res);
      await refreshData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Confirmation failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCancelClick = async () => {
    const current = activePlanRef.current;
    if (!current || isBusy) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await api.cancelTurn(current.logId, current.session);
      setActivePlan({
        ...current,
        stage: 'CANCELLED',
        spokenPrompt: res.spokenPrompt,
        verificationNote: res.verificationNote,
        requiresConfirmation: false,
        displayCard: {
          kind: current.intent,
          title: 'Cancelled',
          subtitle: 'Nothing was sent or changed',
        },
      });
      speakPrompt(res.spokenPrompt, current.detectedLang, false);
      await refreshData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cancel failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleMicToggle = () => {
    if (isListening) {
      whisperCaptureRef.current?.stop();
      recRef.current?.stop();
      setIsListening(false);
      return;
    }
    lastInputWasVoiceRef.current = true;
    startListening();
  };

  const handleSubmitText = (text: string) => {
    lastInputWasVoiceRef.current = false;
    void processUserInput(text);
  };

  const pendingReminderCount = reminders.filter((r) => r.status === 'PENDING').length;

  return (
    <div
      className={`min-h-screen flex justify-center sm:py-5 sm:px-4 transition-colors ${
        highContrast
          ? 'bg-black text-white'
          : 'bg-gradient-to-br from-[#EDE8FF] via-[#F7F5FF] to-[#E6E0FF] text-slate-900'
      }`}
    >
      {/* Mobile AI OS Viewport on Desktop / Full-Screen on Mobile */}
      <div
        className={`relative w-full max-w-[430px] min-h-screen sm:min-h-[820px] sm:max-h-[900px] sm:rounded-[2.6rem] sm:border-[6px] flex flex-col overflow-hidden shadow-2xl ${
          highContrast
            ? 'bg-zinc-950 border-zinc-700'
            : 'bg-gradient-to-b from-[#F4F0FF] via-[#FAF8FF] to-[#ECE7FE] border-white/90'
        }`}
      >
        {/* Top Frosted Mobile OS Header (Settings | Brand Pill | Help & History) */}
        <header className="px-4 pt-4 pb-2 shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setShowStatusDrawer((v) => !v);
                setShowHelpSheet(false);
              }}
              aria-label="Open settings and API status"
              title="Settings & API Keys"
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition ${
                showStatusDrawer
                  ? 'bg-violet-600 text-white border-violet-600'
                  : highContrast
                    ? 'bg-zinc-900 border-zinc-700 text-zinc-200'
                    : 'bg-white/80 backdrop-blur border-white text-slate-700 shadow-sm'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('voice')}
              className={`px-4 py-1.5 rounded-full border flex items-center gap-2 transition ${
                highContrast
                  ? 'bg-zinc-900 border-zinc-700 text-white'
                  : 'bg-white/85 backdrop-blur border-white text-slate-900 shadow-sm'
              }`}
            >
              <span className="w-5 h-5 rounded-full glass-sphere-orb inline-block shadow-sm" />
              <span className="text-sm font-black tracking-wide">RASAGULLA</span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab((t) => (t === 'history' ? 'voice' : 'history'))}
                aria-label="Toggle audit history"
                title="Audit History"
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition ${
                  activeTab === 'history'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : highContrast
                      ? 'bg-zinc-900 border-zinc-700 text-zinc-200'
                      : 'bg-white/80 backdrop-blur border-white text-slate-700 shadow-sm'
                }`}
              >
                <History className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowHelpSheet((v) => !v);
                  setShowStatusDrawer(false);
                }}
                aria-label="Everyday Access Guide"
                title="Guide & Modes"
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition ${
                  showHelpSheet
                    ? 'bg-violet-600 text-white border-violet-600'
                    : highContrast
                      ? 'bg-zinc-900 border-zinc-700 text-zinc-200'
                      : 'bg-white/80 backdrop-blur border-white text-slate-700 shadow-sm'
                }`}
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Segmented Offline Mode vs Online Mode Pill Switcher */}
          <div
            className={`p-1 rounded-full border grid grid-cols-2 gap-1 ${
              highContrast
                ? 'bg-zinc-900 border-zinc-700'
                : 'bg-white/75 backdrop-blur border-white shadow-[0_8px_24px_rgba(124,58,237,0.08)]'
            }`}
          >
            <button
              type="button"
              onClick={() => handleSwitchMode('offline')}
              className={`rounded-full px-3 py-2 flex items-center justify-center gap-2 text-left transition ${
                mode === 'offline'
                  ? 'bg-gradient-to-r from-[#6D5DFB] via-[#7C5DFA] to-[#9B6BFA] text-white shadow-md shadow-violet-500/25'
                  : highContrast
                    ? 'text-zinc-300 hover:text-white'
                    : 'text-slate-700 hover:bg-white/60'
              }`}
            >
              <WifiOff className="w-4 h-4 shrink-0" />
              <div className="leading-tight">
                <p className="text-xs font-extrabold">Offline Mode</p>
                <p className={`text-[10px] ${mode === 'offline' ? 'text-white/85' : 'opacity-65'}`}>
                  Works without Internet
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchMode('online')}
              className={`rounded-full px-3 py-2 flex items-center justify-center gap-2 text-left transition ${
                mode === 'online' && onlineUnlocked
                  ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white shadow-md shadow-fuchsia-500/25'
                  : highContrast
                    ? 'text-zinc-300 hover:text-white'
                    : 'text-slate-700 hover:bg-white/60'
              }`}
            >
              <Wifi className="w-4 h-4 shrink-0" />
              <div className="leading-tight">
                <p className="text-xs font-extrabold flex items-center gap-1">
                  Online Mode
                  {onlineUnlocked ? (
                    <Unlock className="w-3 h-3" />
                  ) : (
                    <Lock className="w-3 h-3 opacity-75" />
                  )}
                </p>
                <p className={`text-[10px] ${mode === 'online' ? 'text-white/85' : 'opacity-65'}`}>
                  {onlineUnlocked ? 'Cloud Key Active' : 'Requires API Key'}
                </p>
              </div>
            </button>
          </div>

          {/* Expandable Settings, Accessibility, Languages & API Status Drawer */}
          {showStatusDrawer && (
            <div
              className={`p-3.5 rounded-3xl text-xs space-y-2.5 border ${
                highContrast
                  ? 'bg-zinc-900 border-zinc-700 text-white'
                  : 'bg-white/90 backdrop-blur-xl border-white shadow-lg'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLargeText((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-xl border font-bold flex items-center gap-1 ${
                      largeText
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-stone-100 border-stone-200 text-slate-700'
                    }`}
                  >
                    <Type className="w-3.5 h-3.5" />
                    Large Text
                  </button>
                  <button
                    type="button"
                    onClick={() => setHighContrast((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-xl border font-bold flex items-center gap-1 ${
                      highContrast
                        ? 'bg-amber-400 text-black border-amber-400'
                        : 'bg-stone-100 border-stone-200 text-slate-700'
                    }`}
                  >
                    <Contrast className="w-3.5 h-3.5" />
                    Contrast
                  </button>
                </div>

                <select
                  aria-label="Select Indian language"
                  value={onlineActive ? selectedLang : 'en-IN'}
                  onChange={(e) => {
                    const next = e.target.value as SupportedLang;
                    if (!onlineActive && next !== 'en-IN') {
                      setSelectedLang('en-IN');
                      setShowKeyModal(true);
                      return;
                    }
                    setErrorMsg(null);
                    setSelectedLang(next);
                  }}
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-bold border ${
                    highContrast
                      ? 'bg-zinc-800 border-zinc-700 text-white'
                      : 'bg-stone-100 border-stone-200 text-slate-900'
                  }`}
                >
                  {LANGUAGES.map((l) => {
                    const locked = !onlineActive && l.code !== 'en-IN';
                    return (
                      <option key={l.code} value={l.code} disabled={locked}>
                        {l.label} • {l.nativeName.split(' ')[0]}
                        {locked ? ' (Online Key Only)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200/70">
                <span className="font-bold">
                  {onlineUnlocked ? 'API Key Connected (10 Languages + Gmail + Chat + News)' : 'Offline Engine (English Only)'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowKeyModal(true)}
                  className="px-2.5 py-1 rounded-xl bg-violet-600 text-white font-bold flex items-center gap-1"
                >
                  <KeyRound className="w-3 h-3" />
                  {onlineUnlocked ? 'Manage Key' : 'Add Key'}
                </button>
              </div>

              {health && (
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] opacity-80">
                  <p><strong>DB:</strong> {health.database}</p>
                  <p><strong>ONNX:</strong> {health.onnx.ready ? 'Ready' : 'Fallback'}</p>
                  <p><strong>Whisper:</strong> {health.whisper?.ready ? 'Ready' : 'Loading'}</p>
                  <p><strong>Server Keys:</strong> {health.optionalKeys.cloudMultilingual ? 'Configured' : 'Key Not Set'}</p>
                </div>
              )}
            </div>
          )}

          {/* Everyday Access Help Guide */}
          {showHelpSheet && (
            <div
              className={`p-3.5 rounded-3xl text-xs space-y-1.5 border ${
                highContrast
                  ? 'bg-zinc-900 border-zinc-700 text-white'
                  : 'bg-white/90 backdrop-blur-xl border-white shadow-lg'
              }`}
            >
              <p className="font-extrabold text-sm">Everyday Access for All — Two Modes</p>
              <p><strong>Offline Mode (English Only, Zero Keys):</strong> Call contacts, quick WhatsApp, UPI pay & bank balance check, Reminders, and YouTube via pre-cached Whisper + ONNX.</p>
              <p><strong>Online Mode (Groq / OpenAI / Wispr Key):</strong> Draft full Gmail emails, write long AI WhatsApp messages, get Live News, ask AI Q&A, and speak across 10 Indian languages.</p>
            </div>
          )}
        </header>

        {/* Scrollable Main Screen */}
        <main className="flex-1 overflow-y-auto px-4 pb-4 pt-1 space-y-4">
          {errorMsg && (
            <div className="rounded-2xl p-3 bg-rose-100/95 border border-rose-300 text-rose-900 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {activeTab === 'voice' && (
            <>
              <VoiceOrb
                langPack={langPack}
                mode={mode}
                onlineUnlocked={onlineUnlocked}
                compact={Boolean(activePlan)}
                isListening={isListening}
                isBusy={isBusy}
                isSpeaking={isSpeaking}
                handsFree={handsFree}
                onToggleHandsFree={() => setHandsFree((v) => !v)}
                onMicToggle={handleMicToggle}
                onSubmitText={handleSubmitText}
                onOpenOnlineUnlock={() => {
                  setKeyStatusMsg(null);
                  setShowKeyModal(true);
                }}
                liveTranscript={liveTranscript}
                micSupported={micSupported}
                sttEngine={sttEngine}
                onToggleSttEngine={() =>
                  setSttEngine((prev) => (prev === 'whisper' ? 'browser' : 'whisper'))
                }
                largeText={largeText}
                highContrast={highContrast}
              />

              {activePlan && (
                <DynamicActionCard
                  plan={activePlan}
                  langPack={langPack}
                  contacts={contacts}
                  isBusy={isBusy}
                  onConfirm={handleConfirmClick}
                  onCancel={handleCancelClick}
                  onReplayVoice={(txt, lng) => speakPrompt(txt, lng, false)}
                  onQuickIntent={handleSubmitText}
                  largeText={largeText}
                  highContrast={highContrast}
                />
              )}
            </>
          )}

          {activeTab === 'call' && (
            <ContactsTab
              contacts={contacts}
              transactions={transactions}
              onAddContact={async (c) => {
                await api.saveContact(c);
                await refreshData();
              }}
              onUpdateContact={async (id, c) => {
                await api.updateContact(id, c);
                await refreshData();
              }}
              onDeleteContact={async (id) => {
                await api.deleteContact(id);
                await refreshData();
              }}
              highContrast={highContrast}
              largeText={largeText}
            />
          )}

          {activeTab === 'whatsapp' && (
            <WhatsAppTab
              contacts={contacts}
              transactions={transactions}
              mode={mode}
              onlineUnlocked={onlineUnlocked}
              onTriggerVoiceCommand={(cmd) => {
                setActiveTab('voice');
                handleSubmitText(cmd);
              }}
              onOpenOnlineUnlock={() => {
                setKeyStatusMsg(null);
                setShowKeyModal(true);
              }}
              highContrast={highContrast}
              largeText={largeText}
            />
          )}

          {activeTab === 'pay' && (
            <PayBillsTab
              contacts={contacts}
              transactions={transactions}
              onTriggerVoiceCommand={(cmd) => {
                setActiveTab('voice');
                handleSubmitText(cmd);
              }}
              highContrast={highContrast}
              largeText={largeText}
            />
          )}

          {activeTab === 'media' && (
            <RemindersYouTubeTab
              reminders={reminders}
              transactions={transactions}
              onToggleReminder={async (id, nextStatus) => {
                await api.toggleReminder(id, nextStatus);
                await refreshData();
              }}
              onTriggerVoiceCommand={(cmd) => {
                setActiveTab('voice');
                handleSubmitText(cmd);
              }}
              highContrast={highContrast}
              largeText={largeText}
            />
          )}

          {activeTab === 'history' && (
            <AuditTab logs={logs} highContrast={highContrast} largeText={largeText} />
          )}
        </main>

        {/* Bottom 5-Tab Frosted Mobile OS Dock (Voice / Mic Page in Exact Center) */}
        <nav
          className={`grid grid-cols-5 items-end border-t px-1.5 pt-1.5 pb-2 shrink-0 ${
            highContrast
              ? 'bg-zinc-900 border-zinc-800'
              : 'bg-white/85 backdrop-blur-xl border-white/80'
          }`}
        >
          {(
            [
              { key: 'call', label: 'Calls', icon: PhoneCall },
              { key: 'whatsapp', label: 'Msg & Mail', icon: MessageCircle },
              { key: 'voice', label: langPack.tabs.voice, icon: Mic, isCenter: true },
              { key: 'pay', label: 'Pay & Bills', icon: Wallet },
              { key: 'media', label: 'Tasks & YT', icon: Bell, badge: pendingReminderCount },
            ] as Array<{ key: TabKey; label: string; icon: typeof Mic; badge?: number; isCenter?: boolean }>
          ).map(({ key, label, icon: Icon, badge, isCenter }) => {
            const active = activeTab === key;
            if (isCenter) {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className="relative flex flex-col items-center justify-center -mt-4"
                >
                  <span
                    className={`w-12 h-12 rounded-full flex items-center justify-center text-white shadow-lg transition ${
                      active
                        ? 'glass-sphere-orb ring-4 ring-violet-200/80'
                        : 'bg-slate-800 hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-6 h-6" />
                  </span>
                  <span
                    className={`mt-1 text-[11px] font-extrabold ${
                      active ? 'text-violet-700' : highContrast ? 'text-zinc-300' : 'text-slate-600'
                    }`}
                  >
                    {label}
                  </span>
                </button>
              );
            }

            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded-2xl text-[11px] font-bold transition ${
                  active
                    ? 'text-violet-700 bg-violet-100/80'
                    : highContrast
                      ? 'text-zinc-400 hover:text-white'
                      : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-5 h-5 mb-0.5" />
                <span className="truncate max-w-full px-0.5">{label}</span>
                {badge !== undefined && badge > 0 && (
                  <span className="absolute top-0.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-violet-600 text-white text-[10px] flex items-center justify-center">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Online Mode API Key Modal (Optional — never mandatory) */}
        {showKeyModal && (
          <div className="absolute inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div
              className={`w-full rounded-3xl p-5 border space-y-3.5 shadow-2xl ${
                highContrast
                  ? 'bg-zinc-900 border-zinc-700 text-white'
                  : 'bg-white border-violet-100 text-slate-900'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-black flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-violet-600" />
                    Unlock Online Mode
                  </h3>
                  <p className="text-xs opacity-75 mt-0.5">
                    Unlocks Gmail email drafting, long WhatsApp messages, 10 Indian languages, AI Chat & Live News. Stored only in your browser.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowKeyModal(false)}
                  aria-label="Close API key modal"
                  className="p-1.5 rounded-full hover:bg-stone-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'sarvam', label: 'Sarvam AI (India)' },
                    { id: 'groq', label: 'Groq (Fast)' },
                    { id: 'openai', label: 'OpenAI' },
                    { id: 'wispr', label: 'Wispr Flow' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setKeyProvider(p.id)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                      keyProvider === p.id
                        ? 'bg-violet-600 text-white border-violet-600'
                        : highContrast
                          ? 'bg-zinc-800 border-zinc-700 text-zinc-200'
                          : 'bg-stone-50 border-stone-200 text-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSaveApiKey} className="space-y-2.5">
                <input
                  type="password"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder={
                    keyProvider === 'sarvam'
                      ? 'Paste Sarvam AI API Key (api-subscription-key)'
                      : keyProvider === 'groq'
                        ? 'Paste gsk_... Groq API Key'
                        : keyProvider === 'openai'
                          ? 'Paste sk-... OpenAI API Key'
                          : 'Paste Wispr Flow API Key'
                  }
                  className={`w-full rounded-xl px-3 py-2.5 text-sm border ${
                    highContrast
                      ? 'bg-zinc-800 border-zinc-700 text-white'
                      : 'bg-stone-50 border-stone-200 text-slate-900'
                  }`}
                />

                {keyProvider === 'wispr' && (
                  <input
                    type="url"
                    value={wisprUrlInput}
                    onChange={(e) => setWisprUrlInput(e.target.value)}
                    placeholder="Wispr Flow STT URL (https://...)"
                    className={`w-full rounded-xl px-3 py-2.5 text-sm border ${
                      highContrast
                        ? 'bg-zinc-800 border-zinc-700 text-white'
                        : 'bg-stone-50 border-stone-200 text-slate-900'
                    }`}
                  />
                )}

                {keyStatusMsg && (
                  <p className="text-xs font-semibold text-rose-600">{keyStatusMsg}</p>
                )}

                <button
                  type="submit"
                  disabled={verifyingKey}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-bold text-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {verifyingKey ? 'Verifying Key...' : 'Verify & Unlock Online Mode'}
                </button>
              </form>

              <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowKeyModal(false);
                    setMode('offline');
                  }}
                  className="font-semibold text-slate-500 hover:text-slate-800"
                >
                  Continue Offline (Free)
                </button>
                {runtimeKeys?.apiKey && (
                  <button
                    type="button"
                    onClick={handleClearRuntimeKey}
                    className="font-bold text-rose-600 hover:text-rose-700"
                  >
                    Remove Saved Key
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
