import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { httpAction } from "./_generated/server";
import { verifyHmacWebCrypto } from "./lib/hmac";

const http = httpRouter();

/**
 * GET /api/overdue-loans
 * Authenticated with HMAC-SHA256 signature (`x-lendloop-signature` + `x-lendloop-timestamp`).
 * Called daily by `n8n/overdue-reminders.json`.
 */
http.route({
  path: "/api/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.HMAC_SHARED_SECRET?.trim() ?? "";
    const url = new URL(request.url);
    const signedPath = `${url.pathname}${url.search}`;

    const verification = await verifyHmacWebCrypto({
      payload: signedPath,
      signatureHeader: request.headers.get("x-lendloop-signature"),
      timestampHeader: request.headers.get("x-lendloop-timestamp"),
      secret,
    });

    if (!verification.valid) {
      return new Response(
        JSON.stringify({ error: verification.reason ?? "Invalid HMAC signature." }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      );
    }

    const todayIsoDate = new Date().toISOString().slice(0, 10);
    const overdueLoans = await ctx.runQuery(internal.loans.getOverdueLoansInternal, {
      todayIsoDate,
    });

    return new Response(
      JSON.stringify({
        generatedAt: new Date().toISOString(),
        overdueLoans,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }),
});

/**
 * POST /api/reminder-status
 * Authenticated with HMAC-SHA256 signature (`x-lendloop-signature` + `x-lendloop-timestamp`).
 * Idempotent via `idempotencyKey` (`loanId:YYYY-MM-DD`) so n8n retries never duplicate logs.
 */
http.route({
  path: "/api/reminder-status",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.HMAC_SHARED_SECRET?.trim() ?? "";
    const rawBody = await request.text();

    const verification = await verifyHmacWebCrypto({
      payload: rawBody,
      signatureHeader: request.headers.get("x-lendloop-signature"),
      timestampHeader: request.headers.get("x-lendloop-timestamp"),
      secret,
    });

    if (!verification.valid) {
      return new Response(
        JSON.stringify({ error: verification.reason ?? "Invalid HMAC signature." }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      );
    }

    let parsed: { loanId?: unknown; idempotencyKey?: unknown; status?: unknown };
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON payload." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (typeof parsed.loanId !== "string" || typeof parsed.idempotencyKey !== "string") {
      return new Response(
        JSON.stringify({ error: "loanId and idempotencyKey are required strings." }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    const status = parsed.status === "failed" ? "failed" : "sent";
    const result = await ctx.runMutation(internal.loans.recordReminderStatusInternal, {
      loanId: parsed.loanId as Id<"loans">,
      idempotencyKey: parsed.idempotencyKey,
      status,
    });

    return new Response(
      JSON.stringify({
        ok: true,
        deduplicated: result.deduplicated,
        idempotencyKey: parsed.idempotencyKey,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }),
});

export default http;
