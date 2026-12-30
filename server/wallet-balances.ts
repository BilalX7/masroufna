import type { Income } from "../shared/income.ts";
import { compareAmounts, sumNativeAmounts } from "../shared/money.ts";
import { balanceAfterEffects, currentWalletEffects, requiresWalletAssignment, isHistoricalWalletMovement,
  type ProjectedWalletBalance, type Wallet, type WalletLink, type WalletEffect } from "../shared/wallets.ts";
import { netSavedAmount } from "./savings-earmarks.ts";
import { RequestError } from "./request-error.ts";

const applicableIncome = `(SELECT json_group_array(original_amount) FROM (
  SELECT original_amount FROM income WHERE wallet_id = w.id AND household_id = w.workspace_id
    AND included_in_opening_balance = 0 ORDER BY id))`;
const applicablePayments = `(SELECT json_group_array(original_amount) FROM (
  SELECT p.original_amount FROM payments p JOIN expenses e ON e.id = p.expense_id
  WHERE p.wallet_id = w.id AND e.household_id = w.workspace_id AND p.included_in_opening_balance = 0
    AND NOT EXISTS (SELECT 1 FROM expense_voids v WHERE v.expense_id = e.id) ORDER BY p.id))`;
const applicableTransfers = `(SELECT json_group_array(amount) FROM (
  SELECT id, '-' || original_amount AS amount FROM wallet_transfers WHERE from_wallet_id = w.id AND workspace_id = w.workspace_id
  UNION ALL
  SELECT id, COALESCE(received_amount, original_amount) AS amount FROM wallet_transfers WHERE to_wallet_id = w.id AND workspace_id = w.workspace_id
  ORDER BY id))`;
const applicableAdjustments = `(SELECT json_group_array(original_amount) FROM (
  SELECT original_amount FROM wallet_adjustments WHERE wallet_id = w.id AND workspace_id = w.workspace_id ORDER BY id))`;
export const walletMovementGuard = `${applicableIncome} = ? AND ${applicablePayments} = ? AND ${applicableTransfers} = ? AND ${applicableAdjustments} = ?`;
export function walletMovementValues(row: WalletRow) {
  return [row.applicableIncome, row.applicablePayments, row.applicableTransfers, row.applicableAdjustments];
}

export const walletHasFinancialReferences = `(EXISTS (SELECT 1 FROM income WHERE wallet_id = w.id)
  OR EXISTS (SELECT 1 FROM payments WHERE wallet_id = w.id)
  OR EXISTS (SELECT 1 FROM income_corrections c WHERE json_extract(c.previous_values, '$.wallet.id') = w.id)
  OR EXISTS (SELECT 1 FROM expense_corrections c WHERE json_extract(c.previous_values, '$.wallet.id') = w.id)
  OR EXISTS (SELECT 1 FROM wallet_transfers WHERE from_wallet_id = w.id)
  OR EXISTS (SELECT 1 FROM wallet_transfers WHERE to_wallet_id = w.id)
  OR EXISTS (SELECT 1 FROM wallet_adjustments WHERE wallet_id = w.id)
  OR EXISTS (SELECT 1 FROM transfer_corrections c WHERE json_extract(c.previous_values, '$.fromWalletId') = w.id)
  OR EXISTS (SELECT 1 FROM transfer_corrections c WHERE json_extract(c.previous_values, '$.toWalletId') = w.id))`;

export const walletProjection = `w.id, w.name, w.currency, w.type, w.opening_balance AS openingBalance,
  w.opening_date AS openingDate, w.is_default AS isDefault, w.archived, w.revision,
  ${applicableIncome} AS applicableIncome, ${applicablePayments} AS applicablePayments, ${applicableTransfers} AS applicableTransfers,
  ${applicableAdjustments} AS applicableAdjustments`;

export type WalletRow = Omit<Wallet, "balance" | "isDefault" | "archived" | "hasFinancialReferences" | "hasSavingsEarmarks" | "hasSavingsHistory" | "income" | "expenses" | "transfers" | "adjustments" | "openingBalanceCorrections"> & {
  isDefault: number; archived: number; hasFinancialReferences?: number; savingsAmounts?: string; hasSavingsHistory?: number; applicableIncome: string; applicablePayments: string;
  applicableTransfers: string; applicableAdjustments: string;
};

export function walletFromRow({ savingsAmounts, hasSavingsHistory, applicableIncome, applicablePayments, applicableTransfers, applicableAdjustments, ...row }: WalletRow): Wallet {
  return { ...row, balance: sumNativeAmounts([row.openingBalance, ...JSON.parse(applicableIncome) as string[],
    ...(JSON.parse(applicablePayments) as string[]).map(amount => `-${amount}`), ...JSON.parse(applicableTransfers) as string[],
    ...JSON.parse(applicableAdjustments) as string[]]),
    isDefault: row.isDefault === 1, archived: row.archived === 1, hasFinancialReferences: row.hasFinancialReferences === 1,
    ...(netSavedAmount(savingsAmounts) !== "0" && { hasSavingsEarmarks: true }),
    ...(hasSavingsHistory === 1 && { hasSavingsHistory: true }) };
}

export class NegativeWalletBalance extends RequestError {
  readonly balances: ProjectedWalletBalance[];
  constructor(balances: ProjectedWalletBalance[]) {
    super("wallet-negative-balance", 409);
    this.balances = balances;
  }
}

export function requireBalanceConfirmation(warnings: ProjectedWalletBalance[], confirmed: unknown) {
  if (warnings.length && (!Array.isArray(confirmed) || confirmed.length !== warnings.length ||
    !warnings.every(warning => confirmed.some(value => value && value.id === warning.id && value.name === warning.name &&
      value.currency === warning.currency && value.balance === warning.balance)))) throw new NegativeWalletBalance(warnings);
}

