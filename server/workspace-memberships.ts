import { expenseWriterRoles, type Member, type WorkspaceRole } from "../shared/expenses.ts";
import type { WorkspaceMember } from "../shared/workspace-invitations.ts";
import { RequestError } from "./request-error.ts";

export type Membership = Member & { workspaceId: string; role: WorkspaceRole };

// Legacy rows use identity_id. New rows separate sign-in from historical attribution.
export const membershipSignInIdentity = "COALESCE(sign_in_identity, identity_id)";
export const activeMembershipFilter = "active = 1 AND workspace_role IS NOT NULL";
export const activeWorkspaceMember = `SELECT 1 FROM household_members WHERE household_id = ? AND id = ? AND ${activeMembershipFilter}`;
export const writerRoleList = expenseWriterRoles.map(role => `'${role}'`).join(", ");
export const writerStillActive = `EXISTS (${activeWorkspaceMember} AND workspace_role IN (${writerRoleList}))`;
const manageableMember = "household_id = ? AND id = ? AND active = 1 AND workspace_role IN ('editor', 'viewer')";

export async function requireActiveMembership(db: D1Database, identity: string | null): Promise<Membership> {
  if (identity === null) throw new RequestError("sign-in", 401);
  const member = await db.prepare(`SELECT id, household_id AS workspaceId, name, name_ar AS nameAr, workspace_role AS role
    FROM household_members WHERE ${membershipSignInIdentity} = ? AND ${activeMembershipFilter}`).bind(identity).first<Membership>();
  if (!member) throw new RequestError("forbidden", 403);
  return member;
}

export async function requireWorkspaceOwner(db: D1Database, identity: string | null): Promise<Membership> {
  const member = await requireActiveMembership(db, identity);
  if (member.role !== "owner") throw new RequestError("forbidden", 403);
  return member;
}

export function assertSameMembership(original: Membership, current: Membership) {
  if (current.id !== original.id || current.workspaceId !== original.workspaceId) throw new RequestError("forbidden", 403);
}

export async function changeWorkspaceMemberRole(db: D1Database, identity: string | null, memberId: string, input: unknown) {
  const owner = await requireWorkspaceOwner(db, identity);
  const role = input && typeof input === "object" && "role" in input ? input.role : null;
  if (role !== "editor" && role !== "viewer") throw new RequestError("member-role");
  const member = await db.prepare(`UPDATE household_members SET workspace_role = ? WHERE ${manageableMember}
    RETURNING id, name, name_ar AS nameAr, workspace_role AS role`)
    .bind(role, owner.workspaceId, memberId).first<WorkspaceMember>();
  if (!member) throw new RequestError("member-unavailable", 404);
  return member;
}

export async function removeWorkspaceMember(db: D1Database, identity: string | null, memberId: string) {
  const owner = await requireWorkspaceOwner(db, identity);
  // Keep the Membership ID for financial records that refer to it.
  const result = await db.prepare(`UPDATE household_members SET active = 0 WHERE ${manageableMember}`)
    .bind(owner.workspaceId, memberId).run();
  if (result.meta.changes === 0) throw new RequestError("member-unavailable", 404);
}

export async function loadWorkspaceSession(db: D1Database, identity: string | null) {
  const { workspaceId, role, ...parent } = await requireActiveMembership(db, identity);
  const { results: parents } = await db.prepare(`SELECT id, name, name_ar AS nameAr FROM household_members
    WHERE household_id = ? AND ${activeMembershipFilter} ORDER BY id`).bind(workspaceId).all<Member>();
  return { parent, parents, workspaceId, role };
}
