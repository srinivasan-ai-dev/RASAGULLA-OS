import { Bell, CalendarPlus, CheckCircle2, RotateCcw } from 'lucide-react';
import type { ReminderRecord } from '../types/agent';

interface RemindersTabProps {
  reminders: ReminderRecord[];
  onToggleReminder: (id: number, nextStatus: 'PENDING' | 'DONE') => Promise<void>;
  highContrast: boolean;
  largeText: boolean;
}

export function RemindersTab({
  reminders,
  onToggleReminder,
  highContrast,
  largeText,
}: RemindersTabProps) {
  return (
    <div
      className={`rounded-3xl p-4 border ${
        highContrast ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-stone-200 text-stone-900 shadow-sm'
      }`}
    >
      <h2 className={`font-extrabold mb-3 flex items-center gap-2 ${largeText ? 'text-xl' : 'text-lg'}`}>
        <Bell className="w-5 h-5 text-orange-500" />
        Medicine & Daily Reminders ({reminders.length})
      </h2>

      {reminders.length === 0 ? (
        <p className="text-sm opacity-70">
          No reminders yet. Say “Remind me BP medicine 8 PM” on the Voice tab to add one!
        </p>
      ) : (
        <div className="space-y-2.5">
          {reminders.map((r) => {
            const isDone = r.status === 'DONE';
            return (
              <div
                key={r.id}
                className={`rounded-2xl p-3.5 border ${
                  isDone
                    ? highContrast
                      ? 'bg-zinc-800/50 border-zinc-700 opacity-65'
                      : 'bg-stone-50 border-stone-200 opacity-70'
                    : highContrast
                      ? 'bg-zinc-800 border-amber-500/60'
                      : 'bg-amber-50/40 border-amber-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-orange-100 text-orange-800">
                      {r.category}
                    </span>
                    <p className={`mt-1 font-bold ${isDone ? 'line-through' : ''} ${largeText ? 'text-lg' : 'text-base'}`}>
                      {r.title}
                    </p>
                    <p className="text-xs opacity-75">{r.dueText}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleReminder(r.id, isDone ? 'PENDING' : 'DONE')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 ${
                      isDone
                        ? 'bg-stone-200 text-stone-700 hover:bg-stone-300'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {isDone ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" /> Reopen
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Done
                      </>
                    )}
                  </button>
                </div>

                <a
                  href={`/api/reminders/${r.id}/ics`}
                  className="inline-flex items-center gap-1 mt-2 text-xs font-bold text-indigo-600 hover:underline"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  Download Calendar Event (.ics)
                </a>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
