import crypto from 'node:crypto';
import type {
  AutomationActivity,
  LoanRecord,
  LoanStatus,
  OverdueLoanPayload,
  ToolCategory,
  ToolCondition,
  ToolListing,
  UserProfile,
} from '../lib/types';
import {
  buildReminderIdempotencyKey,
  getDaysOverdue,
  isLoanOverdue,
} from '../lib/lendloop-rules';

interface InternalTool {
  id: string;
  name: string;
  category: ToolCategory;
  condition: ToolCondition;
  description: string;
  availability: 'available' | 'borrowed';
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

interface InternalLoan {
  id: string;
  toolId: string;
  ownerId: string;
  borrowerId: string;
  startDate: string;
  endDate: string;
  note: string;
  status: LoanStatus;
  createdAt: string;
  updatedAt: string;
  returnedAt?: string;
}

function isoDateOffset(daysOffset: number): string {
  const date = new Date(Date.now() + daysOffset * 86_400_000);
  return date.toISOString().slice(0, 10);
}

function isoTimestampOffset(hoursOffset: number): string {
  return new Date(Date.now() + hoursOffset * 3_600_000).toISOString();
}

export class LendLoopStore {
  private users = new Map<string, UserProfile>();
  private tools = new Map<string, InternalTool>();
  private loans = new Map<string, InternalLoan>();
  private automationLogs: AutomationActivity[] = [];
  private processedIdempotencyKeys = new Set<string>();

  constructor() {
    this.seed();
  }

