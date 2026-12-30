import { ShieldCheck, Trash2 } from 'lucide-react';
import type { SafeUser } from '../lib/api';
import type { LoanRecord, ToolListing } from '../lib/types';
import { LoanCard } from './LoanCard';

interface AdminPanelProps {
  users: SafeUser[];
  tools: ToolListing[];
  allLoans: LoanRecord[];
  busyUserId: string | null;
  busyToolId: string | null;
  busyLoanId: string | null;
  onToggleTrusted: (userId: string) => void;
  onDeleteTool: (tool: ToolListing) => void;
  onLoanAction: (loanId: string, action: 'approve' | 'decline' | 'return') => void;
}

export function AdminPanel({
  users,
  tools,
  allLoans,
  busyUserId,
  busyToolId,
  busyLoanId,
  onToggleTrusted,
  onDeleteTool,
  onLoanAction,
}: AdminPanelProps) {
  return (
    <div className="space-y-10">
      {/* Trusted Lender Directory */}
      <section aria-labelledby="admin-lenders-heading">
        <div>
          <h2 id="admin-lenders-heading" className="text-lg font-semibold text-slate-900">
            Neighborhood lenders
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Grant or revoke the Trusted Lender badge. Updates are enforced server-side and immediately visible across listings.
          </p>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th scope="col" className="px-5 py-3">Member</th>
                  <th scope="col" className="px-5 py-3">Neighborhood</th>
                  <th scope="col" className="px-5 py-3">Role</th>
                  <th scope="col" className="px-5 py-3">Status</th>
                  <th scope="col" className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {users.map((member) => (
                  <tr key={member.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 font-medium text-slate-900">{member.displayName}</td>
                    <td className="px-5 py-3.5 text-slate-600">{member.neighborhood}</td>
                    <td className="px-5 py-3.5 text-slate-600 capitalize">{member.role}</td>
                    <td className="px-5 py-3.5">
                      {member.isTrustedLender ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#14532D]">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Trusted Lender
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">Standard member</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={busyUserId === member.id}
                        aria-label={`Toggle Trusted Lender for ${member.displayName}`}
                        onClick={() => onToggleTrusted(member.id)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-[#14532D] hover:text-[#14532D] disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {member.isTrustedLender ? 'Revoke badge' : 'Mark Trusted Lender'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* All Loans Across Users */}
      <section aria-labelledby="admin-loans-heading">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 id="admin-loans-heading" className="text-lg font-semibold text-slate-900">
              All neighborhood loans
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Complete cross-user lending ledger including overdue reminders and workflow activity.
            </p>
          </div>
          <p className="font-mono text-xs text-slate-500 tabular-nums">
            {allLoans.length} total loans
          </p>
        </div>

        <div className="mt-4 space-y-3">
          {allLoans.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500">
              No loans recorded yet.
            </div>
          ) : (
            allLoans.map((loan) => (
              <LoanCard
                key={loan.id}
                loan={loan}
                perspective="admin"
                busyLoanId={busyLoanId}
                onAction={onLoanAction}
              />
            ))
          )}
        </div>
      </section>

      {/* Listing Moderation */}
      <section aria-labelledby="admin-listings-heading">
        <div>
          <h2 id="admin-listings-heading" className="text-lg font-semibold text-slate-900">
            Listing moderation
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Admins can remove any unsafe or inaccurate listing from the board.
          </p>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th scope="col" className="px-5 py-3">Tool</th>
                  <th scope="col" className="px-5 py-3">Category</th>
                  <th scope="col" className="px-5 py-3">Owner</th>
                  <th scope="col" className="px-5 py-3">Availability</th>
                  <th scope="col" className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {tools.map((tool) => (
                  <tr key={tool.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 font-medium text-slate-900">{tool.name}</td>
                    <td className="px-5 py-3.5 text-slate-600">{tool.category}</td>
                    <td className="px-5 py-3.5 text-slate-600">{tool.ownerDisplayName}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`text-xs font-medium ${
                          tool.availability === 'available' ? 'text-[#15803D]' : 'text-amber-700'
                        }`}
                      >
                        {tool.availability === 'available' ? 'Available' : 'Borrowed'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={busyToolId === tool.id}
                        aria-label={`Remove ${tool.name}`}
                        onClick={() => onDeleteTool(tool)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-red-300 hover:text-red-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
