import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildReminderIdempotencyKey,
  canApproveOrDeclineLoan,
  canDeleteTool,
  canEditTool,
  canMarkLoanReturned,
  canToggleTrustedLender,
  canViewAllLoans,
  getDaysOverdue,
  isLoanOverdue,
  toPublicAvailableTools,
  validateBorrowDateRange,
  validateToolInput,
} from './lendloop-rules';
import { signHmacPayload, verifyHmacSignature } from './hmac';
import { LendLoopStore } from '../server/store';
import type { ToolListing } from './types';

test('public tool projection enforces strict data minimization (only id, name, category for available tools)', () => {
  const sampleTools: ToolListing[] = [
    {
      id: 't_1',
      name: '18V Drill',
      category: 'Power tools',
      condition: 'Like new',
      description: 'Includes batteries and charger.',
      availability: 'available',
      ownerId: 'u_maya',
      ownerDisplayName: 'Maya Lin',
      ownerNeighborhood: 'Cedar Grove',
      ownerIsTrustedLender: true,
      createdAt: '2026-12-20T00:00:00Z',
      updatedAt: '2026-12-20T00:00:00Z',
    },
    {
      id: 't_2',
      name: 'Pruning Shears',
      category: 'Garden',
      condition: 'Good',
      description: 'Carbon steel blades.',
      availability: 'borrowed',
      ownerId: 'u_maya',
      ownerDisplayName: 'Maya Lin',
      ownerNeighborhood: 'Cedar Grove',
      ownerIsTrustedLender: true,
      createdAt: '2026-12-20T00:00:00Z',
      updatedAt: '2026-12-20T00:00:00Z',
    },
  ];

  const projected = toPublicAvailableTools(sampleTools);
  assert.equal(projected.length, 1);
  assert.deepEqual(Object.keys(projected[0]).sort(), ['category', 'id', 'name']);
  assert.equal(projected[0].name, '18V Drill');
  assert.equal(projected[0].category, 'Power tools');
});

test('RBAC enforces owner-only edits, owner-or-admin deletes, and admin-only privileges', () => {
  const owner = { id: 'u_maya', role: 'user' as const };
  const otherUser = { id: 'u_carlos', role: 'user' as const };
  const admin = { id: 'u_devon', role: 'admin' as const };
  const tool = { ownerId: 'u_maya' };

  assert.equal(canEditTool(owner, tool), true);
  assert.equal(canEditTool(otherUser, tool), false);
  assert.equal(canEditTool(admin, tool), false);

  assert.equal(canDeleteTool(owner, tool), true);
  assert.equal(canDeleteTool(otherUser, tool), false);
  assert.equal(canDeleteTool(admin, tool), true);

  assert.equal(canViewAllLoans(owner), false);
  assert.equal(canViewAllLoans(admin), true);
  assert.equal(canToggleTrustedLender(owner), false);
  assert.equal(canToggleTrustedLender(admin), true);

  const pendingLoan = { ownerId: 'u_maya', borrowerId: 'u_carlos', status: 'pending' as const };
  assert.equal(canApproveOrDeclineLoan(owner, pendingLoan), true);
  assert.equal(canApproveOrDeclineLoan(otherUser, pendingLoan), false);
  assert.equal(canApproveOrDeclineLoan(admin, pendingLoan), false);

  const activeLoan = { ownerId: 'u_maya', borrowerId: 'u_carlos', status: 'approved' as const };
  assert.equal(canMarkLoanReturned(owner, activeLoan), true);
  assert.equal(canMarkLoanReturned(otherUser, activeLoan), true);
  assert.equal(canMarkLoanReturned(admin, activeLoan), true);
  assert.equal(canMarkLoanReturned({ id: 'u_priya', role: 'user' }, activeLoan), false);
});

test('input validation rejects invalid tool data and inverted date ranges', () => {
  assert.equal(validateToolInput({ name: 'A', category: 'Garden', condition: 'Good', description: 'Valid desc' }).ok, false);
  assert.equal(validateToolInput({ name: 'Saw', category: 'InvalidCat', condition: 'Good', description: 'Valid desc' }).ok, false);
  assert.equal(validateToolInput({ name: 'Saw', category: 'Power tools', condition: 'Like new', description: 'Sharp 10 inch miter saw.' }).ok, true);

  assert.equal(validateBorrowDateRange('2026-12-30', '2026-12-28').ok, false);
  assert.equal(validateBorrowDateRange('2026-12-28', '2026-12-30').ok, true);
});