  private seed() {
    const seedUsers: UserProfile[] = [
      {
        id: 'u_maya',
        clerkId: 'user_2pLendLoopMaya01',
        displayName: 'Maya Lin',
        neighborhood: 'Cedar Grove',
        role: 'user',
        isTrustedLender: true,
      },
      {
        id: 'u_carlos',
        clerkId: 'user_2pLendLoopCarlos02',
        displayName: 'Carlos Rivera',
        neighborhood: 'Oak Park',
        role: 'user',
        isTrustedLender: false,
      },
      {
        id: 'u_priya',
        clerkId: 'user_2pLendLoopPriya03',
        displayName: 'Priya Patel',
        neighborhood: 'Maple Row',
        role: 'user',
        isTrustedLender: true,
      },
      {
        id: 'u_devon',
        clerkId: 'user_2pLendLoopDevon04',
        displayName: 'Devon Brooks',
        neighborhood: 'Elm Commons',
        role: 'admin',
        isTrustedLender: true,
      },
    ];

    for (const user of seedUsers) {
      this.users.set(user.id, user);
    }

    const seedTools: InternalTool[] = [
      {
        id: 't_drill',
        name: '18V Brushless Cordless Drill',
        category: 'Power tools',
        condition: 'Like new',
        description: 'Includes two lithium batteries, rapid charger, and 24-piece driver bit case.',
        availability: 'available',
        ownerId: 'u_maya',
        createdAt: isoTimestampOffset(-240),
        updatedAt: isoTimestampOffset(-240),
      },
      {
        id: 't_shears',
        name: 'Forged Bypass Pruning Shears',
        category: 'Garden',
        condition: 'Good',
        description: 'Freshly sharpened carbon-steel blades for rose bushes and fruit tree branches up to 1 inch.',
        availability: 'borrowed',
        ownerId: 'u_maya',
        createdAt: isoTimestampOffset(-210),
        updatedAt: isoTimestampOffset(-72),
      },
      {
        id: 't_dutch_oven',
        name: '5.5 Qt Enameled Cast-Iron Dutch Oven',
        category: 'Kitchen',
        condition: 'Like new',
        description: 'Great for sourdough boules or slow braises. Hand-wash only, please avoid metal utensils.',
        availability: 'available',
        ownerId: 'u_carlos',
        createdAt: isoTimestampOffset(-180),
        updatedAt: isoTimestampOffset(-180),
      },
      {
        id: 't_lantern',
        name: 'Rechargeable Brass Camping Lantern',
        category: 'Camping',
        condition: 'Like new',
        description: 'Warm dimmable LED filament with 40-hour runtime and USB-C charging cable included.',
        availability: 'available',
        ownerId: 'u_priya',
        createdAt: isoTimestampOffset(-160),
        updatedAt: isoTimestampOffset(-160),
      },
      {
        id: 't_sander',
        name: '5-Inch Random Orbital Sander',
        category: 'Power tools',
        condition: 'Good',
        description: 'Dust bag attached. Comes with spare 80, 120, and 220 grit hook-and-loop sanding discs.',
        availability: 'borrowed',
        ownerId: 'u_priya',
        createdAt: isoTimestampOffset(-150),
        updatedAt: isoTimestampOffset(-36),
      },
      {
        id: 't_pressure_washer',
        name: 'Electric Patio Pressure Washer',
        category: 'Garden',
        condition: 'Good',
        description: '1800 PSI unit with 15-degree and 40-degree nozzles for decks, walkways, and siding.',
        availability: 'available',
        ownerId: 'u_devon',
        createdAt: isoTimestampOffset(-120),
        updatedAt: isoTimestampOffset(-120),
      },
      {
        id: 't_pasta',
        name: 'Stainless Steel Pasta Roller & Cutter',
        category: 'Kitchen',
        condition: 'Like new',
        description: 'Countertop clamp roller with fettuccine and tagliolini attachments. Wipe dry after use.',
        availability: 'available',
        ownerId: 'u_maya',
        createdAt: isoTimestampOffset(-100),
        updatedAt: isoTimestampOffset(-100),
      },
      {
        id: 't_tent',
        name: '3-Person Backpacking Dome Tent',
        category: 'Camping',
        condition: 'Good',
        description: 'Lightweight aluminum poles, rainfly, footprint, and stakes packed in one dry sack.',
        availability: 'available',
        ownerId: 'u_carlos',
        createdAt: isoTimestampOffset(-90),
        updatedAt: isoTimestampOffset(-90),
      },
      {
        id: 't_stud_finder',
        name: 'Deep-Scan Wall Stud & Wire Finder',
        category: 'Home repair',
        condition: 'Like new',
        description: 'Detects wood studs, metal pipes, and live AC wiring behind drywall up to 1.5 inches.',
        availability: 'available',
        ownerId: 'u_devon',
        createdAt: isoTimestampOffset(-80),
        updatedAt: isoTimestampOffset(-80),
      },
    ];

    for (const tool of seedTools) {
      this.tools.set(tool.id, tool);
    }

    const seedLoans: InternalLoan[] = [
      {
        id: 'ln_overdue_01',
        toolId: 't_shears',
        ownerId: 'u_maya',
        borrowerId: 'u_carlos',
        startDate: isoDateOffset(-8),
        endDate: isoDateOffset(-3),
        note: 'Trimming two backyard apple trees over the weekend.',
        status: 'approved',
        createdAt: isoTimestampOffset(-200),
        updatedAt: isoTimestampOffset(-190),
      },
      {
        id: 'ln_incoming_02',
        toolId: 't_drill',
        ownerId: 'u_maya',
        borrowerId: 'u_priya',
        startDate: isoDateOffset(1),
        endDate: isoDateOffset(3),
        note: 'Hanging three floating bookshelves in the hallway.',
        status: 'pending',
        createdAt: isoTimestampOffset(-3),
        updatedAt: isoTimestampOffset(-3),
      },
      {
        id: 'ln_myreq_03',
        toolId: 't_dutch_oven',
        ownerId: 'u_carlos',
        borrowerId: 'u_maya',
        startDate: isoDateOffset(2),
        endDate: isoDateOffset(4),
        note: 'Baking Sunday sourdough loaves for the block potluck.',
        status: 'pending',
        createdAt: isoTimestampOffset(-5),
        updatedAt: isoTimestampOffset(-5),
      },
      {
        id: 'ln_active_04',
        toolId: 't_sander',
        ownerId: 'u_priya',
        borrowerId: 'u_devon',
        startDate: isoDateOffset(-1),
        endDate: isoDateOffset(2),
        note: 'Refinishing a small cedar bench before staining.',
        status: 'approved',
        createdAt: isoTimestampOffset(-40),
        updatedAt: isoTimestampOffset(-36),
      },
      {
        id: 'ln_returned_05',
        toolId: 't_lantern',
        ownerId: 'u_priya',
        borrowerId: 'u_maya',
        startDate: isoDateOffset(-14),
        endDate: isoDateOffset(-11),
        note: 'Overnight trip to Cascade Lake campground.',
        status: 'returned',
        createdAt: isoTimestampOffset(-360),
        updatedAt: isoTimestampOffset(-260),
        returnedAt: isoTimestampOffset(-260),
      },
    ];

    for (const loan of seedLoans) {
      this.loans.set(loan.id, loan);
    }

    const overdueIdemKey = buildReminderIdempotencyKey('ln_overdue_01', isoDateOffset(-2));
    this.processedIdempotencyKeys.add(overdueIdemKey);

    this.automationLogs = [
      {
        id: 'act_01',
        loanId: 'ln_overdue_01',
        type: 'status_notification',
        label: 'Approval notification dispatched',
        status: 'dispatched',
        timestamp: isoTimestampOffset(-190),
      },
      {
        id: 'act_02',
        loanId: 'ln_overdue_01',
        type: 'overdue_reminder',
        label: 'Overdue reminder sent',
        status: 'sent',
        idempotencyKey: overdueIdemKey,
        timestamp: isoTimestampOffset(-48),
      },
      {
        id: 'act_03',
        loanId: 'ln_incoming_02',
        type: 'request_notification',
        label: 'Request notification dispatched',
        status: 'dispatched',
        timestamp: isoTimestampOffset(-3),
      },
      {
        id: 'act_04',
        loanId: 'ln_myreq_03',
        type: 'request_notification',
        label: 'Request notification dispatched',
        status: 'dispatched',
        timestamp: isoTimestampOffset(-5),
      },
      {
        id: 'act_05',
        loanId: 'ln_active_04',
        type: 'status_notification',
        label: 'Approval notification dispatched',
        status: 'dispatched',
        timestamp: isoTimestampOffset(-36),
      },
      {
        id: 'act_06',
        loanId: 'ln_returned_05',
        type: 'status_notification',
        label: 'Return confirmation dispatched',
        status: 'dispatched',
        timestamp: isoTimestampOffset(-260),
      },
    ];
  }

