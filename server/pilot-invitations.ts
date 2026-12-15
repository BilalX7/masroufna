import { RequestError } from "./request-error.ts";
import { activeMembershipFilter, loadWorkspaceSession, membershipSignInIdentity } from "./workspace-memberships.ts";
import { hashPresentedInvitationToken, invitationExpired, invitationStateFields, invitedMemberName, resolveInvitationAcceptance, type InvitationState } from "./invitation-links.ts";

export async function acceptPilotInvitation(db: D1Database, identity: string | null, input: unknown) {
  if (identity === null) throw new RequestError("sign-in", 401);
  const hash = await hashPresentedInvitationToken(input);
  const workspaceId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const name = invitedMemberName(identity);
  // Each statement is conditional on the rows created earlier in this atomic batch.
  const [created] = await db.batch([
    db.prepare(`INSERT INTO workspaces (id) SELECT ? FROM pilot_invitations
      WHERE token_hash = ? AND invited_identity = ? AND NOT (${invitationExpired}) AND withdrawn_at IS NULL AND accepted_member_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM household_members WHERE ${membershipSignInIdentity} = ? AND ${activeMembershipFilter})`)
      .bind(workspaceId, hash, identity, identity),
    db.prepare(`INSERT INTO household_members (id, household_id, identity_id, sign_in_identity, role, name, name_ar, workspace_role)
      SELECT ?, id, ?, ?, 'parent', ?, ?, 'owner' FROM workspaces WHERE id = ?`)
      .bind(memberId, `membership:${memberId}`, identity, name, name, workspaceId),
    db.prepare(`UPDATE pilot_invitations SET accepted_member_id = ?
      WHERE token_hash = ? AND EXISTS (SELECT 1 FROM household_members WHERE id = ?)`)
      .bind(memberId, hash, memberId),
  ]);

  if (created.meta.changes > 0) return loadWorkspaceSession(db, identity);

  const invite = await db.prepare(`SELECT ${invitationStateFields} FROM pilot_invitations WHERE token_hash = ?`)
    .bind(hash).first<InvitationState>();
  return resolveInvitationAcceptance(db, identity, invite);
}
