import { Shield, User, X } from 'lucide-react';
import type { SafeUser } from '../lib/api';

interface AuthModalProps {
  open: boolean;
  personas: SafeUser[];
  submitting: boolean;
  error: string | null;
  onSelectPersona: (userId: string) => void;
  onClose: () => void;
}

export function AuthModal({
  open,
  personas,
  submitting,
  error,
  onSelectPersona,
  onClose,
}: AuthModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-dialog-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="signin-dialog-title" className="text-lg font-semibold text-slate-900">
              Sign in to LendLoop
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Choose a neighborhood account to explore member lending or admin moderation.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mt-5 space-y-2.5">
          {personas.map((persona) => {
            const isAdmin = persona.role === 'admin';
            return (
              <button
                key={persona.id}
                type="button"
                disabled={submitting}
                onClick={() => onSelectPersona(persona.id)}
                className="flex w-full items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-4 py-3.5 text-left transition-colors hover:border-[#14532D] hover:bg-slate-50 disabled:opacity-60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    {isAdmin ? (
                      <Shield className="h-4 w-4 text-[#14532D]" aria-hidden="true" />
                    ) : (
                      <User className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {persona.displayName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {persona.neighborhood} · {isAdmin ? 'Admin' : 'Member'}
                      {persona.isTrustedLender ? ' · Trusted Lender' : ''}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-[#14532D] whitespace-nowrap shrink-0">
                  Continue
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
          Sessions are authenticated with server-signed Bearer tokens and role checks run server-side on every mutation. Production deployment connects directly to Clerk + Convex.
        </p>
      </div>
    </div>
  );
}
