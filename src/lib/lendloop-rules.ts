import {
  TOOL_CATEGORIES,
  TOOL_CONDITIONS,
  type LoanRecord,
  type PublicTool,
  type ToolCategory,
  type ToolCondition,
  type ToolListing,
  type UserProfile,
} from './types';

export interface RbacActor {
  id: string;
  role: 'user' | 'admin';
}

export function isValidCategory(value: unknown): value is ToolCategory {
  return typeof value === 'string' && (TOOL_CATEGORIES as readonly string[]).includes(value);
}

export function isValidCondition(value: unknown): value is ToolCondition {
  return typeof value === 'string' && (TOOL_CONDITIONS as readonly string[]).includes(value);
}

/**
 * Strict data minimization projection for the unauthenticated public board.
 * Exposes ONLY tool id, name, and category for available tools.
 */
export function toPublicAvailableTools(tools: readonly ToolListing[]): PublicTool[] {
  return tools
    .filter((tool) => tool.availability === 'available')
    .map((tool) => ({
      id: tool.id,
      name: tool.name,
      category: tool.category,
    }));
}

/**
 * RBAC: Owners can edit/delete their own listings; admins can delete any listing.
 */
export function canEditTool(actor: RbacActor | null, tool: Pick<ToolListing, 'ownerId'>): boolean {
  if (!actor) return false;
  return tool.ownerId === actor.id;
}

export function canDeleteTool(actor: RbacActor | null, tool: Pick<ToolListing, 'ownerId'>): boolean {
  if (!actor) return false;
  return actor.role === 'admin' || tool.ownerId === actor.id;
}

/**
 * RBAC: Only the tool owner can approve or decline an incoming borrow request.
 */
export function canApproveOrDeclineLoan(
  actor: RbacActor | null,
  loan: Pick<LoanRecord, 'ownerId' | 'status'>,
): boolean {
  if (!actor) return false;
  if (loan.status !== 'pending') return false;
  return loan.ownerId === actor.id;
}

/**
 * RBAC: Tool owner, borrower, or admin can mark an approved active loan as returned.
 */
export function canMarkLoanReturned(
  actor: RbacActor | null,
  loan: Pick<LoanRecord, 'ownerId' | 'borrowerId' | 'status'>,
): boolean {
  if (!actor) return false;
  if (loan.status !== 'approved') return false;
  return actor.role === 'admin' || loan.ownerId === actor.id || loan.borrowerId === actor.id;
}

export function canViewAllLoans(actor: RbacActor | null): boolean {
  return actor?.role === 'admin';
}

export function canToggleTrustedLender(actor: RbacActor | null): boolean {
  return actor?.role === 'admin';
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateToolInput(input: {
  name?: unknown;
  category?: unknown;
  condition?: unknown;
  description?: unknown;
}): { ok: true; data: { name: string; category: ToolCategory; condition: ToolCondition; description: string } } | { ok: false; error: string } {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';

  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: 'Tool name must be between 2 and 80 characters.' };
  }
  if (!isValidCategory(input.category)) {
    return { ok: false, error: 'Please choose a valid tool category.' };
  }
  if (!isValidCondition(input.condition)) {
    return { ok: false, error: 'Please choose a valid condition.' };
  }
  if (description.length < 6 || description.length > 280) {
    return { ok: false, error: 'Short description must be between 6 and 280 characters.' };
  }

  return {
    ok: true,
    data: {
      name,
      category: input.category,
      condition: input.condition,
      description,
    },
  };
}

export function validateBorrowDateRange(
  startDate: unknown,
  endDate: unknown,
): { ok: true; startDate: string; endDate: string } | { ok: false; error: string } {
  if (typeof startDate !== 'string' || !ISO_DATE_RE.test(startDate)) {
    return { ok: false, error: 'Start date must be a valid YYYY-MM-DD date.' };
  }
  if (typeof endDate !== 'string' || !ISO_DATE_RE.test(endDate)) {
    return { ok: false, error: 'Return date must be a valid YYYY-MM-DD date.' };
  }
  if (endDate < startDate) {
    return { ok: false, error: 'Return date must be on or after the start date.' };
  }
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return { ok: false, error: 'Dates could not be parsed.' };
  }
  const diffDays = Math.round((endMs - startMs) / 86_400_000);
  if (diffDays > 30) {
    return { ok: false, error: 'Borrow requests are limited to 30 days at a time.' };
  }
  return { ok: true, startDate, endDate };
}

/**
 * Overdue check using ISO YYYY-MM-DD comparison against reference date.
 */
export function getDaysOverdue(loan: Pick<LoanRecord, 'status' | 'endDate'>, todayIsoDate: string): number {
  if (loan.status !== 'approved') return 0;
  if (!ISO_DATE_RE.test(loan.endDate) || !ISO_DATE_RE.test(todayIsoDate)) return 0;
  if (todayIsoDate <= loan.endDate) return 0;
  const dueMs = Date.parse(`${loan.endDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIsoDate}T00:00:00Z`);
  return Math.max(0, Math.round((todayMs - dueMs) / 86_400_000));
}

export function isLoanOverdue(loan: Pick<LoanRecord, 'status' | 'endDate'>, todayIsoDate: string): boolean {
  return getDaysOverdue(loan, todayIsoDate) > 0;
}

/**
 * Deterministic idempotency key (`loanId + YYYY-MM-DD`) so n8n retries
 * never create duplicate reminder logs or alerts on the same calendar day.
 */
export function buildReminderIdempotencyKey(loanId: string, isoDate: string): string {
  const datePart = isoDate.slice(0, 10);
  return `${loanId}:${datePart}`;
}

export function formatRelativeActivityTime(isoTimestamp: string, nowMs: number = Date.now()): string {
  const targetMs = Date.parse(isoTimestamp);
  if (Number.isNaN(targetMs)) return 'recently';
  const diffSec = Math.max(0, Math.floor((nowMs - targetMs) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return '1 day ago';
  return `${diffDays} days ago`;
}

export function sanitizeUserForDirectory(user: UserProfile) {
  return {
    id: user.id,
    displayName: user.displayName,
    neighborhood: user.neighborhood,
    role: user.role,
    isTrustedLender: user.isTrustedLender,
  };
}