  getUsers(): UserProfile[] {
    return Array.from(this.users.values());
  }

  getUserById(userId: string): UserProfile | undefined {
    return this.users.get(userId);
  }

  toggleTrustedLender(userId: string): UserProfile | undefined {
    const user = this.users.get(userId);
    if (!user) return undefined;
    const updated: UserProfile = {
      ...user,
      isTrustedLender: !user.isTrustedLender,
    };
    this.users.set(userId, updated);
    return updated;
  }

  private hydrateTool(tool: InternalTool): ToolListing {
    const owner = this.users.get(tool.ownerId);
    return {
      ...tool,
      ownerDisplayName: owner?.displayName ?? 'Neighbor',
      ownerNeighborhood: owner?.neighborhood ?? 'Neighborhood',
      ownerIsTrustedLender: owner?.isTrustedLender ?? false,
    };
  }

  listTools(category?: string): ToolListing[] {
    const all = Array.from(this.tools.values())
      .map((t) => this.hydrateTool(t))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    if (category && category !== 'All') {
      return all.filter((t) => t.category === category);
    }
    return all;
  }

  getToolById(toolId: string): ToolListing | undefined {
    const tool = this.tools.get(toolId);
    return tool ? this.hydrateTool(tool) : undefined;
  }

  createTool(input: {
    ownerId: string;
    name: string;
    category: ToolCategory;
    condition: ToolCondition;
    description: string;
  }): ToolListing {
    const now = new Date().toISOString();
    const id = `t_${crypto.randomBytes(4).toString('hex')}`;
    const created: InternalTool = {
      id,
      name: input.name,
      category: input.category,
      condition: input.condition,
      description: input.description,
      availability: 'available',
      ownerId: input.ownerId,
      createdAt: now,
      updatedAt: now,
    };
    this.tools.set(id, created);
    return this.hydrateTool(created);
  }

  updateTool(
    toolId: string,
    patch: {
      name: string;
      category: ToolCategory;
      condition: ToolCondition;
      description: string;
    },
  ): ToolListing | undefined {
    const existing = this.tools.get(toolId);
    if (!existing) return undefined;
    const updated: InternalTool = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.tools.set(toolId, updated);
    return this.hydrateTool(updated);
  }

  deleteTool(toolId: string): boolean {
    return this.tools.delete(toolId);
  }

  private hydrateLoan(loan: InternalLoan): LoanRecord {
    const tool = this.tools.get(loan.toolId);
    const owner = this.users.get(loan.ownerId);
    const borrower = this.users.get(loan.borrowerId);
    const events = this.automationLogs
      .filter((e) => e.loanId === loan.id)
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));

