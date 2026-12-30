"use client";

import Link from "next/link";
import { SignInButton, SignedIn, SignedOut } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

export default function PublicHomePage() {
  // Strict data minimization: Convex query returns ONLY { _id, name, category }
  const publicTools = useQuery(api.tools.listPublicAvailable);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-8 px-6 py-4">
          <Link href="/" className="font-display text-lg font-bold tracking-tight text-slate-900">
            LendLoop
          </Link>

          <SignedOut>
            <SignInButton mode="modal" forceRedirectUrl="/dashboard">
              <button
                type="button"
                className="rounded-lg bg-[#14532D] px-4 py-2 text-sm font-medium text-white hover:bg-[#166534]"
              >
                Sign in to lend or borrow
              </button>
            </SignInButton>
          </SignedOut>

          <SignedIn>
            <Link
              href="/dashboard"
              className="rounded-lg bg-[#14532D] px-4 py-2 text-sm font-medium text-white hover:bg-[#166534]"
            >
              Open LendLoop board
            </Link>
          </SignedIn>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-16">
        <h1 className="font-display text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          Borrow what you need. Lend what you don&apos;t.
        </h1>
        <p className="mt-4 max-w-2xl text-base text-slate-600">
          Available neighborhood tools are listed below by name and category only. Sign in with Clerk to view condition details, borrow dates, and list your own tools.
        </p>

        <div className="mt-10 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-6 py-3.5">Tool name</th>
                <th className="px-6 py-3.5 text-right">Category</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {publicTools === undefined ? (
                <tr>
                  <td colSpan={2} className="px-6 py-6 text-slate-500">
                    Loading available tools...
                  </td>
                </tr>
              ) : publicTools.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-6 py-6 text-slate-500">
                    No tools are currently available.
                  </td>
                </tr>
              ) : (
                publicTools.map((tool) => (
                  <tr key={tool._id}>
                    <td className="px-6 py-4 font-medium text-slate-900">{tool.name}</td>
                    <td className="px-6 py-4 text-right text-slate-600">{tool.category}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
