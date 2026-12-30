import { Check, Clock, RotateCcw, ShieldCheck, X } from 'lucide-react';
import type { LoanRecord } from '../lib/types';
import {
  formatRelativeActivityTime,
  getDaysOverdue,
} from '../lib/lendloop-rules';

interface LoanCardProps {
  loan: LoanRecord;
  perspective: 'borrower' | 'owner' | 'admin';
  busyLoanId: string | null;
  onAction: (loanId: string, action: 'approve' | 'decline' | 'return') => void;
}

export function LoanCard({ loan, perspective, busyLoanId, onAction }: LoanCardProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const daysOverdue = getDaysOverdue(loan, todayIso);
  const isOverdue = daysOverdue > 0;
  const isBusy = busyLoanId === loan.id;
  const latestActivity = loan.automationEvents[0] ?? null;

  const statusMeta = (() => {
    if (isOverdue) {
      return {
        label: `Overdue · ${daysOverdue}d`,
        className: 'text-red-700 font-semibold',
      };
    }
    switch (loan.status) {
      case 'pending':
        return { label: 'Pending review', className: 'text-amber-700 font-medium' };
      case 'approved':
        return { label: 'Active loan', className: 'text-[#15803D] font-medium' };
      case 'declined':
        return { label: 'Declined', className: 'text-red-700 font-medium' };
      case 'returned':
        return { label: 'Returned', className: 'text-slate-600 font-medium' };
    }
  })();

  const canApproveDecline = perspective === 'owner' && loan.status === 'pending';
  const canReturn = loan.status === 'approved';

  return (
    <article
      className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
      data-testid={`loan-card-${loan.id}`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 className="text-base font-semibold text-slate-900">{loan.toolName}</h3>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className={`text-xs ${statusMeta.className}`}>{statusMeta.label}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
            <span>{loan.toolCategory}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-mono tabular-nums text-slate-700">
              {loan.startDate} to {loan.endDate}
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            {perspective === 'borrower' && (
              <span className="inline-flex items-center gap-1">
                Lender: <strong className="font-medium text-slate-800">{loan.ownerDisplayName}</strong>
                {loan.ownerIsTrustedLender && (
                  <span className="inline-flex items-center gap-1 text-[#14532D] font-medium ml-1">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Trusted Lender
                  </span>
                )}
              </span>
            )}
            {perspective === 'owner' && (
              <span>
                Requested by <strong className="font-medium text-slate-800">{loan.borrowerDisplayName}</strong>
              </span>
            )}
            {perspective === 'admin' && (
              <span className="inline-flex flex-wrap items-center gap-1">
                <span>
                  Lender: <strong className="font-medium text-slate-800">{loan.ownerDisplayName}</strong>
                </span>
                {loan.ownerIsTrustedLender && (
                  <span className="inline-flex items-center gap-0.5 text-[#14532D] font-medium">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Trusted Lender
                  </span>
                )}
                <span aria-hidden="true" className="text-slate-300 mx-1">·</span>
                <span>
                  Borrower: <strong className="font-medium text-slate-800">{loan.borrowerDisplayName}</strong>
                </span>
              </span>
            )}
          </div>

          {loan.note && (
            <p className="pt-1 text-sm text-slate-600 leading-relaxed">{loan.note}</p>
          )}
        </div>

        {(canApproveDecline || canReturn) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canApproveDecline && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  aria-label={`Approve request for ${loan.toolName}`}
                  onClick={() => onAction(loan.id, 'approve')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#166534] disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Approve
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  aria-label={`Decline request for ${loan.toolName}`}
                  onClick={() => onAction(loan.id, 'decline')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-red-300 hover:text-red-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Decline
                </button>
              </>
            )}

            {canReturn && (
              <button
                type="button"
                disabled={isBusy}
                aria-label={`Mark ${loan.toolName} returned`}
                onClick={() => onAction(loan.id, 'return')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:border-[#14532D] hover:text-[#14532D] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Mark returned
              </button>
            )}
          </div>
        )}
      </div>

      {/* Automation Activity Footer (n8n workflow trail) */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          {latestActivity ? (
            <span className="truncate">
              {latestActivity.label} ·{' '}
              <span className="font-mono tabular-nums">
                {formatRelativeActivityTime(latestActivity.timestamp)}
              </span>
            </span>
          ) : (
            <span>No automation activity recorded yet</span>
          )}
        </div>
        {loan.automationEvents.length > 1 && (
          <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
            {loan.automationEvents.length} workflow events
          </span>
        )}
      </div>
    </article>
  );
}
