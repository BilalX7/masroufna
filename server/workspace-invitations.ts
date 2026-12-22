import type { CreatedWorkspaceInvitation, InvitationSubmissionReview, PendingWorkspaceInvitation, WorkspaceMember, WorkspaceMembers } from "../shared/workspace-invitations.ts";
import { createInvitationToken, hashPresentedInvitationToken, invitationExpired, invitationHash, invitationNow, invitationStateFields, invitedMemberName, resolveInvitationAcceptance, type InvitationState } from "./invitation-links.ts";
import { RequestError } from "./request-error.ts";
import { activeMembershipFilter, loadWorkspaceSession, membershipSignInIdentity, requireWorkspaceOwner } from "./workspace-memberships.ts";
import { submissionRecordId } from "./submission-record-ids.ts";

const invitationLifetime = 7 * 24 * 60 * 60 * 1000;
const pendingInvitation = `withdrawn_at IS NULL AND accepted_member_id IS NULL AND NOT (${invitationExpired})`;

export async function listWorkspaceMembers(db: D1Database, identity: string | null): Promise<WorkspaceMembers> {
  const { workspaceId } = await requireWorkspaceOwner(db, identity);
  const [members, invitations] = await db.batch([
    db.prepare(`SELECT id, name, name_ar AS nameAr, workspace_role AS role FROM household_members
      WHERE household_id = ? AND ${activeMembershipFilter} ORDER BY workspace_role != 'owner', name, id`).bind(workspaceId),
    db.prepare(`SELECT id, substr(invited_identity, 8) AS email, role, expires_at AS expiresAt FROM workspace_invitations
      WHERE workspace_id = ? AND ${pendingInvitation} ORDER BY expires_at DESC, id`).bind(workspaceId),
  ]);
  return { members: members.results as WorkspaceMember[], invitations: invitations.results as PendingWorkspaceInvitation[] };
}

export async function createWorkspaceInvitation(db: D1Database, identity: string | null, input: unknown, submissionId?: string): Promise<CreatedWorkspaceInvitation> {
  const owner = await requireWorkspaceOwner(db, identity);
  const rawEmail = input && typeof input === "object" && "email" in input ? input.email : null;
  const role = input && typeof input === "object" && "role" in input ? input.role : null;
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@\x00-\x1f]+@[^\s@\x00-\x1f]+\.[^\s@\x00-\x1f]+$/.test(email)) throw new RequestError("invite-email");
  if (role !== "editor" && role !== "viewer") throw new RequestError("invite-role");

  const id = submissionId !== undefined ? await submissionRecordId("workspace-invitation", owner, submissionId) : crypto.randomUUID();
  const token = createInvitationToken();
  const invitation = await db.prepare(`INSERT INTO workspace_invitations (id, workspace_id, token_hash, invited_identity, role, expires_at)
    VALUES (?, ?, ?, ?, ?, ${invitationNow} + ?) ON CONFLICT(id) DO NOTHING RETURNING expires_at AS expiresAt`)
    .bind(id, owner.workspaceId, await invitationHash(token), `access:${email}`, role, invitationLifetime).first<{ expiresAt: number }>();
  if (!invitation) throw new RequestError(submissionId ? "invite-submission-used" : "unavailable", submissionId ? 409 : 500);
  return { id, email, role, expiresAt: invitation.expiresAt, token };
}

export async function reviewWorkspaceInvitationSubmission(db: D1Database, identity: string | null, submissionId: string): Promise<InvitationSubmissionReview> {
  const owner = await requireWorkspaceOwner(db, identity);
  const id = await submissionRecordId("workspace-invitation", owner, submissionId);
  const row = await db.prepare(`SELECT id, substr(invited_identity, 8) AS email, role, expires_at AS expiresAt,
    CASE WHEN ${pendingInvitation} THEN 1 ELSE 0 END AS pending FROM workspace_invitations WHERE workspace_id = ? AND id = ?`)
    .bind(owner.workspaceId, id).first<PendingWorkspaceInvitation & { pending: number }>();
  if (!row) return { status: "missing" };
  const { pending, ...invitation } = row;
  return pending ? { status: "pending", invitation } : { status: "unavailable", id };
}

export async function withdrawWorkspaceInvitation(db: D1Database, identity: string | null, id: string) {
  const { workspaceId } = await requireWorkspaceOwner(db, identity);
  const result = await db.prepare(`UPDATE workspace_invitations SET withdrawn_at = ${invitationNow}
    WHERE id = ? AND workspace_id = ? AND ${pendingInvitation}`).bind(id, workspaceId).run();
  if (result.meta.changes === 0) throw new RequestError("invite-not-pending", 404);
}

export async function acceptWorkspaceInvitation(db: D1Database, identity: string | null, input: unknown) {
  if (identity === null) throw new RequestError("sign-in", 401);
  const hash = await hashPresentedInvitationToken(input);
  const memberId = crypto.randomUUID();
  const name = invitedMemberName(identity);
  // D1 serializes the batch with other Membership writes and rolls back both statements on failure.
  const [created] = await db.batch([
    db.prepare(`INSERT INTO household_members (id, household_id, identity_id, sign_in_identity, role, name, name_ar, workspace_role)
      SELECT ?, workspace_id, ?, ?, 'parent', ?, ?, role FROM workspace_invitations
      WHERE token_hash = ? AND invited_identity = ? AND ${pendingInvitation}
        AND NOT EXISTS (SELECT 1 FROM household_members WHERE ${membershipSignInIdentity} = ? AND ${activeMembershipFilter})`)
      .bind(memberId, `membership:${memberId}`, identity, name, name, hash, identity, identity),
    db.prepare(`UPDATE workspace_invitations SET accepted_member_id = ?
      WHERE token_hash = ? AND EXISTS (SELECT 1 FROM household_members WHERE id = ?)`)
      .bind(memberId, hash, memberId),
  ]);

  if (created.meta.changes > 0) return loadWorkspaceSession(db, identity);

  const invite = await db.prepare(`SELECT ${invitationStateFields} FROM workspace_invitations WHERE token_hash = ?`)
    .bind(hash).first<InvitationState>();
  return resolveInvitationAcceptance(db, identity, invite);
}