test('HMAC-SHA256 signing & constant-time verification reject tampering and replay attacks', () => {
  const testSecret = 'unit-test-hmac-secret-not-for-production-0123456789abcdef';
  const payload = JSON.stringify({ loanId: 'ln_1', toolName: 'Drill', status: 'pending' });
  const nowSec = 1_798_593_158;

  const { signature, timestamp } = signHmacPayload(payload, testSecret, String(nowSec));

  assert.equal(
    verifyHmacSignature({
      payload,
      signatureHeader: signature,
      timestampHeader: timestamp,
      secret: testSecret,
      nowSeconds: nowSec + 10,
    }).valid,
    true,
  );

  // Tampered body must fail
  assert.equal(
    verifyHmacSignature({
      payload: payload.replace('pending', 'approved'),
      signatureHeader: signature,
      timestampHeader: timestamp,
      secret: testSecret,
      nowSeconds: nowSec + 10,
    }).valid,
    false,
  );

  // Replay outside 5-minute window must fail
  assert.equal(
    verifyHmacSignature({
      payload,
      signatureHeader: signature,
      timestampHeader: timestamp,
      secret: testSecret,
      nowSeconds: nowSec + 400,
    }).valid,
    false,
  );
});

test('overdue detection and reminder idempotency prevent duplicate reminder logs', () => {
  const overdueLoan = { status: 'approved' as const, endDate: '2026-12-26' };
  const onTimeLoan = { status: 'approved' as const, endDate: '2026-12-30' };
  const returnedLoan = { status: 'returned' as const, endDate: '2026-12-20' };

  assert.equal(isLoanOverdue(overdueLoan, '2026-12-29'), true);
  assert.equal(getDaysOverdue(overdueLoan, '2026-12-29'), 3);
  assert.equal(isLoanOverdue(onTimeLoan, '2026-12-29'), false);
  assert.equal(isLoanOverdue(returnedLoan, '2026-12-29'), false);

  const key = buildReminderIdempotencyKey('ln_overdue_01', '2026-12-29');
  assert.equal(key, 'ln_overdue_01:2026-12-29');

  const store = new LendLoopStore();
  const first = store.recordAutomationActivity({
    loanId: 'ln_overdue_01',
    type: 'overdue_reminder',
    label: 'Overdue reminder sent',
    status: 'sent',
    idempotencyKey: key,
  });
  const duplicate = store.recordAutomationActivity({
    loanId: 'ln_overdue_01',
    type: 'overdue_reminder',
    label: 'Overdue reminder sent',
    status: 'sent',
    idempotencyKey: key,
  });

  assert.equal(first.created, true);
  assert.equal(duplicate.created, false);
});

test('exported n8n workflow JSONs are valid, contain zero hardcoded secrets, and wire retries & error handling', () => {
  const workflowFiles = [
    'n8n/request-notification.json',
    'n8n/overdue-reminders.json',
    'n8n/error-workflow.json',
  ];

  for (const relPath of workflowFiles) {
    const raw = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    const parsed = JSON.parse(raw) as {
      name: string;
      nodes: Array<{ type: string; retryOnFail?: boolean }>;
      settings?: { errorWorkflow?: string };
    };

    assert.ok(parsed.name.length > 0);
    assert.ok(Array.isArray(parsed.nodes) && parsed.nodes.length >= 3);

    // Ensure zero hardcoded secret patterns
    assert.equal(/sk_live_|sk_test_|pk_live_|whsec_/i.test(raw), false);

    // All HTTP request nodes must enable retryOnFail
    const httpNodes = parsed.nodes.filter((n) => n.type === 'n8n-nodes-base.httpRequest');
    assert.ok(httpNodes.length >= 1, `${relPath} should have at least one httpRequest node`);
    for (const node of httpNodes) {
      assert.equal(node.retryOnFail, true, `${relPath} HTTP node must enable retryOnFail`);
    }

    if (relPath !== 'n8n/error-workflow.json') {
      assert.ok(raw.includes('HMAC_SHARED_SECRET'), `${relPath} must read HMAC_SHARED_SECRET from env`);
      assert.ok(raw.includes('x-lendloop-signature'), `${relPath} must reference x-lendloop-signature`);
      assert.ok(parsed.settings?.errorWorkflow, `${relPath} must wire errorWorkflow`);
    } else {
      assert.ok(
        parsed.nodes.some((n) => n.type === 'n8n-nodes-base.errorTrigger'),
        'error-workflow.json must include errorTrigger node',
      );
    }
  }
});
