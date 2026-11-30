import { Landmark, Send, Wallet } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Contact, TransactionRecord } from '../types/agent';

interface PayBillsTabProps {
  contacts: Contact[];
  transactions: TransactionRecord[];
  onTriggerVoiceCommand: (cmd: string) => void;
  highContrast: boolean;
  largeText: boolean;
}

export function PayBillsTab({
  contacts,
  transactions,
  onTriggerVoiceCommand,
  highContrast,
  largeText,
}: PayBillsTabProps) {
  const [recipient, setRecipient] = useState(contacts[0]?.name || '');
  const [amount, setAmount] = useState('');

  const payments = transactions.filter((t) => t.type === 'UPI_PAYMENT' || t.type === 'UPI_BALANCE');

  const handlePay = (e: FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!recipient.trim() || !Number.isFinite(num) || num <= 0) return;
    onTriggerVoiceCommand(`Send ${num} to ${recipient.trim()}`);
    setAmount('');
  };

  return (
    <div className="space-y-4">
      <div
        className={`rounded-3xl p-4 border ${
          highContrast ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-stone-200 text-stone-900 shadow-sm'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className={`font-extrabold flex items-center gap-2 ${largeText ? 'text-xl' : 'text-lg'}`}>
            <Wallet className="w-5 h-5 text-emerald-600" />
            Pay, Bills & Balance
          </h2>
          <button
            type="button"
            onClick={() => onTriggerVoiceCommand('Check my bank balance')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
          >
            <Landmark className="w-3.5 h-3.5" />
            Check Balance
          </button>
        </div>

        <form onSubmit={handlePay} className="space-y-2.5">
          <input
            type="text"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="Contact name or 10-digit mobile"
            className={`w-full rounded-xl px-3 py-2.5 text-sm border ${
              highContrast ? 'bg-zinc-800 border-zinc-600 text-white' : 'bg-stone-50 border-stone-200 text-stone-900'
            }`}
          />

          <div className="flex flex-wrap gap-1.5">
            {contacts.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setRecipient(c.name)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                  recipient === c.name
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : highContrast
                      ? 'bg-zinc-800 border-zinc-600 text-zinc-200'
                      : 'bg-stone-50 border-stone-200 text-stone-700'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount ₹ (e.g., 500)"
              className={`flex-1 rounded-xl px-3 py-2.5 text-sm border ${
                highContrast ? 'bg-zinc-800 border-zinc-600 text-white' : 'bg-stone-50 border-stone-200 text-stone-900'
              }`}
            />
            <button
              type="submit"
              disabled={!amount || !recipient.trim()}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm flex items-center gap-1.5 disabled:opacity-40 hover:bg-emerald-700"
            >
              <Send className="w-4 h-4" />
              Pay
            </button>
          </div>
        </form>
      </div>

      <div
        className={`rounded-3xl p-4 border ${
          highContrast ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-stone-200 text-stone-900 shadow-sm'
        }`}
      >
        <h3 className="font-extrabold text-base mb-2.5">UPI & Bill History ({payments.length})</h3>
        {payments.length === 0 ? (
          <p className="text-sm opacity-70">No GPay actions yet. Say “Send 500 to Karthik” or “Check balance”.</p>
        ) : (
          <div className="space-y-2">
            {payments.map((p) => (
              <div
                key={p.id}
                className={`rounded-2xl p-3 border text-sm ${
                  highContrast ? 'bg-zinc-800 border-zinc-700' : 'bg-stone-50 border-stone-200'
                }`}
              >
                <p className="font-semibold">{p.summary}</p>
                {p.deepLink && (
                  <a
                    href={p.deepLink}
                    target={p.deepLink.startsWith('http') ? '_blank' : undefined}
                    rel="noopener noreferrer"
                    className="inline-block mt-1 text-xs font-bold text-emerald-600 underline"
                  >
                    Open Google Pay →
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
