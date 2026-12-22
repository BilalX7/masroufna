import type { Member, WorkspaceRole } from "./expenses.ts";

export const membersPath = "/api/members";
export const workspaceInvitationsPath = "/api/workspace-invitations";
export const workspaceAcceptancePath = `${workspaceInvitationsPath}/accept`;
export const workspaceInvitationReviewPath = `${workspaceInvitationsPath}/review`;
export const workspaceFragment = "invite";

export const workspaceDemoAccounts = {
  "member-one": { email: "member-one@example.test", en: "Demo recipient 1", ar: "المدعو التجريبي ١" },
  "member-two": { email: "member-two@example.test", en: "Demo recipient 2", ar: "المدعو التجريبي ٢" },
} as const;

export type InvitedRole = Exclude<WorkspaceRole, "owner">;
export type WorkspaceMember = Member & { role: WorkspaceRole };
export type PendingWorkspaceInvitation = { id: string; email: string; role: InvitedRole; expiresAt: number };
export type WorkspaceMembers = { members: WorkspaceMember[]; invitations: PendingWorkspaceInvitation[] };
export type CreatedWorkspaceInvitation = PendingWorkspaceInvitation & { token: string };
export type InvitationSubmissionReview = { status: "missing" } | { status: "unavailable"; id: string } | { status: "pending"; invitation: PendingWorkspaceInvitation };
