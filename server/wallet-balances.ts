import type { Income } from "../shared/income.ts";
import { compareAmounts, sumNativeAmounts } from "../shared/money.ts";
import type { ProjectedWalletBalance, Wallet, WalletLink } from "../shared/wallets.ts";
import { RequestError } from "./request-error.ts";

const applicableIncome = `(SELECT json_group_array(original_amount) FROM (
  SELECT original_amount FROM income WHERE wallet_id = w.id AND household_id = w.workspace_id
    AND included_in_opening_balance = 0 ORDER BY id))`;

export const walletProjection = `w.id, w.name, w.currency, w.type, w.opening_balance AS openingBalance,
  w.opening_date AS openingDate, w.is_default AS isDefault, w.archived, ${applicableIncome} AS applicableIncome`;

export type WalletRow = Omit<Wallet, "balance" | "isDefault" | "archived" | "income"> & {
  isDefault: number; archived: number; applicableIncome: string;
};

export function walletFromRow({ applicableIncome, ...row }: WalletRow): Wallet {
  return { ...row, balance: sumNativeAmounts([row.openingBalance, ...JSON.parse(applicableIncome) as string[]]),
    isDefault: row.isDefault === 1, archived: row.archived === 1 };
}

export class NegativeWalletBalance extends RequestError {
  readonly balances: ProjectedWalletBalance[];
  constructor(balances: ProjectedWalletBalance[]) {
    super("wallet-negative-balance", 409);
    this.balances = balances;
  }
}

type IncomeImpact = Pick<Income, "wallet" | "originalAmount" | "currency" | "receivedOn">;

export async function reviewIncomeWallets(db: D1Database, workspaceId: string, input: unknown, current?: IncomeImpact, next?: IncomeImpact) {
  const [workspaceResult, walletResult] = await db.batch([
    db.prepare("SELECT wallet_tracking_active AS active FROM workspaces WHERE id = ?").bind(workspaceId),
    db.prepare(`SELECT ${walletProjection} FROM wallets w WHERE w.workspace_id = ? ORDER BY w.id`).bind(workspaceId),
  ]);
  const active = (workspaceResult.results[0] as { active: number } | undefined)?.active === 1;
  const rows = walletResult.results as WalletRow[];
  const submitted = input as Record<string, unknown>;
  if (submitted.includedInOpeningBalance !== undefined && typeof submitted.includedInOpeningBalance !== "boolean") {
    throw new RequestError("wallet-opening-inclusion");
  }
  let link: WalletLink | undefined;
  if (next && active) {
    const needsAssignment = !current || current.wallet || current.currency !== next.currency || current.receivedOn !== next.receivedOn;
    if (needsAssignment) {
      const id = submitted.walletId ?? (current?.currency === next.currency ? current.wallet?.id : undefined);
      if (typeof id !== "string" || !id) throw new RequestError("wallet-required");
      const wallet = rows.find(row => row.id === id);
      if (!wallet || wallet.currency !== next.currency || (wallet.archived && current?.wallet?.id !== id)) {
        throw new RequestError("wallet-unavailable", 409);
      }
      const sameAssignment = current?.wallet?.id === id && current.receivedOn === next.receivedOn && current.currency === next.currency;
      const included = submitted.includedInOpeningBalance ?? (sameAssignment ? current?.wallet?.includedInOpeningBalance : undefined);
      if (next.receivedOn === wallet.openingDate && typeof included !== "boolean") throw new RequestError("wallet-opening-inclusion");
      link = { id, name: wallet.name, includedInOpeningBalance: next.receivedOn < wallet.openingDate || (next.receivedOn === wallet.openingDate && included === true) };
    } else if (submitted.walletId !== undefined) {
      throw new RequestError("wallet-required");
    }
  } else if (next && submitted.walletId !== undefined) {
    throw new RequestError("wallet-tracking-inactive", 409);
  }

  const affected = rows.filter(row => row.id === current?.wallet?.id || row.id === link?.id);
  const projected = affected.map(row => {
    const wallet = walletFromRow(row);
    const release = current?.wallet?.id === row.id && !current.wallet.includedInOpeningBalance ? `-${current.originalAmount}` : "0";
    const apply = next && link?.id === row.id && !link.includedInOpeningBalance ? next.originalAmount : "0";
    const balance = sumNativeAmounts([wallet.balance, release, apply]);
    return { wallet, balance };
  });
  const worsensNegative = projected.some(({ wallet, balance }) => compareAmounts(balance, "0") < 0 && compareAmounts(balance, wallet.balance) < 0);
  const warnings = worsensNegative ? projected.map(({ wallet, balance }) => ({ id: wallet.id, name: wallet.name, currency: wallet.currency, balance })) : [];
  const confirmed = submitted.confirmedBalances;
  if (warnings.length && (!Array.isArray(confirmed) || confirmed.length !== warnings.length ||
    !warnings.every(warning => confirmed.some(value => value && value.id === warning.id && value.name === warning.name &&
      value.currency === warning.currency && value.balance === warning.balance)))) throw new NegativeWalletBalance(warnings);

  // Guard the reviewed tracking state and exact native amounts within the mutation itself.
  const guard = `EXISTS (SELECT 1 FROM workspaces WHERE id = ? AND wallet_tracking_active = ?)
    ${affected.map(() => `AND EXISTS (SELECT 1 FROM wallets w WHERE w.id = ? AND w.workspace_id = ?
      AND w.currency = ? AND w.archived = ? AND w.opening_balance = ? AND w.opening_date = ? AND ${applicableIncome} = ?)`).join(" ")}`;
  const values = [workspaceId, Number(active), ...affected.flatMap(row => [
    row.id, workspaceId, row.currency, row.archived, row.openingBalance, row.openingDate, row.applicableIncome,
  ])];
  const restoreIds = projected.filter(({ wallet, balance }) => wallet.archived && compareAmounts(balance, "0") !== 0).map(({ wallet }) => wallet.id);
  const restore = restoreIds.length ? db.prepare(`UPDATE wallets SET archived = 0 WHERE workspace_id = ? AND id IN (${restoreIds.map(() => "?").join(",")}) AND changes() = 1`).bind(workspaceId, ...restoreIds) : null;
  const restoredWallets = affected.filter(wallet => restoreIds.includes(wallet.id)).map(wallet => wallet.name);
  return { link, guard, values, restore, restoredWallets };
}
