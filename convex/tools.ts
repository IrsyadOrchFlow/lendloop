import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  assertCanDeleteTool,
  assertCanEditTool,
  requireUser,
} from "./lib/auth";

const categoryValidator = v.union(
  v.literal("Power tools"),
  v.literal("Garden"),
  v.literal("Kitchen"),
  v.literal("Camping"),
  v.literal("Hand tools"),
  v.literal("Home repair"),
);

const conditionValidator = v.union(
  v.literal("Like new"),
  v.literal("Good"),
  v.literal("Fair"),
);

/**
 * PUBLIC READ-ONLY QUERY — Strict data minimization.
 * Returns ONLY `_id`, `name`, and `category` for available tools.
 * Zero owner PII, zero owner IDs, zero contact details.
 */
export const listPublicAvailable = query({
  args: {},
  handler: async (ctx) => {
    const availableTools = await ctx.db
      .query("tools")
      .withIndex("by_availability", (q) => q.eq("availability", "available"))
      .order("desc")
      .collect();

    return availableTools.map((tool) => ({
      _id: tool._id,
      name: tool.name,
      category: tool.category,
    }));
  },
});

export const listAuthenticated = query({
  args: {
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx);

    const tools = await ctx.db.query("tools").order("desc").collect();
    const filtered =
      args.category && args.category !== "All"
        ? tools.filter((t) => t.category === args.category)
        : tools;

    return await Promise.all(
      filtered.map(async (tool) => {
        const owner = await ctx.db.get(tool.ownerId);
        return {
          ...tool,
          ownerDisplayName: owner?.displayName ?? "Neighbor",
          ownerNeighborhood: owner?.neighborhood ?? "Neighborhood",
          ownerIsTrustedLender: owner?.isTrustedLender ?? false,
        };
      }),
    );
  },
});

export const listMyListings = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();
  },
});

export const createTool = mutation({
  args: {
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const name = args.name.trim();
    const description = args.description.trim();

    if (name.length < 2 || name.length > 80) {
      throw new ConvexError("Tool name must be between 2 and 80 characters.");
    }
    if (description.length < 6 || description.length > 280) {
      throw new ConvexError("Description must be between 6 and 280 characters.");
    }

    const now = Date.now();
    return await ctx.db.insert("tools", {
      name,
      category: args.category,
      condition: args.condition,
      description,
      availability: "available",
      ownerId: user._id,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateTool = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new ConvexError("Tool listing not found.");
    }
    assertCanEditTool(user, tool);

    const name = args.name.trim();
    const description = args.description.trim();
    if (name.length < 2 || name.length > 80) {
      throw new ConvexError("Tool name must be between 2 and 80 characters.");
    }
    if (description.length < 6 || description.length > 280) {
      throw new ConvexError("Description must be between 6 and 280 characters.");
    }

    await ctx.db.patch(args.toolId, {
      name,
      category: args.category,
      condition: args.condition,
      description,
      updatedAt: Date.now(),
    });
  },
});

export const deleteTool = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new ConvexError("Tool listing not found.");
    }
    // Enforces owner-only for "user" role and any-listing removal for "admin" role
    assertCanDeleteTool(user, tool);
    await ctx.db.delete(args.toolId);
  },
});
