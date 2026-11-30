import { ShieldCheck } from 'lucide-react';
import type { ExecutionLogRecord } from '../types/agent';

interface AuditTabProps {
  logs: ExecutionLogRecord[];
  highContrast: boolean;
  largeText: boolean;
}

export function AuditTab({ logs, highContrast, largeText }: AuditTabProps) {
  return (
    <div
      className={`rounded-3xl p-4 border ${
        highContrast ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-stone-200 text-stone-900 shadow-sm'
      }`}
    >
      <h2 className={`font-extrabold mb-3 flex items-center gap-2 ${largeText ? 'text-xl' : 'text-lg'}`}>
        <ShieldCheck className="w-5 h-5 text-emerald-600" />
        Verified Execution Audit ({logs.length})
      </h2>

      {logs.length === 0 ? (
        <p className="text-sm opacity-70">
          No audit entries yet. Every voice command and confirmation result is logged here automatically.
        </p>
      ) : (
        <div className="space-y-2.5">
          {logs.map((log) => {
            const badgeColor =
              log.status === 'VERIFIED'
                ? 'bg-emerald-100 text-emerald-800'
                : log.status === 'CANCELLED'
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-amber-100 text-amber-800';
            return (
              <div
                key={log.id}
                className={`rounded-2xl p-3.5 border text-sm ${
                  highContrast ? 'bg-zinc-800 border-zinc-700' : 'bg-stone-50 border-stone-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badgeColor}`}>
                    {log.status}
                  </span>
                  <span className="text-[11px] opacity-65">
                    {log.intent} • {log.detectedLang}
                  </span>
                </div>
                <p className="font-semibold">“{log.rawTranscript}”</p>
                {log.verificationNote && (
                  <p className="mt-1 text-xs opacity-80">{log.verificationNote}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
