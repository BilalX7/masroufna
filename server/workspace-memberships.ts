import type { Member, WorkspaceRole } from "../shared/expenses.ts";
import { RequestError } from "./request-error.ts";

export type Membership = Member & { workspaceId: string; role: WorkspaceRole };

// Legacy rows use identity_id. New rows separate sign-in from historical attribution.
export const membershipSignInIdentity = "COALESCE(sign_in_identity, identity_id)";
export const activeMembershipFilter = "active = 1 AND workspace_role IS NOT NULL";

export async function requireActiveMembership(db: D1Database, identity: string | null): Promise<Membership> {
  if (identity === null) throw new RequestError("sign-in", 401);
  const member = await db.prepare(`SELECT id, household_id AS workspaceId, name, name_ar AS nameAr, workspace_role AS role
    FROM household_members WHERE ${membershipSignInIdentity} = ? AND ${activeMembershipFilter}`).bind(identity).first<Membership>();
  if (!member) throw new RequestError("forbidden", 403);
  return member;
}

export async function loadWorkspaceSession(db: D1Database, identity: string | null) {
  const { workspaceId, role, ...parent } = await requireActiveMembership(db, identity);
  const { results: parents } = await db.prepare(`SELECT id, name, name_ar AS nameAr FROM household_members
    WHERE household_id = ? AND ${activeMembershipFilter} ORDER BY id`).bind(workspaceId).all<Member>();
  return { parent, parents, workspaceId, role };
}
