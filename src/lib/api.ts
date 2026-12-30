import type {
  LoanRecord,
  PublicTool,
  ToolCategory,
  ToolCondition,
  ToolListing,
  UserProfile,
} from './types';

export type SafeUser = Omit<UserProfile, 'clerkId'>;

export interface LoansResponse {
  myRequests: LoanRecord[];
  incomingRequests: LoanRecord[];
  allLoans?: LoanRecord[];
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export const api = {
  getPublicTools: () => requestJson<{ tools: PublicTool[] }>('/api/public/tools'),

  getPersonas: () => requestJson<{ personas: SafeUser[] }>('/api/auth/personas'),

  signIn: (userId: string) =>
    requestJson<{ token: string; user: SafeUser }>('/api/auth/session', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

  getTools: (token: string, category?: string) => {
    const query = category && category !== 'All' ? `?category=${encodeURIComponent(category)}` : '';
    return requestJson<{ tools: ToolListing[] }>(`/api/tools${query}`, {}, token);
  },

  createTool: (
    token: string,
    payload: {
      name: string;
      category: ToolCategory;
      condition: ToolCondition;
      description: string;
    },
  ) =>
    requestJson<{ tool: ToolListing }>(
      '/api/tools',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  updateTool: (
    token: string,
    toolId: string,
    payload: {
      name: string;
      category: ToolCategory;
      condition: ToolCondition;
      description: string;
    },
  ) =>
    requestJson<{ tool: ToolListing }>(
      `/api/tools/${encodeURIComponent(toolId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      token,
    ),

  deleteTool: (token: string, toolId: string) =>
    requestJson<{ deleted: boolean; id: string }>(
      `/api/tools/${encodeURIComponent(toolId)}`,
      { method: 'DELETE' },
      token,
    ),

  getLoans: (token: string) => requestJson<LoansResponse>('/api/loans', {}, token),

  createLoanRequest: (
    token: string,
    payload: {
      toolId: string;
      startDate: string;
      endDate: string;
      note: string;
    },
  ) =>
    requestJson<{ loan: LoanRecord }>(
      '/api/loans',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  transitionLoan: (
    token: string,
    loanId: string,
    action: 'approve' | 'decline' | 'return',
  ) =>
    requestJson<{ loan: LoanRecord }>(
      `/api/loans/${encodeURIComponent(loanId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      },
      token,
    ),

  getAdminUsers: (token: string) =>
    requestJson<{ users: SafeUser[] }>('/api/admin/users', {}, token),

  toggleTrustedLender: (token: string, userId: string) =>
    requestJson<{ user: SafeUser }>(
      `/api/admin/users/${encodeURIComponent(userId)}/trusted`,
      { method: 'PATCH' },
      token,
    ),
};
