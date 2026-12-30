import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Inbox,
  LogOut,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { SafeUser } from '../lib/api';
import {
  TOOL_CATEGORIES,
  type LoanRecord,
  type ToolListing,
} from '../lib/types';
import { LoanCard } from './LoanCard';
import { AdminPanel } from './AdminPanel';

export type WorkspaceTab =
  | 'all-tools'
  | 'my-listings'
  | 'my-requests'
  | 'incoming-requests'
  | 'admin';

interface WorkspaceProps {
  user: SafeUser;
  tools: ToolListing[];
  myRequests: LoanRecord[];
  incomingRequests: LoanRecord[];
  allLoans: LoanRecord[];
  adminUsers: SafeUser[];
  loading: boolean;
  banner: { kind: 'success' | 'error'; message: string } | null;
  busyToolId: string | null;
  busyLoanId: string | null;
  busyUserId: string | null;
  onDismissBanner: () => void;
  onOpenCreateTool: () => void;
  onOpenEditTool: (tool: ToolListing) => void;
  onDeleteTool: (tool: ToolListing) => void;
  onOpenBorrowTool: (tool: ToolListing) => void;
  onLoanAction: (loanId: string, action: 'approve' | 'decline' | 'return') => void;
  onToggleTrusted: (userId: string) => void;
  onSwitchAccount: () => void;
  onSignOut: () => void;
}

