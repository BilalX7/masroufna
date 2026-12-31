import { nativeMinorUnits, sumNativeAmounts } from "../shared/money.ts";
import type { SavingsActivityKind } from "../shared/savings-goals.ts";
import { RequestError } from "./request-error.ts";

export const signedSavingsAmount = "CASE kind WHEN 'release' THEN '-' || amount ELSE amount END";

export function signedSavingsMinorUnits(kind: SavingsActivityKind, amount: string) {
  return (kind === "release" ? -1n : 1n) * nativeMinorUnits(amount);
}

export const walletHasSavingsHistory = "EXISTS (SELECT 1 FROM savings_activity WHERE wallet_id = w.id)";
export const goalEarmarkAmounts = `(SELECT json_group_array(${signedSavingsAmount}) FROM savings_activity WHERE goal_id = savings_goals.id)`;

// Keep an exact, deterministic snapshot for comparisons at the write boundary.
export function walletEarmarkAmounts(goal?: "g.id" | "?") {
  return `(SELECT json_group_array(amount) FROM (
    SELECT ${signedSavingsAmount} AS amount FROM savings_activity
    WHERE wallet_id = w.id ${goal ? `AND goal_id = ${goal}` : ""} ORDER BY id))`;
}

export function netSavedAmount(amounts?: string | null) {
  return sumNativeAmounts(JSON.parse(amounts ?? "[]") as string[]);
}

export function requireNoSavingsEarmarks(amounts?: string) {
  if (netSavedAmount(amounts) !== "0") throw new RequestError("wallet-savings-earmarked", 409);
}

export async function checkWalletEarmarks(db: D1Database, workspaceId: string, id: string) {
  const wallet = await db.prepare(`SELECT ${walletEarmarkAmounts()} AS amounts FROM wallets w WHERE w.workspace_id = ? AND w.id = ?`)
    .bind(workspaceId, id).first<{ amounts: string }>();
  requireNoSavingsEarmarks(wallet?.amounts);
}
