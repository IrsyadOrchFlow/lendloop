import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { signHmacWebCrypto } from "./lib/hmac";

/**
 * Dispatches an HMAC-SHA256 signed minimal-data webhook to n8n whenever a borrow
 * request is created or changes status. Contains ONLY loanId, toolName, status, and dates.
 */
export const dispatchLoanWebhook = internalAction({
  args: {
    loanId: v.string(),
    toolName: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("returned"),
    ),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (_ctx, args) => {
    const webhookUrl = process.env.N8N_WEBHOOK_URL?.trim();
    const sharedSecret = process.env.HMAC_SHARED_SECRET?.trim();

    if (!webhookUrl || !sharedSecret) {
      console.warn("Skipping n8n webhook dispatch: N8N_WEBHOOK_URL or HMAC_SHARED_SECRET is unset.");
      return { dispatched: false };
    }

    const body = JSON.stringify({
      loanId: args.loanId,
      toolName: args.toolName,
      status: args.status,
      startDate: args.startDate,
      endDate: args.endDate,
    });

    const { signature, timestamp } = await signHmacWebCrypto(body, sharedSecret);

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-lendloop-signature": signature,
        "x-lendloop-timestamp": timestamp,
      },
      body,
    });

    if (!response.ok) {
      throw new Error(`n8n webhook responded with HTTP ${response.status}`);
    }

    return { dispatched: true };
  },
});