export function Workspace({
  user,
  tools,
  myRequests,
  incomingRequests,
  allLoans,
  adminUsers,
  loading,
  banner,
  busyToolId,
  busyLoanId,
  busyUserId,
  onDismissBanner,
  onOpenCreateTool,
  onOpenEditTool,
  onDeleteTool,
  onOpenBorrowTool,
  onLoanAction,
  onToggleTrusted,
  onSwitchAccount,
  onSignOut,
}: WorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('all-tools');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const myListings = useMemo(
    () => tools.filter((t) => t.ownerId === user.id),
    [tools, user.id],
  );

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tools.filter((tool) => {
      if (selectedCategory !== 'All' && tool.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.category.toLowerCase().includes(q)
      );
    });
  }, [tools, selectedCategory, searchQuery]);

  const pendingIncomingCount = incomingRequests.filter((r) => r.status === 'pending').length;

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    count?: number;
    icon: typeof Wrench;
  }> = [
    { id: 'all-tools', label: 'All Tools', count: tools.length, icon: Wrench },
    { id: 'my-listings', label: 'My listings', count: myListings.length, icon: Pencil },
    { id: 'my-requests', label: 'My requests', count: myRequests.length, icon: ArrowLeftRight },
    {
      id: 'incoming-requests',
      label: 'Incoming requests',
      count: pendingIncomingCount > 0 ? pendingIncomingCount : incomingRequests.length,
      icon: Inbox,
    },
    ...(user.role === 'admin'
      ? [{ id: 'admin' as WorkspaceTab, label: 'Admin moderation', count: allLoans.length, icon: Shield }]
      : []),
  ];

  const activeTitle =
    navItems.find((item) => item.id === activeTab)?.label ?? 'All Tools';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] lg:flex">
      {/* Desktop Sidebar (256px, sticky full viewport height so account card stays visible) */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white">
        <div className="flex h-16 shrink-0 items-center border-b border-slate-200 px-6">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            LendLoop
          </span>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 space-y-1 overflow-y-auto p-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-100 whitespace-nowrap ${
                  active
                    ? 'bg-[#F0FDF4] text-[#14532D]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-slate-200 p-4">
          <div className="space-y-1">
            <p className="truncate text-sm font-semibold text-slate-900">{user.displayName}</p>
            <p className="text-xs text-slate-500">
              {user.neighborhood} · {user.role === 'admin' ? 'Admin' : 'Member'}
            </p>
            {user.isTrustedLender && (
              <p className="inline-flex items-center gap-1 pt-0.5 text-xs font-medium text-[#14532D]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Trusted Lender
              </p>
            )}
          </div>
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={onSwitchAccount}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              Switch account
            </button>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 lg:hidden whitespace-nowrap">
                LendLoop
              </span>
              <h1 className="hidden truncate text-lg font-semibold text-slate-900 lg:block">
                {activeTitle}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onSwitchAccount}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 lg:hidden whitespace-nowrap shrink-0"
              >
                {user.displayName.split(' ')[0]}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out mobile"
                className="rounded-lg border border-slate-300 bg-white p-2 text-slate-600 lg:hidden"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onOpenCreateTool}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166534] whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add tool
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Horizontal Tab Strip (non-sticky so mobile sticky height stays <= 15%) */}
        <nav
          aria-label="Mobile workspace navigation"
          className="flex gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2.5 lg:hidden"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-100 whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#14532D] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <h1 className="mb-5 text-xl font-semibold tracking-tight text-slate-900 lg:hidden">
            {activeTitle}
          </h1>
          {banner && (
            <div
              role="status"
              className={`mb-6 flex items-center justify-between gap-4 rounded-lg border px-4 py-3 text-sm ${
                banner.kind === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-[#14532D]'
              }`}
            >
              <span>{banner.message}</span>
              <button
                type="button"
                onClick={onDismissBanner}
                className="text-xs font-medium underline underline-offset-2 whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* VIEW 1: ALL TOOLS */}
          {activeTab === 'all-tools' && (
            <section aria-label="All Tools">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:max-w-xs">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Search tools"
                    placeholder="Search tools..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  Showing {filteredTools.length} of {tools.length} tools
                </p>
              </div>

              {/* Category Filter Controls */}
              <div
                role="group"
                aria-label="Filter tools by category"
                className="mt-4 flex flex-wrap items-center gap-1.5"
              >
                {['All', ...TOOL_CATEGORIES].map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedCategory(cat)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {loading ? (
                <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2" aria-busy="true">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
                    />
                  ))}
                </div>
              ) : filteredTools.length === 0 ? (
                <div className="mt-8 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
                  <Wrench className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium text-slate-900">
                    No matching tools found
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Try another category filter or list a tool of your own.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setSearchQuery('');
                    }}
                    className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="all-tools-grid">
                  {filteredTools.map((tool) => {
                    const isOwner = tool.ownerId === user.id;
                    const canAdminRemove = user.role === 'admin' && !isOwner;
                    const isAvailable = tool.availability === 'available';

                    return (
                      <article
                        key={tool.id}
                        className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <h2 className="text-base font-semibold text-slate-900 leading-snug">
                              {tool.name}
                            </h2>
                            <span
                              className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                                isAvailable ? 'text-[#15803D]' : 'text-amber-700'
                              }`}
                            >
                              {isAvailable ? 'Available' : 'Borrowed'}
                            </span>
                          </div>

                          <p className="mt-1 text-xs text-slate-500">
                            {tool.category} · {tool.condition} condition
                          </p>

                          <p className="mt-3 text-sm leading-relaxed text-slate-600">
                            {tool.description}
                          </p>
                        </div>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                          <div className="text-xs text-slate-600 min-w-0">
                            <span className="font-medium text-slate-800">
                              {isOwner ? 'Listed by you' : tool.ownerDisplayName}
                            </span>
                            <span className="text-slate-400"> · {tool.ownerNeighborhood}</span>
                            {tool.ownerIsTrustedLender && (
                              <span className="mt-0.5 flex items-center gap-1 font-medium text-[#14532D]">
                                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                Trusted Lender
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isOwner ? (
                              <button
                                type="button"
                                aria-label={`Edit ${tool.name}`}
                                onClick={() => onOpenEditTool(tool)}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                              >
                                Edit listing
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={!isAvailable}
                                  aria-label={`Request to borrow ${tool.name}`}
                                  onClick={() => onOpenBorrowTool(tool)}
                                  className="rounded-lg bg-[#14532D] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#166534] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0"
                                >
                                  {isAvailable ? 'Request to borrow' : 'Currently borrowed'}
                                </button>
                                {canAdminRemove && (
                                  <button
                                    type="button"
                                    disabled={busyToolId === tool.id}
                                    aria-label={`Admin remove ${tool.name}`}
                                    onClick={() => onDeleteTool(tool)}
                                    className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 transition-colors hover:border-red-300 hover:text-red-700 disabled:opacity-60"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* VIEW 2: MY LISTINGS */}
          {activeTab === 'my-listings' && (
            <section aria-label="My listings">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Your listed tools</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Create, update, or remove tools you make available to neighbors.
                  </p>
                </div>
                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  {myListings.length} listings
                </p>
              </div>

              {myListings.length === 0 ? (
                <div className="mt-6 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
                  <Wrench className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium text-slate-900">
                    You have not listed any tools yet
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Add a drill, ladder, garden tool, or camp stove so neighbors can borrow it.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenCreateTool}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-medium text-white hover:bg-[#166534]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add your first tool
                  </button>
                </div>
              ) : (
                <div className="mt-6 space-y-3" data-testid="my-listings-list">
                  {myListings.map((tool) => (
                    <article
                      key={tool.id}
                      className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <h3 className="text-base font-semibold text-slate-900">{tool.name}</h3>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span
                            className={`text-xs font-medium ${
                              tool.availability === 'available' ? 'text-[#15803D]' : 'text-amber-700'
                            }`}
                          >
                            {tool.availability === 'available' ? 'Available' : 'Currently borrowed'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          {tool.category} · {tool.condition} condition
                        </p>
                        <p className="pt-1 text-sm text-slate-600">{tool.description}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          aria-label={`Edit ${tool.name}`}
                          onClick={() => onOpenEditTool(tool)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyToolId === tool.id}
                          aria-label={`Delete ${tool.name}`}
                          onClick={() => onDeleteTool(tool)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-red-300 hover:text-red-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* VIEW 3: MY REQUESTS */}
          {activeTab === 'my-requests' && (
            <section aria-label="My requests">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Your borrow requests</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Track approvals, return dates, and automated reminder notifications on tools you borrow.
                  </p>
                </div>
                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  {myRequests.length} requests
                </p>
              </div>

              {myRequests.length === 0 ? (
                <div className="mt-6 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
                  <p className="text-sm font-medium text-slate-900">No borrow requests yet</p>
                  <p className="mt-1 text-sm text-slate-500">
                    Browse available tools and propose dates to borrow from a neighbor.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('all-tools')}
                    className="mt-4 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-medium text-white hover:bg-[#166534]"
                  >
                    Browse All Tools
                  </button>
                </div>
              ) : (
                <div className="mt-6 space-y-3" data-testid="my-requests-list">
                  {myRequests.map((loan) => (
                    <LoanCard
                      key={loan.id}
                      loan={loan}
                      perspective="borrower"
                      busyLoanId={busyLoanId}
                      onAction={onLoanAction}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* VIEW 4: INCOMING REQUESTS */}
          {activeTab === 'incoming-requests' && (
            <section aria-label="Incoming requests">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Incoming requests</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Approve or decline requests for your tools and mark active loans as returned.
                  </p>
                </div>
                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  {incomingRequests.length} total · {pendingIncomingCount} pending
                </p>
              </div>

              {incomingRequests.length === 0 ? (
                <div className="mt-6 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
                  <p className="text-sm font-medium text-slate-900">No incoming requests yet</p>
                  <p className="mt-1 text-sm text-slate-500">
                    When neighbors request one of your listed tools, it will appear here.
                  </p>
                </div>
              ) : (
                <div className="mt-6 space-y-3" data-testid="incoming-requests-list">
                  {incomingRequests.map((loan) => (
                    <LoanCard
                      key={loan.id}
                      loan={loan}
                      perspective="owner"
                      busyLoanId={busyLoanId}
                      onAction={onLoanAction}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* VIEW 5: ADMIN MODERATION */}
          {activeTab === 'admin' && user.role === 'admin' && (
            <AdminPanel
              users={adminUsers}
              tools={tools}
              allLoans={allLoans}
              busyUserId={busyUserId}
              busyToolId={busyToolId}
              busyLoanId={busyLoanId}
              onToggleTrusted={onToggleTrusted}
              onDeleteTool={onDeleteTool}
              onLoanAction={onLoanAction}
            />
          )}
        </main>
      </div>
    </div>
  );
}
