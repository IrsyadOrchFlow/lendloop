import { ArrowRight, Lock, Wrench } from 'lucide-react';
import type { PublicTool } from '../lib/types';

interface PublicBoardProps {
  tools: PublicTool[];
  loading: boolean;
  error: string | null;
  onOpenSignIn: () => void;
}

const HERO_IMAGE_PATH = '/src/assets/images/lendloop_workshop_hero_1798593158146.jpg';

export function PublicBoard({ tools, loading, error, onOpenSignIn }: PublicBoardProps) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#F8FAFC]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            LendLoop
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#available-tools"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Available Tools
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              How it Works
            </a>
            <a
              href="#privacy"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Privacy
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenSignIn}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166534] whitespace-nowrap shrink-0"
            >
              Sign in to lend or borrow
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-6xl px-6 pb-24">
        {/* Hero Split */}
        <section className="grid grid-cols-1 gap-10 py-14 lg:grid-cols-12 lg:items-stretch lg:py-20">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-sm font-medium text-[#14532D]">
              Neighborhood tool-lending board
            </p>
            <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl leading-[1.1]">
              Borrow what you need. Lend what you don&apos;t.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
              Share power tools, garden gear, cookware, and camping equipment with verified neighbors.
              Browse what is currently on the shelf below, then sign in to request dates or list tools of your own.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onOpenSignIn}
                className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#166534] whitespace-nowrap shrink-0"
              >
                Sign in to lend or borrow
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <a
                href="#available-tools"
                className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                View available shelf
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-64 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 sm:h-80 lg:h-full">
              <img
                src={HERO_IMAGE_PATH}
                alt="Birch plywood neighborhood shelf holding a green cordless drill, forged pruning shears, cast-iron dutch oven, and brass camping lantern"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </section>

        {/* Read-only Public Tool Directory (strict data minimization: ONLY tool name & category) */}
        <section id="available-tools" className="border-t border-slate-200 pt-14">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                Available right now
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Read-only public inventory showing tool name and category only. Sign in to view condition notes, lender details, and request dates.
              </p>
            </div>
            <p className="font-mono text-xs text-slate-500 tabular-nums">
              {loading ? 'Loading inventory...' : `${tools.length} tools available`}
            </p>
          </div>

          <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {loading ? (
              <div className="divide-y divide-slate-100" aria-busy="true">
                {[0, 1, 2, 3, 4].map((row) => (
                  <div key={row} className="flex items-center justify-between px-6 py-4">
                    <div className="h-4 w-56 animate-pulse rounded bg-slate-100" />
                    <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm font-medium text-red-700">{error}</p>
              </div>
            ) : tools.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Wrench className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-slate-900">
                  No tools are currently available
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Sign in to list the first tool for your block.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse" data-testid="public-tools-table">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                      <th scope="col" className="px-6 py-3.5">Tool name</th>
                      <th scope="col" className="px-6 py-3.5 text-right">Category</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {tools.map((tool) => (
                      <tr
                        key={tool.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-6 py-4 font-medium text-slate-900">{tool.name}</td>
                        <td className="px-6 py-4 text-right text-slate-600">{tool.category}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* How it works + Privacy minimization */}
        <section
          id="how-it-works"
          className="mt-20 grid grid-cols-1 gap-10 border-t border-slate-200 pt-14 md:grid-cols-3"
        >
          <div>
            <p className="font-mono text-xs text-slate-500">01</p>
            <h3 className="mt-2 text-base font-semibold text-slate-900">
              List idle tools in seconds
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Add a tool with its category, condition, and short care note. Edit or remove your listings whenever your schedule changes.
            </p>
          </div>
          <div>
            <p className="font-mono text-xs text-slate-500">02</p>
            <h3 className="mt-2 text-base font-semibold text-slate-900">
              Request and approve date ranges
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Borrowers propose pickup and return dates. Owners approve or decline requests and mark loans returned when gear comes back.
            </p>
          </div>
          <div id="privacy">
            <p className="inline-flex items-center gap-1.5 font-mono text-xs text-[#14532D]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Privacy by default
            </p>
            <h3 className="mt-2 text-base font-semibold text-slate-900">
              Strict public data minimization
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Public visitors see only tool names and categories—never lender names, addresses, or contact details. Automated reminders run via signed n8n webhooks with zero personal data.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>LendLoop — Neighborhood Tool-Lending Board</p>
          <p>Borrow what you need. Lend what you don&apos;t.</p>
        </div>
      </footer>
    </div>
  );
}
