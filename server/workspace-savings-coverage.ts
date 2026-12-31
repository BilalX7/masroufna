import { formatNativeMinorUnits, nativeMinorUnits } from "../shared/money.ts";
import type { SavingsShortfall } from "../shared/savings-goals.ts";
import { netSavedAmount, walletEarmarkAmounts, walletHasSavingsHistory } from "./savings-earmarks.ts";
import { walletFromRow, walletMovementGuard, walletMovementValues, walletProjection, type WalletRow } from "./wallet-balances.ts";
import { activeWorkspaceMember, type Membership } from "./workspace-memberships.ts";

export type FundingWallet = WalletRow & { earmarked: string };

export const fundingWalletSnapshot = `w.revision = ? AND ${walletMovementGuard} AND ${walletEarmarkAmounts()} = ?`;
export const fundingWalletValues = (wallet: FundingWallet) => [wallet.revision, ...walletMovementValues(wallet), wallet.earmarked];

export function fundingWalletsQuery(db: D1Database, actor: Membership, { walletId, withSavingsHistory = false }: {
  walletId?: string; withSavingsHistory?: boolean;
} = {}) {
  return db.prepare(`SELECT ${walletProjection}, ${walletEarmarkAmounts()} AS earmarked FROM wallets w
    JOIN workspaces ws ON ws.id = w.workspace_id WHERE w.workspace_id = ? AND ws.wallet_tracking_active = 1 AND w.archived = 0
    AND EXISTS (${activeWorkspaceMember}) ${walletId ? "AND w.id = ?" : ""}
    ${withSavingsHistory ? `AND ${walletHasSavingsHistory}` : ""} ORDER BY w.name_key, w.id`)
    .bind(actor.workspaceId, actor.workspaceId, actor.id, ...(walletId ? [walletId] : []));
}

export function walletSavingsCoverage(wallet: FundingWallet): { available: bigint; shortfall?: SavingsShortfall } {
  const balance = nativeMinorUnits(walletFromRow(wallet).balance);
  const earmarked = nativeMinorUnits(netSavedAmount(wallet.earmarked));
  const remaining = balance - earmarked;
  return {
    available: remaining > 0n ? remaining : 0n,
    ...(earmarked > 0n && remaining < 0n && {
      shortfall: { wallet: { id: wallet.id, name: wallet.name }, currency: wallet.currency, amount: formatNativeMinorUnits(-remaining) },
    }),
  };
}
