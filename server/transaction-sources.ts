import type { Category, Currency, Expense, ExpenseVoid } from "../shared/expenses.ts";
import type { Income } from "../shared/income.ts";
import { usdEquivalent } from "../shared/money.ts";

export type ExpenseRow = {
  id: string;
  createdAt: string;
  revision: number;
  category: Category;
  recorderId: string;
  recorderName: string;
  recorderNameAr: string;
  billingFrom: string | null;
  billingThrough: string | null;
  note: string | null;
  paymentId: string;
  payerId: string;
  payerName: string;
  payerNameAr: string;
  paidOn: string;
  originalAmount: string;
  currency: Currency;
  rate: string | null;
  voided: string | null;
  walletId: string | null;
  walletName: string | null;
  includedInOpeningBalance: number;
};

export const expenseDetails = `
  SELECT e.id, e.created_at AS createdAt, e.revision, e.category, e.note, e.billing_from AS billingFrom, e.billing_through AS billingThrough,
    r.id AS recorderId, r.name AS recorderName, r.name_ar AS recorderNameAr,
    p.id AS paymentId, p.paid_on AS paidOn, p.original_amount AS originalAmount, p.currency, p.rate,
    p.wallet_id AS walletId, w.name AS walletName, p.included_in_opening_balance AS includedInOpeningBalance,
    a.id AS payerId, a.name AS payerName, a.name_ar AS payerNameAr,
    CASE WHEN v.expense_id IS NOT NULL THEN json_object(
      'voidedBy', json_object('id', m.id, 'name', m.name, 'nameAr', m.name_ar),
      'voidedAt', v.voided_at, 'reason', v.reason
    ) END AS voided
  FROM expenses e
  JOIN payments p ON p.expense_id = e.id
  JOIN household_members r ON r.id = e.recorder_id
  JOIN household_members a ON a.id = p.payer_id
  LEFT JOIN expense_voids v ON v.expense_id = e.id
  LEFT JOIN household_members m ON m.id = v.voided_by
  LEFT JOIN wallets w ON w.id = p.wallet_id AND w.workspace_id = e.household_id`;

export function asExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    revision: row.revision,
    category: row.category,
    recorder: { id: row.recorderId, name: row.recorderName, nameAr: row.recorderNameAr },
    billingMonths: row.billingFrom && row.billingThrough ? { from: row.billingFrom, through: row.billingThrough } : null,
    note: row.note,
    voided: row.voided ? JSON.parse(row.voided) as ExpenseVoid : null,
    payment: {
      id: row.paymentId,
      payer: { id: row.payerId, name: row.payerName, nameAr: row.payerNameAr },
      paidOn: row.paidOn,
      originalAmount: row.originalAmount,
      currency: row.currency,
      rate: row.rate,
      usdEquivalent: usdEquivalent(row.originalAmount, row.rate),
      ...(row.walletId && row.walletName !== null && { wallet: { id: row.walletId, name: row.walletName, includedInOpeningBalance: row.includedInOpeningBalance === 1 } }),
    },
  };
}

export type IncomeRow = Omit<Income, "recorder" | "usdEquivalent" | "wallet"> & {
  createdAt: string;
  revision: number;
  recorderId: string;
  recorderName: string;
  recorderNameAr: string;
  walletId: string | null;
  walletName: string | null;
  includedInOpeningBalance: number;
};

export const incomeDetails = `SELECT i.id, i.created_at AS createdAt, i.category, i.original_amount AS originalAmount, i.currency, i.received_on AS receivedOn, i.note, i.rate, i.revision,
  m.id AS recorderId, m.name AS recorderName, m.name_ar AS recorderNameAr,
  i.wallet_id AS walletId, w.name AS walletName, i.included_in_opening_balance AS includedInOpeningBalance
  FROM income i JOIN household_members m ON m.id = i.recorder_id
  LEFT JOIN wallets w ON w.id = i.wallet_id AND w.workspace_id = i.household_id`;

export function withUsdEquivalent(entry: Omit<Income, "usdEquivalent">): Income {
  return { ...entry, usdEquivalent: usdEquivalent(entry.originalAmount, entry.rate) };
}

export function asIncome({ recorderId, recorderName, recorderNameAr, createdAt, revision, walletId, walletName, includedInOpeningBalance, ...entry }: IncomeRow): Income {
  return withUsdEquivalent({ ...entry, recorder: { id: recorderId, name: recorderName, nameAr: recorderNameAr },
    ...(walletId && walletName !== null && { wallet: { id: walletId, name: walletName, includedInOpeningBalance: includedInOpeningBalance === 1 } }) });
}
// Resolve previous Wallet links by their stable ID while retaining their historical inclusion flag.
export const correctionValuesWithCurrentWalletName = `COALESCE((
  SELECT json_set(c.previous_values, '$.wallet.name', w.name) FROM (
    SELECT id, workspace_id, name FROM wallets UNION ALL SELECT id, workspace_id, name FROM deleted_wallet_names
  ) w
  WHERE w.id = json_extract(c.previous_values, '$.wallet.id') AND w.workspace_id = ?
), c.previous_values)`;