    return {
      ...loan,
      toolName: tool?.name ?? 'Removed tool',
      toolCategory: tool?.category ?? 'Home repair',
      ownerDisplayName: owner?.displayName ?? 'Neighbor',
      ownerIsTrustedLender: owner?.isTrustedLender ?? false,
      borrowerDisplayName: borrower?.displayName ?? 'Neighbor',
      automationEvents: events,
    };
  }

  listAllLoans(): LoanRecord[] {
    return Array.from(this.loans.values())
      .map((l) => this.hydrateLoan(l))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  getLoanById(loanId: string): LoanRecord | undefined {
    const loan = this.loans.get(loanId);
    return loan ? this.hydrateLoan(loan) : undefined;
  }

  createLoanRequest(input: {
    toolId: string;
    borrowerId: string;
    startDate: string;
    endDate: string;
    note: string;
  }): { ok: true; loan: LoanRecord } | { ok: false; status: number; error: string } {
    const tool = this.tools.get(input.toolId);
    if (!tool) {
      return { ok: false, status: 404, error: 'Tool listing not found.' };
    }
    if (tool.ownerId === input.borrowerId) {
      return { ok: false, status: 400, error: 'You cannot request to borrow your own tool.' };
    }
    if (tool.availability !== 'available') {
      return { ok: false, status: 409, error: 'This tool is currently out on an active loan.' };
    }

    const now = new Date().toISOString();
    const id = `ln_${crypto.randomBytes(4).toString('hex')}`;
    const record: InternalLoan = {
      id,
      toolId: tool.id,
      ownerId: tool.ownerId,
      borrowerId: input.borrowerId,
      startDate: input.startDate,
      endDate: input.endDate,
      note: input.note.trim().slice(0, 240),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    this.loans.set(id, record);

    this.recordAutomationActivity({
      loanId: id,
      type: 'request_notification',
      label: 'Notification dispatched',
      status: 'dispatched',
    });

    return { ok: true, loan: this.hydrateLoan(record) };
  }

  transitionLoanStatus(
    loanId: string,
    action: 'approve' | 'decline' | 'return',
  ): { ok: true; loan: LoanRecord } | { ok: false; status: number; error: string } {
    const loan = this.loans.get(loanId);
    if (!loan) {
      return { ok: false, status: 404, error: 'Loan request not found.' };
    }

    const tool = this.tools.get(loan.toolId);
    const now = new Date().toISOString();

    if (action === 'approve') {
      if (loan.status !== 'pending') {
        return { ok: false, status: 409, error: 'Only pending requests can be approved.' };
      }
      if (tool && tool.availability === 'borrowed') {
        return { ok: false, status: 409, error: 'This tool is already out on another active loan.' };
      }
      loan.status = 'approved';
      loan.updatedAt = now;
      if (tool) {
        tool.availability = 'borrowed';
        tool.updatedAt = now;
      }
      this.recordAutomationActivity({
        loanId: loan.id,
        type: 'status_notification',
        label: 'Approval notification dispatched',
        status: 'dispatched',
      });
    } else if (action === 'decline') {
      if (loan.status !== 'pending') {
        return { ok: false, status: 409, error: 'Only pending requests can be declined.' };
      }
      loan.status = 'declined';
      loan.updatedAt = now;
      this.recordAutomationActivity({
        loanId: loan.id,
        type: 'status_notification',
        label: 'Decline notification dispatched',
        status: 'dispatched',
      });
    } else if (action === 'return') {
      if (loan.status !== 'approved') {
        return { ok: false, status: 409, error: 'Only active approved loans can be marked returned.' };
      }
      loan.status = 'returned';
      loan.returnedAt = now;
      loan.updatedAt = now;
      if (tool) {
        tool.availability = 'available';
        tool.updatedAt = now;
      }
      this.recordAutomationActivity({
        loanId: loan.id,
        type: 'status_notification',
        label: 'Return confirmation dispatched',
        status: 'dispatched',
      });
    }

    this.loans.set(loanId, loan);
    return { ok: true, loan: this.hydrateLoan(loan) };
  }

  recordAutomationActivity(input: {
    loanId: string;
    type: AutomationActivity['type'];
    label: string;
    status: AutomationActivity['status'];
    idempotencyKey?: string;
  }): { created: boolean; activity: AutomationActivity | null } {
    if (input.idempotencyKey && this.processedIdempotencyKeys.has(input.idempotencyKey)) {
      return { created: false, activity: null };
    }

    const activity: AutomationActivity = {
      id: `act_${crypto.randomBytes(4).toString('hex')}`,
      loanId: input.loanId,
      type: input.type,
      label: input.label,
      status: input.status,
      idempotencyKey: input.idempotencyKey,
      timestamp: new Date().toISOString(),
    };

    if (input.idempotencyKey) {
      this.processedIdempotencyKeys.add(input.idempotencyKey);
    }

    this.automationLogs.push(activity);
    return { created: true, activity };
  }

  getOverdueLoansMinimal(todayIsoDate: string = new Date().toISOString().slice(0, 10)): OverdueLoanPayload[] {
    const overdue: OverdueLoanPayload[] = [];
    for (const loan of this.loans.values()) {
      if (isLoanOverdue(loan, todayIsoDate)) {
        const tool = this.tools.get(loan.toolId);
        overdue.push({
          loanId: loan.id,
          toolName: tool?.name ?? 'Neighborhood tool',
          status: loan.status,
          startDate: loan.startDate,
          endDate: loan.endDate,
          daysOverdue: getDaysOverdue(loan, todayIsoDate),
          suggestedIdempotencyKey: buildReminderIdempotencyKey(loan.id, todayIsoDate),
        });
      }
    }
    return overdue;
  }
}
