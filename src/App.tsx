import { useCallback, useEffect, useState } from 'react';
import { api, type SafeUser } from './lib/api';
import type {
  LoanRecord,
  PublicTool,
  ToolCategory,
  ToolCondition,
  ToolListing,
} from './lib/types';
import { PublicBoard } from './components/PublicBoard';
import { AuthModal } from './components/AuthModal';
import { Workspace } from './components/Workspace';
import { ToolFormModal } from './components/ToolFormModal';
import { BorrowRequestModal } from './components/BorrowRequestModal';

export default function App() {
  // Public state
  const [publicTools, setPublicTools] = useState<PublicTool[]>([]);
  const [publicLoading, setPublicLoading] = useState(true);
  const [publicError, setPublicError] = useState<string | null>(null);

  // Auth state (Bearer token stored strictly in React memory — never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<SafeUser | null>(null);
  const [personas, setPersonas] = useState<SafeUser[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Authenticated workspace state
  const [tools, setTools] = useState<ToolListing[]>([]);
  const [myRequests, setMyRequests] = useState<LoanRecord[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<LoanRecord[]>([]);
  const [allLoans, setAllLoans] = useState<LoanRecord[]>([]);
  const [adminUsers, setAdminUsers] = useState<SafeUser[]>([]);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  // Modals & busy states
  const [toolFormOpen, setToolFormOpen] = useState(false);
  const [editingTool, setEditingTool] = useState<ToolListing | null>(null);
  const [toolSubmitting, setToolSubmitting] = useState(false);
  const [borrowingTool, setBorrowingTool] = useState<ToolListing | null>(null);
  const [borrowSubmitting, setBorrowSubmitting] = useState(false);
  const [busyToolId, setBusyToolId] = useState<string | null>(null);
  const [busyLoanId, setBusyLoanId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const loadPublicBoard = useCallback(async () => {
    setPublicLoading(true);
    setPublicError(null);
    try {
      const [toolsRes, personasRes] = await Promise.all([
        api.getPublicTools(),
        api.getPersonas(),
      ]);
      setPublicTools(toolsRes.tools);
      setPersonas(personasRes.personas);
    } catch (err) {
      setPublicError(err instanceof Error ? err.message : 'Unable to load available tools.');
    } finally {
      setPublicLoading(false);
    }
  }, []);

  const loadWorkspaceData = useCallback(
    async (activeToken: string, userRole: 'user' | 'admin') => {
      setWorkspaceLoading(true);
      try {
        const [toolsRes, loansRes, adminRes] = await Promise.all([
          api.getTools(activeToken),
          api.getLoans(activeToken),
          userRole === 'admin' ? api.getAdminUsers(activeToken) : Promise.resolve(null),
        ]);
        setTools(toolsRes.tools);
        setMyRequests(loansRes.myRequests);
        setIncomingRequests(loansRes.incomingRequests);
        setAllLoans(loansRes.allLoans ?? []);
        setAdminUsers(adminRes?.users ?? []);
      } catch (err) {
        setBanner({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Unable to refresh workspace.',
        });
      } finally {
        setWorkspaceLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadPublicBoard();
  }, [loadPublicBoard]);

  async function handleSelectPersona(userId: string) {
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const session = await api.signIn(userId);
      setToken(session.token);
      setCurrentUser(session.user);
      setAuthModalOpen(false);
      setBanner(null);
      await loadWorkspaceData(session.token, session.user.role);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  function handleSignOut() {
    setToken(null);
    setCurrentUser(null);
    setTools([]);
    setMyRequests([]);
    setIncomingRequests([]);
    setAllLoans([]);
    setAdminUsers([]);
    setBanner(null);
    void loadPublicBoard();
  }

  async function handleSaveTool(values: {
    name: string;
    category: ToolCategory;
    condition: ToolCondition;
    description: string;
  }) {
    if (!token || !currentUser) return;
    setToolSubmitting(true);
    try {
      if (editingTool) {
        await api.updateTool(token, editingTool.id, values);
        setBanner({ kind: 'success', message: `Updated "${values.name}".` });
      } else {
        await api.createTool(token, values);
        setBanner({ kind: 'success', message: `Listed "${values.name}" on the neighborhood board.` });
      }
      setToolFormOpen(false);
      setEditingTool(null);
      await loadWorkspaceData(token, currentUser.role);
    } finally {
      setToolSubmitting(false);
    }
  }

  async function handleDeleteTool(tool: ToolListing) {
    if (!token || !currentUser) return;
    setBusyToolId(tool.id);
    try {
      await api.deleteTool(token, tool.id);
      setBanner({ kind: 'success', message: `Removed "${tool.name}" from LendLoop.` });
      await loadWorkspaceData(token, currentUser.role);
    } catch (err) {
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to remove listing.',
      });
    } finally {
      setBusyToolId(null);
    }
  }

  async function handleCreateBorrowRequest(values: {
    toolId: string;
    startDate: string;
    endDate: string;
    note: string;
  }) {
    if (!token || !currentUser) return;
    setBorrowSubmitting(true);
    try {
      await api.createLoanRequest(token, values);
      setBanner({
        kind: 'success',
        message: 'Borrow request sent and notification workflow dispatched.',
      });
      setBorrowingTool(null);
      await loadWorkspaceData(token, currentUser.role);
    } finally {
      setBorrowSubmitting(false);
    }
  }

  async function handleLoanAction(
    loanId: string,
    action: 'approve' | 'decline' | 'return',
  ) {
    if (!token || !currentUser) return;
    setBusyLoanId(loanId);
    try {
      await api.transitionLoan(token, loanId, action);
      const label =
        action === 'approve'
          ? 'Borrow request approved.'
          : action === 'decline'
            ? 'Borrow request declined.'
            : 'Loan marked as returned and tool is available again.';
      setBanner({ kind: 'success', message: label });
      await loadWorkspaceData(token, currentUser.role);
    } catch (err) {
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to update loan status.',
      });
    } finally {
      setBusyLoanId(null);
    }
  }

  async function handleToggleTrusted(userId: string) {
    if (!token || !currentUser) return;
    setBusyUserId(userId);
    try {
      const { user: updated } = await api.toggleTrustedLender(token, userId);
      setBanner({
        kind: 'success',
        message: updated.isTrustedLender
          ? `${updated.displayName} is now marked as a Trusted Lender.`
          : `Removed Trusted Lender badge from ${updated.displayName}.`,
      });
      if (updated.id === currentUser.id) {
        setCurrentUser(updated);
      }
      await loadWorkspaceData(token, currentUser.role);
    } catch (err) {
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to update Trusted Lender status.',
      });
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <>
      {currentUser && token ? (
        <Workspace
          user={currentUser}
          tools={tools}
          myRequests={myRequests}
          incomingRequests={incomingRequests}
          allLoans={allLoans}
          adminUsers={adminUsers}
          loading={workspaceLoading}
          banner={banner}
          busyToolId={busyToolId}
          busyLoanId={busyLoanId}
          busyUserId={busyUserId}
          onDismissBanner={() => setBanner(null)}
          onOpenCreateTool={() => {
            setEditingTool(null);
            setToolFormOpen(true);
          }}
          onOpenEditTool={(tool) => {
            setEditingTool(tool);
            setToolFormOpen(true);
          }}
          onDeleteTool={handleDeleteTool}
          onOpenBorrowTool={(tool) => setBorrowingTool(tool)}
          onLoanAction={handleLoanAction}
          onToggleTrusted={handleToggleTrusted}
          onSwitchAccount={() => {
            setAuthError(null);
            setAuthModalOpen(true);
          }}
          onSignOut={handleSignOut}
        />
      ) : (
        <PublicBoard
          tools={publicTools}
          loading={publicLoading}
          error={publicError}
          onOpenSignIn={() => {
            setAuthError(null);
            setAuthModalOpen(true);
          }}
        />
      )}

      <AuthModal
        open={authModalOpen}
        personas={personas}
        submitting={authSubmitting}
        error={authError}
        onSelectPersona={handleSelectPersona}
        onClose={() => setAuthModalOpen(false)}
      />

      <ToolFormModal
        open={toolFormOpen}
        editingTool={editingTool}
        submitting={toolSubmitting}
        onSubmit={handleSaveTool}
        onClose={() => {
          setToolFormOpen(false);
          setEditingTool(null);
        }}
      />

      <BorrowRequestModal
        tool={borrowingTool}
        submitting={borrowSubmitting}
        onSubmit={handleCreateBorrowRequest}
        onClose={() => setBorrowingTool(null)}
      />
    </>
  );
}
