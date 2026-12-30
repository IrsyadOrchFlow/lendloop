import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server";
import {
  assertCanApproveOrDeclineLoan,
  assertCanMarkLoanReturned,
  requireAdmin,
  requireUser,
} from "./lib/auth";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function hydrateLoan(ctx: QueryCtx, loan: Doc<"loans">) {
  const [tool, owner, borrower, logs] = await Promise.all([
    ctx.db.get(loan.toolId),
    ctx.db.get(loan.ownerId),
    ctx.db.get(loan.borrowerId),
    ctx.db
      .query("automationLogs")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .order("desc")
      .take(5),
  ]);

  return {
    ...loan,
    toolName: tool?.name ?? "Removed tool",
    toolCategory: tool?.category ?? "Home repair",
    ownerDisplayName: owner?.displayName ?? "Neighbor",
    ownerIsTrustedLender: owner?.isTrustedLender ?? false,
    borrowerDisplayName: borrower?.displayName ?? "Neighbor",
    automationEvents: logs,
  };
}

export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .collect();
    return await Promise.all(loans.map((l) => hydrateLoan(ctx, l)));
  },
});

export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();
    return await Promise.all(loans.map((l) => hydrateLoan(ctx, l)));
  },
});

export const listAllLoansAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").collect();
    return await Promise.all(loans.map((l) => hydrateLoan(ctx, l)));
  },
});

export const requestBorrow = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);

    if (!ISO_DATE_RE.test(args.startDate) || !ISO_DATE_RE.test(args.endDate)) {
      throw new ConvexError("Dates must follow YYYY-MM-DD format.");
    }
    if (args.endDate < args.startDate) {
      throw new ConvexError("Return date must be on or after the start date.");
    }

    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new ConvexError("Tool listing not found.");
    }
    if (tool.ownerId === borrower._id) {
      throw new ConvexError("You cannot borrow your own tool.");
    }
    if (tool.availability !== "available") {
      throw new ConvexError("This tool is currently out on an active loan.");
    }

    const now = Date.now();
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId: borrower._id,
      startDate: args.startDate,
      endDate: args.endDate,
      note: (args.note ?? "").trim().slice(0, 240),
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("automationLogs", {
      loanId,
      type: "request_notification",
      label: "Notification dispatched",
      status: "dispatched",
      createdAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.notifications.dispatchLoanWebhook, {
      loanId: String(loanId),
      toolName: tool.name,
      status: "pending",
      startDate: args.startDate,
      endDate: args.endDate,
    });

    return loanId;
  },
});

export const respondToRequest = mutation({
  args: {
    loanId: v.id("loans"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Loan request not found.");
    }
    assertCanApproveOrDeclineLoan(user, loan);

    const tool = await ctx.db.get(loan.toolId);
    const now = Date.now();

    if (args.decision === "approved") {
      if (tool && tool.availability === "borrowed") {
        throw new ConvexError("This tool is already lent out.");
      }
      if (tool) {
        await ctx.db.patch(tool._id, { availability: "borrowed", updatedAt: now });
      }
    }

    await ctx.db.patch(loan._id, {
      status: args.decision,
      updatedAt: now,
    });

    await ctx.db.insert("automationLogs", {
      loanId: loan._id,
      type: "status_notification",
      label:
        args.decision === "approved"
          ? "Approval notification dispatched"
          : "Decline notification dispatched",
      status: "dispatched",
      createdAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.notifications.dispatchLoanWebhook, {
      loanId: String(loan._id),
      toolName: tool?.name ?? "Neighborhood tool",
      status: args.decision,
      startDate: loan.startDate,
      endDate: loan.endDate,
    });
  },
});

export const markReturned = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Loan not found.");
    }
    assertCanMarkLoanReturned(user, loan);

    const tool = await ctx.db.get(loan.toolId);
    const now = Date.now();

    await ctx.db.patch(loan._id, {
      status: "returned",
      returnedAt: now,
      updatedAt: now,
    });

    if (tool) {
      await ctx.db.patch(tool._id, {
        availability: "available",
        updatedAt: now,
      });
    }

    await ctx.db.insert("automationLogs", {
      loanId: loan._id,
      type: "status_notification",
      label: "Return confirmation dispatched",
      status: "dispatched",
      createdAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.notifications.dispatchLoanWebhook, {
      loanId: String(loan._id),
      toolName: tool?.name ?? "Neighborhood tool",
      status: "returned",
      startDate: loan.startDate,
      endDate: loan.endDate,
    });
  },
});

/**
 * Internal query backing GET /api/overdue-loans.
 * Strictly returns minimal-data loan details (zero borrower/lender PII).
 */
export const getOverdueLoansInternal = internalQuery({
  args: {
    todayIsoDate: v.string(),
  },
  handler: async (ctx, args) => {
    const approvedLoans = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();

    const overdue = approvedLoans.filter((loan) => loan.endDate < args.todayIsoDate);
    return await Promise.all(
      overdue.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        const dueMs = Date.parse(`${loan.endDate}T00:00:00Z`);
        const todayMs = Date.parse(`${args.todayIsoDate}T00:00:00Z`);
        const daysOverdue = Math.max(1, Math.round((todayMs - dueMs) / 86_400_000));
        return {
          loanId: String(loan._id),
          toolName: tool?.name ?? "Neighborhood tool",
          status: loan.status,
          startDate: loan.startDate,
          endDate: loan.endDate,
          daysOverdue,
          suggestedIdempotencyKey: `${String(loan._id)}:${args.todayIsoDate}`,
        };
      }),
    );
  },
});

/**
 * Internal mutation backing POST /api/reminder-status.
 * Enforces idempotency via the `by_idempotency_key` index (`loanId:YYYY-MM-DD`).
 */
export const recordReminderStatusInternal = internalMutation({
  args: {
    loanId: v.id("loans"),
    idempotencyKey: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationLogs")
      .withIndex("by_idempotency_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
      .unique();

    if (existing) {
      return { deduplicated: true, logId: existing._id };
    }

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Loan not found.");
    }

    const logId = await ctx.db.insert("automationLogs", {
      loanId: args.loanId,
      type: "overdue_reminder",
      label: args.status === "sent" ? "Overdue reminder sent" : "Overdue reminder failed",
      status: args.status,
      idempotencyKey: args.idempotencyKey,
      createdAt: Date.now(),
    });

    return { deduplicated: false, logId };
  },
});
