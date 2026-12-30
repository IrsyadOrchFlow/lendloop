import crypto from 'node:crypto';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { LendLoopStore } from './src/server/store';
import {
  canApproveOrDeclineLoan,
  canDeleteTool,
  canEditTool,
  canMarkLoanReturned,
  canToggleTrustedLender,
  canViewAllLoans,
  sanitizeUserForDirectory,
  toPublicAvailableTools,
  validateBorrowDateRange,
  validateToolInput,
} from './src/lib/lendloop-rules';
import {
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  signHmacPayload,
  verifyHmacSignature,
} from './src/lib/hmac';
import type { LoanRecord, UserProfile } from './src/lib/types';

dotenv.config();

interface AuthenticatedRequest extends Request {
  user?: UserProfile;
  rawBody?: string;
}

const PORT = Number(process.env.PORT ?? 3000);
const SESSION_SECRET =
  process.env.SESSION_SIGNING_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const store = new LendLoopStore();

function issueSessionToken(userId: string): string {
  const issuedAt = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({ sub: userId, iat: issuedAt }), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload, 'utf8')
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload, 'utf8')
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: unknown;
    };
    return typeof parsed.sub === 'string' ? parsed.sub : null;
  } catch {
    return null;
  }
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const userId = verifySessionToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  const user = store.getUserById(userId);
  if (!user) {
    res.status(401).json({ error: 'Authenticated user record not found.' });
    return;
  }
  req.user = user;
  next();
}

function requireHmac(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const secret = process.env.HMAC_SHARED_SECRET?.trim() ?? '';
  if (!secret) {
    res.status(503).json({
      error: 'HMAC_SHARED_SECRET is not configured on the server.',
    });
    return;
  }

  const payload = req.method === 'GET' ? req.originalUrl : (req.rawBody ?? '');
  const result = verifyHmacSignature({
    payload,
    signatureHeader: req.header(SIGNATURE_HEADER),
    timestampHeader: req.header(TIMESTAMP_HEADER),
    secret,
    requireTimestamp: true,
  });

  if (!result.valid) {
    res.status(401).json({ error: result.reason ?? 'HMAC signature verification failed.' });
    return;
  }
  next();
}

