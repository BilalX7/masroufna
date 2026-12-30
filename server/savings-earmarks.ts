import { RequestError } from "./request-error.ts";

export const goalContributions = "(SELECT json_group_array(amount) FROM savings_contributions WHERE goal_id = savings_goals.id)";

// Wallet IDs are globally unique. Sort the inputs so the same snapshot can guard a later write.
export const walletContributions = `(SELECT json_group_array(amount) FROM (
  SELECT amount FROM savings_contributions WHERE wallet_id = w.id ORDER BY id))`;

export const walletHasSavingsEarmarks = "EXISTS (SELECT 1 FROM savings_contributions WHERE wallet_id = w.id)";

export function requireNoSavingsEarmarks(hasEarmarks: number | undefined) {
  if (hasEarmarks) throw new RequestError("wallet-savings-earmarked", 409);
}

export async function checkWalletEarmarks(db: D1Database, workspaceId: string, id: string) {
  const wallet = await db.prepare(`SELECT ${walletHasSavingsEarmarks} AS earmarked FROM wallets w WHERE w.workspace_id = ? AND w.id = ?`)
    .bind(workspaceId, id).first<{ earmarked: number }>();
  requireNoSavingsEarmarks(wallet?.earmarked);
}
