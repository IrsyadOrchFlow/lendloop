import { ConvexError } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type AuthCtx = QueryCtx | MutationCtx;

/**
 * Verifies the caller has a valid Clerk JWT and resolves their server-side user document.
 * Role ("user" | "admin") is ALWAYS sourced from the database — never trusted from client args.
 */
export async function requireUser(ctx: AuthCtx): Promise<Doc<"users">> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError("Unauthorized: authentication is required.");
  }

  const user = await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
    .unique();

  if (!user) {
    throw new ConvexError("Unauthorized: user profile has not been synced yet.");
  }

  return user;
}

export async function requireAdmin(ctx: AuthCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") {
    throw new ConvexError("Forbidden: admin role required.");
  }
  return user;
}

export function assertCanEditTool(user: Doc<"users">, tool: Doc<"tools">): void {
  if (tool.ownerId !== user._id) {
    throw new ConvexError("Forbidden: you can only edit your own tool listings.");
  }
}

export function assertCanDeleteTool(user: Doc<"users">, tool: Doc<"tools">): void {
  if (user.role !== "admin" && tool.ownerId !== user._id) {
    throw new ConvexError("Forbidden: only the tool owner or an admin can delete this listing.");
  }
}

export function assertCanApproveOrDeclineLoan(user: Doc<"users">, loan: Doc<"loans">): void {
  if (loan.ownerId !== user._id) {
    throw new ConvexError("Forbidden: only the tool owner can approve or decline this request.");
  }
  if (loan.status !== "pending") {
    throw new ConvexError("Conflict: only pending borrow requests can be approved or declined.");
  }
}

export function assertCanMarkLoanReturned(user: Doc<"users">, loan: Doc<"loans">): void {
  const isParticipant = loan.ownerId === user._id || loan.borrowerId === user._id;
  if (user.role !== "admin" && !isParticipant) {
    throw new ConvexError("Forbidden: only the lender, borrower, or an admin can mark a loan returned.");
  }
  if (loan.status !== "approved") {
    throw new ConvexError("Conflict: only active approved loans can be marked returned.");
  }
}