async function dispatchMinimalWebhook(loan: LoanRecord) {
  const webhookUrl = process.env.N8N_WEBHOOK_URL?.trim();
  const secret = process.env.HMAC_SHARED_SECRET?.trim();
  if (!webhookUrl || !secret) return;

  try {
    const parsedUrl = new URL(webhookUrl);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') return;

    // Minimal-data payload: loanId, toolName, status, and dates ONLY (zero PII)
    const body = JSON.stringify({
      loanId: loan.id,
      toolName: loan.toolName,
      status: loan.status,
      startDate: loan.startDate,
      endDate: loan.endDate,
    });
    const { signature, timestamp } = signHmacPayload(body, secret);

    await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [SIGNATURE_HEADER]: signature,
        [TIMESTAMP_HEADER]: timestamp,
      },
      body,
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Non-blocking in local preview when n8n Docker container isn't running
  }
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use(
    express.json({
      limit: '64kb',
      verify: (req, _res, buf) => {
        (req as AuthenticatedRequest).rawBody = buf.toString('utf8');
      },
    }),
  );

  // 1. PUBLIC ENDPOINT — Strictly minimized: ONLY tool id, name, category for available tools
  app.get('/api/public/tools', (_req, res) => {
    const allTools = store.listTools();
    res.json({
      tools: toPublicAvailableTools(allTools),
    });
  });

  // Persona directory for local preview sign-in (returns non-sensitive display names & roles)
  app.get('/api/auth/personas', (_req, res) => {
    res.json({
      personas: store.getUsers().map(sanitizeUserForDirectory),
    });
  });

  // Issue server-signed bearer session token for selected account
  app.post('/api/auth/session', (req, res) => {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId : '';
    const user = store.getUserById(userId);
    if (!user) {
      res.status(400).json({ error: 'Unknown neighborhood account.' });
      return;
    }
    const token = issueSessionToken(user.id);
    res.json({
      token,
      user: sanitizeUserForDirectory(user),
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: sanitizeUserForDirectory(req.user!) });
  });

  // 2. AUTHENTICATED TOOLS CRUD (RBAC enforced server-side)
  app.get('/api/tools', requireAuth, (req: AuthenticatedRequest, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    res.json({ tools: store.listTools(category) });
  });

  app.post('/api/tools', requireAuth, (req: AuthenticatedRequest, res) => {
    const validated = validateToolInput(req.body ?? {});
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }
    const tool = store.createTool({
      ownerId: req.user!.id,
      ...validated.data,
    });
    res.status(201).json({ tool });
  });

  app.patch('/api/tools/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const existing = store.getToolById(String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: 'Tool listing not found.' });
      return;
    }
    if (!canEditTool(req.user!, existing)) {
      res.status(403).json({ error: 'Forbidden: you can only edit your own listings.' });
      return;
    }
    const validated = validateToolInput(req.body ?? {});
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }
    const updated = store.updateTool(existing.id, validated.data);
    res.json({ tool: updated });
  });

  app.delete('/api/tools/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const existing = store.getToolById(String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: 'Tool listing not found.' });
      return;
    }
    if (!canDeleteTool(req.user!, existing)) {
      res.status(403).json({ error: 'Forbidden: only the owner or an admin can remove this listing.' });
      return;
    }
    store.deleteTool(existing.id);
    res.json({ deleted: true, id: existing.id });
  });

  // 3. AUTHENTICATED LOANS & WORKFLOW TRIGGERS (RBAC enforced server-side)
  app.get('/api/loans', requireAuth, (req: AuthenticatedRequest, res) => {
    const allLoans = store.listAllLoans();
    const actor = req.user!;
    const myRequests = allLoans.filter((l) => l.borrowerId === actor.id);
    const incomingRequests = allLoans.filter((l) => l.ownerId === actor.id);

    res.json({
      myRequests,
      incomingRequests,
      ...(canViewAllLoans(actor) ? { allLoans } : {}),
    });
  });

  app.post('/api/loans', requireAuth, async (req: AuthenticatedRequest, res) => {
    const toolId = typeof req.body?.toolId === 'string' ? req.body.toolId : '';
    const note = typeof req.body?.note === 'string' ? req.body.note : '';
    const dateCheck = validateBorrowDateRange(req.body?.startDate, req.body?.endDate);
    if (!dateCheck.ok) {
      res.status(400).json({ error: dateCheck.error });
      return;
    }

    const result = store.createLoanRequest({
      toolId,
      borrowerId: req.user!.id,
      startDate: dateCheck.startDate,
      endDate: dateCheck.endDate,
      note,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    void dispatchMinimalWebhook(result.loan);
    res.status(201).json({ loan: result.loan });
  });

  app.patch('/api/loans/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
    const loan = store.getLoanById(String(req.params.id));
    if (!loan) {
      res.status(404).json({ error: 'Loan request not found.' });
      return;
    }

    const action = req.body?.action;
    if (action !== 'approve' && action !== 'decline' && action !== 'return') {
      res.status(400).json({ error: 'Action must be approve, decline, or return.' });
      return;
    }

    if ((action === 'approve' || action === 'decline') && !canApproveOrDeclineLoan(req.user!, loan)) {
      res.status(403).json({
        error: 'Forbidden: only the tool owner can approve or decline a pending borrow request.',
      });
      return;
    }

    if (action === 'return' && !canMarkLoanReturned(req.user!, loan)) {
      res.status(403).json({
        error: 'Forbidden: only the lender, borrower, or an admin can mark an active loan returned.',
      });
      return;
    }

    const result = store.transitionLoanStatus(loan.id, action);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    void dispatchMinimalWebhook(result.loan);
    res.json({ loan: result.loan });
  });

  // 4. ADMIN-ONLY ENDPOINTS (RBAC enforced server-side)
  app.get('/api/admin/users', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!canToggleTrustedLender(req.user!)) {
      res.status(403).json({ error: 'Forbidden: admin privileges required.' });
      return;
    }
    res.json({
      users: store.getUsers().map(sanitizeUserForDirectory),
    });
  });

  app.patch('/api/admin/users/:id/trusted', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!canToggleTrustedLender(req.user!)) {
      res.status(403).json({ error: 'Forbidden: only admins can manage Trusted Lender badges.' });
      return;
    }
    const updated = store.toggleTrustedLender(String(req.params.id));
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: sanitizeUserForDirectory(updated) });
  });

  // 5. N8N AUTOMATION HTTP ENDPOINTS (Bidirectional HMAC-SHA256 + Idempotency)
  app.get('/api/overdue-loans', requireHmac, (_req, res) => {
    res.json({
      generatedAt: new Date().toISOString(),
      overdueLoans: store.getOverdueLoansMinimal(),
    });
  });

  app.post('/api/reminder-status', requireHmac, (req, res) => {
    const loanId = typeof req.body?.loanId === 'string' ? req.body.loanId.trim() : '';
    const idempotencyKey =
      typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
    const status = req.body?.status === 'failed' ? 'failed' : 'sent';

    if (!loanId || !idempotencyKey) {
      res.status(400).json({ error: 'loanId and idempotencyKey are required.' });
      return;
    }

    const loan = store.getLoanById(loanId);
    if (!loan) {
      res.status(404).json({ error: 'Loan not found.' });
      return;
    }

    const recorded = store.recordAutomationActivity({
      loanId,
      type: 'overdue_reminder',
      label: status === 'sent' ? 'Overdue reminder sent' : 'Overdue reminder failed',
      status,
      idempotencyKey,
    });

    res.json({
      ok: true,
      deduplicated: !recorded.created,
      idempotencyKey,
    });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LendLoop running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LendLoop server:', err);
  process.exit(1);
});
