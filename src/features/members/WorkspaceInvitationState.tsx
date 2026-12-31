import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Language } from "../../../shared/expenses.ts";
import type { CreatedWorkspaceInvitation, InvitedRole } from "../../../shared/workspace-invitations.ts";
import { useActionFeedback } from "../../components/ActionFeedback.tsx";
import { copy } from "../../i18n/copy.ts";

export type InvitationCreationAttempt = { submissionId: string; email: string; role: InvitedRole };
type InvitationState = {
  pendingCreation: InvitationCreationAttempt | null;
  created: CreatedWorkspaceInvitation | null;
  rejectedCreation: { attempt: InvitationCreationAttempt; code: unknown } | null;
  startAttempt: (attempt: InvitationCreationAttempt) => void;
  discardAttempt: (submissionId: string) => void;
  isCurrentAttempt: (submissionId: string) => boolean;
  confirmCreation: (submissionId: string, invitation: CreatedWorkspaceInvitation) => boolean;
  rejectCreation: (submissionId: string, code: unknown) => void;
  clearRejection: (submissionId: string) => void;
  clearLink: (id: string) => void;
};
const InvitationContext = createContext<InvitationState | null>(null);

function storedAttempt(key: string): InvitationCreationAttempt | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null") as InvitationCreationAttempt | null;
    if (value && typeof value.email === "string" && (value.role === "editor" || value.role === "viewer")
      && typeof value.submissionId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.submissionId)) return value;
  } catch { /* The draft can still be retained in the active app session. */ }
  return null;
}

export function WorkspaceInvitationProvider({ scope, lang, children }: { scope: string; lang: Language; children: ReactNode }) {
  const key = `masroufna-invitation-creation:${scope}`;
  const [pendingCreation, setPendingCreation] = useState(() => storedAttempt(key));
  const [created, setCreated] = useState<CreatedWorkspaceInvitation | null>(null);
  const [rejectedCreation, setRejectedCreation] = useState<InvitationState["rejectedCreation"]>(null);
  const currentAttempt = useRef(pendingCreation);
  const active = useRef(true);
  const { showSuccess } = useActionFeedback();
  const t = copy[lang];

  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

  function updateAttempt(attempt: InvitationCreationAttempt | null) {
    currentAttempt.current = attempt;
    setPendingCreation(attempt);
    // Retain only unresolved submission metadata across reloads, never the generated private link.
    try {
      if (attempt) sessionStorage.setItem(key, JSON.stringify(attempt));
      else sessionStorage.removeItem(key);
    } catch { /* In-memory recovery remains available. */ }
  }

  function isCurrentAttempt(submissionId: string) {
    return active.current && currentAttempt.current?.submissionId === submissionId;
  }

  function discardAttempt(submissionId: string) {
    if (isCurrentAttempt(submissionId)) updateAttempt(null);
  }

  function confirmCreation(submissionId: string, invitation: CreatedWorkspaceInvitation) {
    if (!isCurrentAttempt(submissionId)) return false;
    updateAttempt(null);
    setCreated(invitation);
    showSuccess({ title: t.invitationCreated, detail: <><bdi>{invitation.email}</bdi> · {t.workspaceRoles[invitation.role]}</> });
    return true;
  }

  function rejectCreation(submissionId: string, code: unknown) {
    if (!isCurrentAttempt(submissionId) || !currentAttempt.current) return;
    const attempt = currentAttempt.current;
    updateAttempt(null);
    setRejectedCreation({ attempt, code });
  }

  return <InvitationContext.Provider value={{
    pendingCreation, created, rejectedCreation, startAttempt: updateAttempt, discardAttempt, isCurrentAttempt, confirmCreation, rejectCreation,
    clearRejection: submissionId => setRejectedCreation(current => current?.attempt.submissionId === submissionId ? null : current),
    clearLink: id => setCreated(current => current?.id === id ? null : current),
  }}>{children}</InvitationContext.Provider>;
}

export function useWorkspaceInvitationState() {
  const state = useContext(InvitationContext);
  if (!state) throw new Error("Invitation management requires the Workspace invitation provider.");
  return state;
}
