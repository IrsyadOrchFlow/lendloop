"use client";

import { useEffect, useState } from "react";
import { UserButton } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { ShieldCheck } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

const CATEGORIES = [
  "All",
  "Power tools",
  "Garden",
  "Kitchen",
  "Camping",
  "Hand tools",
  "Home repair",
] as const;

type Tab = "all-tools" | "my-listings" | "my-requests" | "incoming-requests" | "admin";

export default function DashboardPage() {
  const [tab, setTab] = useState<Tab>("all-tools");
  const [category, setCategory] = useState<string>("All");
  const [toolName, setToolName] = useState("");
  const [toolCategory, setToolCategory] = useState<(typeof CATEGORIES)[number]>("Power tools");
  const [toolCondition, setToolCondition] = useState<"Like new" | "Good" | "Fair">("Like new");
  const [toolDescription, setToolDescription] = useState("");

  const syncCurrentUser = useMutation(api.users.syncCurrentUser);
  const currentUser = useQuery(api.users.getCurrentUser);
  const tools = useQuery(api.tools.listAuthenticated, currentUser ? { category } : "skip");
  const myListings = useQuery(api.tools.listMyListings, currentUser ? {} : "skip");
  const myRequests = useQuery(api.loans.listMyRequests, currentUser ? {} : "skip");
  const incomingRequests = useQuery(api.loans.listIncomingRequests, currentUser ? {} : "skip");
  const isAdmin = currentUser?.role === "admin";
  const allLoansAdmin = useQuery(api.loans.listAllLoansAdmin, isAdmin ? {} : "skip");
  const allUsersAdmin = useQuery(api.users.listAllUsersAdmin, isAdmin ? {} : "skip");

  const createTool = useMutation(api.tools.createTool);
  const deleteTool = useMutation(api.tools.deleteTool);
  const requestBorrow = useMutation(api.loans.requestBorrow);
  const respondToRequest = useMutation(api.loans.respondToRequest);
  const markReturned = useMutation(api.loans.markReturned);
  const setTrustedLender = useMutation(api.users.setTrustedLender);

  useEffect(() => {
    void syncCurrentUser({});
  }, [syncCurrentUser]);

  async function handleCreateTool(e: React.FormEvent) {
    e.preventDefault();
    if (toolCategory === "All") return;
    await createTool({
      name: toolName,
      category: toolCategory,
      condition: toolCondition,
      description: toolDescription,
    });
    setToolName("");
    setToolDescription("");
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-4">
          <span className="font-display text-lg font-bold tracking-tight">LendLoop</span>
          <nav className="flex flex-wrap items-center gap-2 text-sm">
            {(
              [
                ["all-tools", "All Tools"],
                ["my-listings", "My listings"],
                ["my-requests", "My requests"],
                ["incoming-requests", "Incoming requests"],
                ...(isAdmin ? [["admin", "Admin moderation"] as const] : []),
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-lg px-3 py-1.5 font-medium ${
                  tab === id ? "bg-[#F0FDF4] text-[#14532D]" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
          <UserButton />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {tab === "all-tools" && (
          <section className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    category === cat ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {(tools ?? []).map((tool) => (
                <article key={tool._id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-slate-900">{tool.name}</h2>
                    <span className="text-xs font-medium text-[#15803D]">{tool.availability}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {tool.category} · {tool.condition} · {tool.ownerDisplayName}
                    {tool.ownerIsTrustedLender && (
                      <span className="ml-1.5 inline-flex items-center gap-0.5 text-[#14532D]">
                        <ShieldCheck className="h-3.5 w-3.5" /> Trusted Lender
                      </span>
                    )}
                  </p>
                  <p className="mt-3 text-sm text-slate-600">{tool.description}</p>
                  <div className="mt-4 flex items-center gap-2">
                    {currentUser && tool.ownerId !== currentUser._id && tool.availability === "available" && (
                      <button
                        type="button"
                        onClick={() => {
                          const startDate = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
                          const endDate = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
                          void requestBorrow({ toolId: tool._id, startDate, endDate });
                        }}
                        className="rounded-lg bg-[#14532D] px-3.5 py-1.5 text-xs font-medium text-white"
                      >
                        Request to borrow
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void deleteTool({ toolId: tool._id })}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700"
                      >
                        Remove (Admin)
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === "my-listings" && (
          <section className="space-y-6">
            <form onSubmit={handleCreateTool} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="font-semibold text-slate-900">Add a tool</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  value={toolName}
                  onChange={(e) => setToolName(e.target.value)}
                  placeholder="Tool name"
                  required
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={toolCategory}
                  onChange={(e) => setToolCategory(e.target.value as (typeof CATEGORIES)[number])}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {CATEGORIES.filter((c) => c !== "All").map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={toolCondition}
                  onChange={(e) => setToolCondition(e.target.value as "Like new" | "Good" | "Fair")}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="Like new">Like new</option>
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                </select>
              </div>
              <textarea
                value={toolDescription}
                onChange={(e) => setToolDescription(e.target.value)}
                placeholder="Short description and care notes"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-medium text-white"
              >
                Create listing
              </button>
            </form>

            <div className="space-y-3">
              {(myListings ?? []).map((tool) => (
                <div key={tool._id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
                  <div>
                    <p className="font-semibold text-slate-900">{tool.name}</p>
                    <p className="text-xs text-slate-500">{tool.category} · {tool.condition} · {tool.availability}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteTool({ toolId: tool._id })}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-red-700"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "my-requests" && (
          <section className="space-y-3">
            {(myRequests ?? []).map((loan) => (
              <article key={loan._id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-slate-900">{loan.toolName}</h3>
                    <p className="text-xs text-slate-500">
                      {loan.startDate} to {loan.endDate} · Status: {loan.status}
                    </p>
                  </div>
                  {loan.status === "approved" && (
                    <button
                      type="button"
                      onClick={() => void markReturned({ loanId: loan._id })}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
                    >
                      Mark returned
                    </button>
                  )}
                </div>
                {loan.automationEvents[0] && (
                  <p className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-500">
                    Automation: {loan.automationEvents[0].label}
                  </p>
                )}
              </article>
            ))}
          </section>
        )}

        {tab === "incoming-requests" && (
          <section className="space-y-3">
            {(incomingRequests ?? []).map((loan) => (
              <article key={loan._id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900">{loan.toolName}</h3>
                    <p className="text-xs text-slate-500">
                      Borrower: {loan.borrowerDisplayName} · {loan.startDate} to {loan.endDate} · {loan.status}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {loan.status === "pending" && (
                      <>
                        <button
                          type="button"
                          onClick={() => void respondToRequest({ loanId: loan._id, decision: "approved" })}
                          className="rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-medium text-white"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void respondToRequest({ loanId: loan._id, decision: "declined" })}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-red-700"
                        >
                          Decline
                        </button>
                      </>
                    )}
                    {loan.status === "approved" && (
                      <button
                        type="button"
                        onClick={() => void markReturned({ loanId: loan._id })}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
                      >
                        Mark returned
                      </button>
                    )}
                  </div>
                </div>
                {loan.automationEvents[0] && (
                  <p className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-500">
                    Automation: {loan.automationEvents[0].label}
                  </p>
                )}
              </article>
            ))}
          </section>
        )}

        {tab === "admin" && isAdmin && (
          <section className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-slate-900">Trusted Lender Badges</h2>
              <div className="mt-3 space-y-2">
                {(allUsersAdmin ?? []).map((member) => (
                  <div key={member._id} className="flex items-center justify-between border-t border-slate-100 pt-2 text-sm">
                    <span>
                      {member.displayName} ({member.role})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void setTrustedLender({
                          userId: member._id as Id<"users">,
                          isTrustedLender: !member.isTrustedLender,
                        })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium"
                    >
                      {member.isTrustedLender ? "Revoke Trusted Lender" : "Mark Trusted Lender"}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="font-semibold text-slate-900">All Loans Across Neighborhood</h2>
              {(allLoansAdmin ?? []).map((loan) => (
                <div key={loan._id} className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
                  <p className="font-medium text-slate-900">{loan.toolName}</p>
                  <p className="text-xs text-slate-500">
                    Lender: {loan.ownerDisplayName} · Borrower: {loan.borrowerDisplayName} · {loan.startDate} to {loan.endDate} · {loan.status}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
