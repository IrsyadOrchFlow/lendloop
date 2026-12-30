import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    displayName: v.string(),
    neighborhood: v.string(),
    role: v.union(v.literal("user"), v.literal("admin")),
    isTrustedLender: v.boolean(),
    createdAt: v.number(),
  }).index("by_clerk_id", ["clerkId"]),

  tools: defineTable({
    name: v.string(),
    category: v.union(
      v.literal("Power tools"),
      v.literal("Garden"),
      v.literal("Kitchen"),
      v.literal("Camping"),
      v.literal("Hand tools"),
      v.literal("Home repair"),
    ),
    condition: v.union(v.literal("Like new"), v.literal("Good"), v.literal("Fair")),
    description: v.string(),
    availability: v.union(v.literal("available"), v.literal("borrowed")),
    ownerId: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"])
    .index("by_availability", ["availability"]),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(), // YYYY-MM-DD
    endDate: v.string(),   // YYYY-MM-DD
    note: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("returned"),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
    returnedAt: v.optional(v.number()),
  })
    .index("by_owner", ["ownerId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_status", ["status"])
    .index("by_tool", ["toolId"]),

  automationLogs: defineTable({
    loanId: v.id("loans"),
    type: v.union(
      v.literal("request_notification"),
      v.literal("status_notification"),
      v.literal("overdue_reminder"),
    ),
    label: v.string(),
    status: v.union(v.literal("dispatched"), v.literal("sent"), v.literal("failed")),
    idempotencyKey: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_loan", ["loanId"])
    .index("by_idempotency_key", ["idempotencyKey"]),
});
