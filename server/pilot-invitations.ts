import { RequestError } from "./request-error.ts";
import { activeMembershipFilter, loadWorkspaceSession, membershipSignInIdentity } from "./workspace-memberships.ts";

const isExpired = "expires_at <= unixepoch('subsec') * 1000";

async function invitationHash(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function acceptPilotInvitation(db: D1Database, identity: string | null, input: unknown) {
  if (identity === null) throw new RequestError("sign-in", 401);
  const token = input && typeof input === "object" && "token" in input ? input.token : null;
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) throw new RequestError("invite-invalid", 404);

  const hash = await invitationHash(token);
  const workspaceId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const name = identity.slice("access:".length).split("@")[0];
  // Each statement is conditional on the rows created earlier in this atomic batch.
  const [created] = await db.batch([
    db.prepare(`INSERT INTO workspaces (id) SELECT ? FROM pilot_invitations
      WHERE token_hash = ? AND invited_identity = ? AND NOT (${isExpired}) AND withdrawn_at IS NULL AND accepted_member_id IS NULL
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

  const invite = await db.prepare(`SELECT invited_identity AS identity, ${isExpired} AS expired,
    withdrawn_at AS withdrawnAt, accepted_member_id AS acceptedMemberId FROM pilot_invitations WHERE token_hash = ?`)
    .bind(hash).first<{ identity: string; expired: 0 | 1; withdrawnAt: number | null; acceptedMemberId: string | null }>();
  if (!invite) throw new RequestError("invite-invalid", 404);
  if (invite.identity !== identity) throw new RequestError("invite-wrong-account", 403);
  if (invite.acceptedMemberId) {
    const session = await loadWorkspaceSession(db, identity).catch(error => {
      if (error instanceof RequestError && error.code === "forbidden") throw new RequestError("invite-used", 410);
      throw error;
    });
    if (session.parent.id !== invite.acceptedMemberId) throw new RequestError("invite-used", 410);
    return session;
  }
  if (invite.withdrawnAt !== null) throw new RequestError("invite-withdrawn", 410);
  if (invite.expired) throw new RequestError("invite-expired", 410);
  throw new RequestError("already-in-workspace", 409);
}
