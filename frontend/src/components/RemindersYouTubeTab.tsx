import { Bell, Search, Youtube } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { ReminderRecord, TransactionRecord } from '../types/agent';
import { RemindersTab } from './RemindersTab';

interface RemindersYouTubeTabProps {
  reminders: ReminderRecord[];
  transactions: TransactionRecord[];
  onToggleReminder: (id: number, nextStatus: 'PENDING' | 'DONE') => Promise<void>;
  onTriggerVoiceCommand: (cmd: string) => void;
  highContrast: boolean;
  largeText: boolean;
}

export function RemindersYouTubeTab({
  reminders,
  transactions,
  onToggleReminder,
  onTriggerVoiceCommand,
  highContrast,
  largeText,
}: RemindersYouTubeTabProps) {
  const [subTab, setSubTab] = useState<'reminders' | 'youtube'>('reminders');
  const [ytQuery, setYtQuery] = useState('');

  const ytLogs = transactions.filter((t) => t.type === 'YOUTUBE');

  const handlePlay = (e: FormEvent) => {
    e.preventDefault();
    if (!ytQuery.trim()) return;
    onTriggerVoiceCommand(`Play ${ytQuery.trim()} on YouTube`);
    setYtQuery('');
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setSubTab('reminders')}
          className={`py-2.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5 border transition ${
            subTab === 'reminders'
              ? 'bg-violet-600 text-white border-violet-600'
              : highContrast
                ? 'bg-zinc-900 border-zinc-700 text-zinc-300'
                : 'bg-white/80 border-white text-slate-700'
          }`}
        >
          <Bell className="w-4 h-4" />
          Reminders ({reminders.filter((r) => r.status === 'PENDING').length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('youtube')}
          className={`py-2.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5 border transition ${
            subTab === 'youtube'
              ? 'bg-red-600 text-white border-red-600'
              : highContrast
                ? 'bg-zinc-900 border-zinc-700 text-zinc-300'
                : 'bg-white border-stone-200 text-stone-700'
          }`}
        >
          <Youtube className="w-4 h-4" />
          YouTube
        </button>
      </div>

      {subTab === 'reminders' ? (
        <RemindersTab
          reminders={reminders}
          onToggleReminder={onToggleReminder}
          highContrast={highContrast}
          largeText={largeText}
        />
      ) : (
        <div
          className={`rounded-3xl p-4 border space-y-3 ${
            highContrast ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-stone-200 text-stone-900 shadow-sm'
          }`}
        >
          <h2 className={`font-extrabold flex items-center gap-2 ${largeText ? 'text-xl' : 'text-lg'}`}>
            <Youtube className="w-5 h-5 text-red-600" />
            Play on YouTube
          </h2>
          <form onSubmit={handlePlay} className="flex gap-2">
            <input
              type="text"
              value={ytQuery}
              onChange={(e) => setYtQuery(e.target.value)}
              placeholder="Search bhajan, news, cooking..."
              className={`flex-1 rounded-xl px-3 py-2.5 text-sm border ${
                highContrast ? 'bg-zinc-800 border-zinc-600 text-white' : 'bg-stone-50 border-stone-200 text-stone-900'
              }`}
            />
            <button
              type="submit"
              disabled={!ytQuery.trim()}
              className="px-4 py-2.5 rounded-xl bg-red-600 text-white font-bold text-sm flex items-center gap-1 disabled:opacity-40"
            >
              <Search className="w-4 h-4" />
              Play
            </button>
          </form>

          {ytLogs.length > 0 && (
            <div className="space-y-2 pt-2">
              <p className="text-xs font-bold opacity-70">Recent YouTube Plays</p>
              {ytLogs.map((y) => (
                <a
                  key={y.id}
                  href={y.deepLink || 'https://www.youtube.com'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`block rounded-2xl p-3 border text-sm font-medium ${
                    highContrast ? 'bg-zinc-800 border-zinc-700' : 'bg-stone-50 border-stone-200 hover:bg-red-50'
                  }`}
                >
                  ▶ {y.summary}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
