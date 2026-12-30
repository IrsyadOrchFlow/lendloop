import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { ToolListing } from '../lib/types';

interface BorrowRequestModalProps {
  tool: ToolListing | null;
  submitting: boolean;
  onSubmit: (values: {
    toolId: string;
    startDate: string;
    endDate: string;
    note: string;
  }) => Promise<void>;
  onClose: () => void;
}

function isoDateFromToday(daysOffset: number): string {
  const date = new Date(Date.now() + daysOffset * 86_400_000);
  return date.toISOString().slice(0, 10);
}

export function BorrowRequestModal({
  tool,
  submitting,
  onSubmit,
  onClose,
}: BorrowRequestModalProps) {
  const [startDate, setStartDate] = useState(isoDateFromToday(1));
  const [endDate, setEndDate] = useState(isoDateFromToday(3));
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!tool) return;
    setStartDate(isoDateFromToday(1));
    setEndDate(isoDateFromToday(3));
    setNote('');
    setFormError(null);
  }, [tool]);

  if (!tool) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!startDate || !endDate) {
      setFormError('Please select both a start date and return date.');
      return;
    }
    if (endDate < startDate) {
      setFormError('Return date must be on or after the start date.');
      return;
    }

    try {
      await onSubmit({
        toolId: tool!.id,
        startDate,
        endDate,
        note: note.trim(),
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit request.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="borrow-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="borrow-modal-title" className="text-lg font-semibold text-slate-900">
              Request to borrow
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {tool.name} · Owned by {tool.ownerDisplayName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close borrow request form"
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="borrow-start-date" className="block text-sm font-medium text-slate-800">
                Pickup date
              </label>
              <input
                id="borrow-start-date"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="borrow-end-date" className="block text-sm font-medium text-slate-800">
                Return date
              </label>
              <input
                id="borrow-end-date"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="borrow-note-input" className="block text-sm font-medium text-slate-800">
              Note for lender (optional)
            </label>
            <textarea
              id="borrow-note-input"
              rows={3}
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What project are you working on, and what time works for pickup?"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#14532D] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#14532D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166534] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting ? 'Sending request...' : 'Send request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
