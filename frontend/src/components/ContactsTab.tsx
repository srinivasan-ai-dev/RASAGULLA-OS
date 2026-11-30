import { MessageCircle, Pencil, PhoneCall, Plus, Trash2, Wallet, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Contact, TransactionRecord } from '../types/agent';

interface ContactsTabProps {
  contacts: Contact[];
  transactions: TransactionRecord[];
  onAddContact: (c: { name: string; phone: string; upiId?: string; relation: string }) => Promise<void>;
  onUpdateContact: (id: number, c: { name: string; phone: string; upiId?: string; relation: string }) => Promise<void>;
  onDeleteContact: (id: number) => Promise<void>;
  highContrast: boolean;
  largeText: boolean;
}

const RELATIONS = ['Family', 'Son', 'Daughter', 'Spouse', 'Family Doctor', 'Utility'];

export function ContactsTab({
  contacts,
  transactions,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
  highContrast,
  largeText,
}: ContactsTabProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState('Family');
  const [upiId, setUpiId] = useState('');
  const [showUpi, setShowUpi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPhone('');
    setRelation('Family');
    setUpiId('');
    setShowUpi(false);
    setFormError(null);
    setShowForm(false);
  };

  const startEdit = (c: Contact) => {
    setEditingId(c.id);
    setName(c.name);
    setPhone(c.phone.replace(/^\+91/, ''));
    setRelation(c.relation);
    setUpiId(c.upiId);
    setShowUpi(false);
    setFormError(null);
    setShowForm(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        upiId: upiId.trim() || undefined,
        relation: relation.trim() || 'Family',
      };
      if (editingId !== null) {
        await onUpdateContact(editingId, payload);
      } else {
        await onAddContact(payload);
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save contact.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div
        className={`rounded-3xl p-4 border ${
          highContrast ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-stone-200 text-stone-900 shadow-sm'
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className={`font-extrabold ${largeText ? 'text-xl' : 'text-lg'}`}>Contacts</h2>
          <button
            type="button"
            onClick={() => (showForm ? resetForm() : setShowForm(true))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-orange-500 text-white text-xs font-bold hover:bg-orange-600"
          >
            {showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {showForm ? 'Cancel' : 'Add'}
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleSave}
            className="mb-4 p-3.5 rounded-2xl bg-stone-50 border border-stone-200 space-y-2.5 text-stone-900"
          >
            {formError && (
              <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                {formError}
              </p>
            )}

            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name"
              className="w-full rounded-xl px-3 py-2.5 text-sm border border-stone-200 bg-white"
            />

            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile number"
              className="w-full rounded-xl px-3 py-2.5 text-sm border border-stone-200 bg-white"
            />

            <select
              value={RELATIONS.includes(relation) ? relation : 'Family'}
              onChange={(e) => setRelation(e.target.value)}
              aria-label="Contact relation"
              className="w-full rounded-xl px-3 py-2.5 text-sm border border-stone-200 bg-white font-medium"
            >
              {RELATIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            {showUpi ? (
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="UPI ID (e.g. name@okaxis)"
                className="w-full rounded-xl px-3 py-2 text-sm border border-stone-200 bg-white"
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowUpi(true)}
                className="text-xs font-semibold text-stone-500 hover:text-stone-800 underline"
              >
                + Custom UPI ID (optional)
              </button>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-stone-900 text-white text-sm font-bold disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingId !== null ? 'Save Changes' : 'Save Contact'}
            </button>
          </form>
        )}

        <div className="space-y-2.5">
          {contacts.map((c) => (
            <div
              key={c.id}
              className={`rounded-2xl p-3.5 border flex items-center justify-between gap-2 ${
                highContrast ? 'bg-zinc-800 border-zinc-700' : 'bg-stone-50 border-stone-200'
              }`}
            >
              <div className="min-w-0">
                <p className={`font-bold truncate ${largeText ? 'text-base' : 'text-sm'}`}>
                  {c.name}{' '}
                  <span className="text-xs font-semibold text-orange-600">({c.relation})</span>
                </p>
                <p className="text-xs opacity-75 truncate">{c.phone}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <a
                  href={`tel:${c.phone}`}
                  aria-label={`Call ${c.name}`}
                  className="p-2 rounded-xl bg-blue-100 text-blue-700 hover:bg-blue-200"
                >
                  <PhoneCall className="w-4 h-4" />
                </a>
                <a
                  href={`https://wa.me/${c.phone.replace(/[^\d]/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`WhatsApp ${c.name}`}
                  className="p-2 rounded-xl bg-green-100 text-green-700 hover:bg-green-200"
                >
                  <MessageCircle className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => startEdit(c)}
                  aria-label={`Edit ${c.name}`}
                  className="p-2 rounded-xl bg-amber-100 text-amber-800 hover:bg-amber-200"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteContact(c.id)}
                  aria-label={`Delete ${c.name}`}
                  className="p-2 rounded-xl bg-rose-100 text-rose-700 hover:bg-rose-200"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Real Launched OS Actions */}
      <div
        className={`rounded-3xl p-4 border ${
          highContrast ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-stone-200 text-stone-900 shadow-sm'
        }`}
      >
        <h3 className={`font-extrabold mb-2.5 flex items-center gap-1.5 ${largeText ? 'text-lg' : 'text-base'}`}>
          <Wallet className="w-4 h-4 text-emerald-600" />
          Launched Actions ({transactions.length})
        </h3>
        {transactions.length === 0 ? (
          <p className="text-sm opacity-70">
            No actions launched yet. Speak a command on the Voice tab to pay via GPay, call, WhatsApp, or open YouTube.
          </p>
        ) : (
          <div className="space-y-2">
            {transactions.map((t) => (
              <div
                key={t.id}
                className={`rounded-2xl p-3 border text-sm ${
                  highContrast ? 'bg-zinc-800 border-zinc-700' : 'bg-stone-50 border-stone-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    {t.type}
                  </span>
                  <span className="text-[11px] opacity-60">
                    {new Date(t.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="mt-1 font-medium">{t.summary}</p>
                {t.deepLink && (
                  <a
                    href={t.deepLink}
                    target={t.deepLink.startsWith('http') ? '_blank' : undefined}
                    rel="noopener noreferrer"
                    className="inline-block mt-1 text-xs font-bold text-orange-600 underline"
                  >
                    Open Action Again →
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
