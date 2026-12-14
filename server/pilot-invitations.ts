import { ExpenseError, householdExpenses } from "./household-expenses.ts";

async function invitationHash(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function acceptPilotInvitation(db: D1Database, identity: string | null, input: unknown) {
  if (identity === null) throw new ExpenseError("sign-in", 401);
  const token = input && typeof input === "object" && "token" in input ? input.token : null;
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) throw new ExpenseError("invite-invalid", 404);

  const hash = await invitationHash(token);
  const now = Date.now();
  const workspaceId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const name = identity.slice("access:".length).split("@")[0];
  // Each statement is conditional on the rows created earlier in this atomic batch.
  const [created] = await db.batch([
    db.prepare(`INSERT INTO workspaces (id) SELECT ? FROM pilot_invitations
      WHERE token_hash = ? AND invited_identity = ? AND expires_at > ? AND withdrawn_at IS NULL AND accepted_member_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM household_members WHERE COALESCE(sign_in_identity, identity_id) = ?
          AND active = 1 AND workspace_role IS NOT NULL)`)
      .bind(workspaceId, hash, identity, now, identity),
    db.prepare(`INSERT INTO household_members (id, household_id, identity_id, sign_in_identity, role, name, name_ar, workspace_role)
      SELECT ?, id, ?, ?, 'parent', ?, ?, 'owner' FROM workspaces WHERE id = ?`)
      .bind(memberId, `membership:${memberId}`, identity, name, name, workspaceId),
    db.prepare(`UPDATE pilot_invitations SET accepted_member_id = ?
      WHERE token_hash = ? AND EXISTS (SELECT 1 FROM household_members WHERE id = ?)`)
      .bind(memberId, hash, memberId),
  ]);

  const domain = householdExpenses(db, identity);
  if (created.meta.changes > 0) return domain.session();

  const invite = await db.prepare(`SELECT invited_identity AS identity, expires_at AS expiresAt,
    withdrawn_at AS withdrawnAt, accepted_member_id AS acceptedMemberId FROM pilot_invitations WHERE token_hash = ?`)
    .bind(hash).first<{ identity: string; expiresAt: number; withdrawnAt: number | null; acceptedMemberId: string | null }>();
  if (!invite) throw new ExpenseError("invite-invalid", 404);
  if (invite.identity !== identity) throw new ExpenseError("invite-wrong-account", 403);
  if (invite.acceptedMemberId) {
    const session = await domain.session().catch(error => {
      if (error instanceof ExpenseError && error.code === "forbidden") throw new ExpenseError("invite-used", 410);
      throw error;
    });
    if (session.parent.id !== invite.acceptedMemberId) throw new ExpenseError("invite-used", 410);
    return session;
  }
  if (invite.withdrawnAt !== null) throw new ExpenseError("invite-withdrawn", 410);
  if (invite.expiresAt <= now) throw new ExpenseError("invite-expired", 410);
  throw new ExpenseError("already-in-workspace", 409);
}