type IncomeImpact = Pick<Income, "wallet" | "originalAmount" | "currency" | "receivedOn">;
type MovementImpact = import("../shared/wallets.ts").WalletMovementContext & { signedAmount: string };

export function reviewIncomeWallets(db: D1Database, workspaceId: string, input: unknown, current?: IncomeImpact, next?: IncomeImpact) {
  const impact = (entry?: IncomeImpact) => entry && ({ ...entry, effectiveDate: entry.receivedOn, signedAmount: entry.originalAmount });
  return reviewMovementWallets(db, workspaceId, input, impact(current), impact(next));
}

export async function loadWalletsForMovement(db: D1Database, workspaceId: string) {
  const [workspaceResult, walletResult] = await db.batch([
    db.prepare("SELECT wallet_tracking_active AS active FROM workspaces WHERE id = ?").bind(workspaceId),
    db.prepare(`SELECT ${walletProjection} FROM wallets w WHERE w.workspace_id = ? ORDER BY w.id`).bind(workspaceId),
  ]);
  const active = (workspaceResult.results[0] as { active: number } | undefined)?.active === 1;
  return { active, rows: walletResult.results as WalletRow[] };
}

export async function reviewMovementWallets(db: D1Database, workspaceId: string, input: unknown, current?: MovementImpact, next?: MovementImpact) {
  const { active, rows } = await loadWalletsForMovement(db, workspaceId);
  const submitted = input as Record<string, unknown>;
  if (submitted.includedInOpeningBalance !== undefined && typeof submitted.includedInOpeningBalance !== "boolean") {
    throw new RequestError("wallet-opening-inclusion");
  }
  let link: WalletLink | undefined;
  if (next && active) {
    const needsAssignment = requiresWalletAssignment(current, next.currency, next.effectiveDate);
    if (needsAssignment) {
      const id = submitted.walletId ?? (current?.currency === next.currency ? current.wallet?.id : undefined);
      if (typeof id !== "string" || !id) throw new RequestError("wallet-required");
      const wallet = rows.find(row => row.id === id);
      if (!wallet || wallet.currency !== next.currency || (wallet.archived && current?.wallet?.id !== id)) {
        throw new RequestError("wallet-unavailable", 409);
      }
      const sameAssignment = current?.wallet?.id === id && current.effectiveDate === next.effectiveDate && current.currency === next.currency;
      const included = submitted.includedInOpeningBalance ?? (sameAssignment ? current?.wallet?.includedInOpeningBalance : undefined);
      if (next.effectiveDate === wallet.openingDate && typeof included !== "boolean") throw new RequestError("wallet-opening-inclusion");
      link = { id, name: wallet.name, includedInOpeningBalance: isHistoricalWalletMovement(next.effectiveDate, wallet.openingDate, included === true) };
    } else if (submitted.walletId !== undefined) {
      throw new RequestError("wallet-required");
    }
  } else if (next && submitted.walletId !== undefined) {
    throw new RequestError("wallet-tracking-inactive", 409);
  }

  const affected = rows.filter(row => row.id === current?.wallet?.id || row.id === link?.id);
  return { link, ...reviewWalletEffects(db, workspaceId, active, affected,
    currentWalletEffects(current), currentWalletEffects(next && { ...next, wallet: link }), submitted.confirmedBalances) };
}

export function reviewWalletEffects(db: D1Database, workspaceId: string, active: boolean, affected: WalletRow[],
  before: WalletEffect[], after: WalletEffect[], confirmedBalances: unknown) {
  const projected = affected.map(row => {
    const wallet = walletFromRow(row);
    const balance = balanceAfterEffects(wallet, before, after);
    return { wallet, balance };
  });
  const worsensNegative = projected.some(({ wallet, balance }) => compareAmounts(balance, "0") < 0 && compareAmounts(balance, wallet.balance) < 0);
  const warnings = worsensNegative ? projected.map(({ wallet, balance }) => ({ id: wallet.id, name: wallet.name, currency: wallet.currency, balance })) : [];
  requireBalanceConfirmation(warnings, confirmedBalances);

  // Guard the reviewed tracking state and exact native amounts within the mutation itself.
  const guard = `EXISTS (SELECT 1 FROM workspaces WHERE id = ? AND wallet_tracking_active = ?)
    ${affected.map(() => `AND EXISTS (SELECT 1 FROM wallets w WHERE w.id = ? AND w.workspace_id = ?
      AND w.currency = ? AND w.archived = ? AND w.opening_balance = ? AND w.opening_date = ? AND w.name = ? AND ${walletMovementGuard})`).join(" ")}`;
  const values = [workspaceId, Number(active), ...affected.flatMap(row => [
    row.id, workspaceId, row.currency, row.archived, row.openingBalance, row.openingDate, row.name, ...walletMovementValues(row),
  ])];
  const restoreIds = projected.filter(({ wallet, balance }) => wallet.archived && compareAmounts(balance, "0") !== 0).map(({ wallet }) => wallet.id);
  const restore = restoreIds.length ? db.prepare(`UPDATE wallets SET archived = 0, revision = revision + 1
    WHERE workspace_id = ? AND id IN (${restoreIds.map(() => "?").join(",")}) AND changes() = 1`).bind(workspaceId, ...restoreIds) : null;
  const restoredWallets = affected.filter(wallet => restoreIds.includes(wallet.id)).map(wallet => wallet.name);
  return { guard, values, restore, restoredWallets };
}
