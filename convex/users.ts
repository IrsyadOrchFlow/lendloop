import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requireUser } from "./lib/auth";

/**
 * Syncs an authenticated Clerk identity into the Convex users table.
 * New accounts always default to role "user"; admin promotion happens server-side only.
 */
export const syncCurrentUser = mutation({
  args: {
    neighborhood: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError("Unauthorized: sign in with Clerk first.");
    }

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();

    const displayName =
      identity.name?.trim() ||
      identity.nickname?.trim() ||
      "Neighbor";

    if (existing) {
      if (existing.displayName !== displayName) {
        await ctx.db.patch(existing._id, { displayName });
      }
      return existing._id;
    }

    // Optional initial admin bootstrap via Convex server environment variable
    const adminClerkIds = (process.env.ADMIN_CLERK_IDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const initialRole = adminClerkIds.includes(identity.subject) ? "admin" : "user";

    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      displayName,
      neighborhood: args.neighborhood?.trim() || "Local Neighborhood",
      role: initialRole,
      isTrustedLender: false,
      createdAt: Date.now(),
    });
  },
});

export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();
    if (!user) return null;
    return {
      _id: user._id,
      displayName: user.displayName,
      neighborhood: user.neighborhood,
      role: user.role,
      isTrustedLender: user.isTrustedLender,
    };
  },
});

export const listAllUsersAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").collect();
    return users.map((u) => ({
      _id: u._id,
      displayName: u.displayName,
      neighborhood: u.neighborhood,
      role: u.role,
      isTrustedLender: u.isTrustedLender,
    }));
  },
});

export const setTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    isTrustedLender: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new ConvexError("User not found.");
    }
    await ctx.db.patch(args.userId, { isTrustedLender: args.isTrustedLender });
    return { _id: args.userId, isTrustedLender: args.isTrustedLender };
  },
});

export const getMyProfile = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return {
      _id: user._id,
      displayName: user.displayName,
      neighborhood: user.neighborhood,
      role: user.role,
      isTrustedLender: user.isTrustedLender,
    };
  },
});
