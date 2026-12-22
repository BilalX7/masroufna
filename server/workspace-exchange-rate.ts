import { parseExchangeRate } from "../shared/money.ts";
import type { WorkspaceExchangeRate } from "../shared/workspace-exchange-rate.ts";
import { RequestError } from "./request-error.ts";
import { activeWorkspaceMember, requireActiveMembership, requireWorkspaceOwner } from "./workspace-memberships.ts";

export async function readWorkspaceExchangeRate(db: D1Database, identity: string | null): Promise<WorkspaceExchangeRate> {
  const member = await requireActiveMembership(db, identity);
  const setting = await db.prepare(`SELECT exchange_rate AS rate FROM workspaces WHERE id = ?
    AND EXISTS (${activeWorkspaceMember})`).bind(member.workspaceId, member.workspaceId, member.id).first<WorkspaceExchangeRate>();
  if (!setting) throw new RequestError("forbidden", 403);
  return setting;
}

export async function changeWorkspaceExchangeRate(db: D1Database, identity: string | null, input: unknown): Promise<WorkspaceExchangeRate> {
  const owner = await requireWorkspaceOwner(db, identity);
  const rate = parseExchangeRate(input && typeof input === "object" && "rate" in input ? input.rate : undefined);
  if (rate === null) throw new RequestError("rate");
  const setting = await db.prepare(`UPDATE workspaces SET exchange_rate = ? WHERE id = ?
    AND EXISTS (${activeWorkspaceMember} AND workspace_role = 'owner') RETURNING exchange_rate AS rate`)
    .bind(rate, owner.workspaceId, owner.workspaceId, owner.id).first<WorkspaceExchangeRate>();
  if (!setting) throw new RequestError("forbidden", 403);
  return setting;
}
