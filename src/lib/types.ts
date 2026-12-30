export type UserRole = 'user' | 'admin';

export const TOOL_CATEGORIES = [
  'Power tools',
  'Garden',
  'Kitchen',
  'Camping',
  'Hand tools',
  'Home repair',
] as const;

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const TOOL_CONDITIONS = [
  'Like new',
  'Good',
  'Fair',
] as const;

export type ToolCondition = (typeof TOOL_CONDITIONS)[number];

export type ToolAvailability = 'available' | 'borrowed';

export type LoanStatus =
  | 'pending'
  | 'approved'
  | 'declined'
  | 'returned';

export interface UserProfile {
  id: string;
  clerkId: string;
  displayName: string;
  neighborhood: string;
  role: UserRole;
  isTrustedLender: boolean;
}

/**
 * Strictly minimized public tool shape.
 * Zero owner PII, zero internal owner IDs, zero descriptions or contact info.
 */
export interface PublicTool {
  id: string;
  name: string;
  category: ToolCategory;
}

export interface ToolListing {
  id: string;
  name: string;
  category: ToolCategory;
  condition: ToolCondition;
  description: string;
  availability: ToolAvailability;
  ownerId: string;
  ownerDisplayName: string;
  ownerNeighborhood: string;
  ownerIsTrustedLender: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AutomationEventType =
  | 'request_notification'
  | 'status_notification'
  | 'overdue_reminder';

export interface AutomationActivity {
  id: string;
  loanId: string;
  type: AutomationEventType;
  label: string;
  status: 'dispatched' | 'sent' | 'failed';
  idempotencyKey?: string;
  timestamp: string;
}

export interface LoanRecord {
  id: string;
  toolId: string;
  toolName: string;
  toolCategory: ToolCategory;
  ownerId: string;
  ownerDisplayName: string;
  ownerIsTrustedLender: boolean;
  borrowerId: string;
  borrowerDisplayName: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  note: string;
  status: LoanStatus;
  createdAt: string;
  updatedAt: string;
  returnedAt?: string;
  automationEvents: AutomationActivity[];
}

export interface OverdueLoanPayload {
  loanId: string;
  toolName: string;
  status: LoanStatus;
  startDate: string;
  endDate: string;
  daysOverdue: number;
  suggestedIdempotencyKey: string;
}
