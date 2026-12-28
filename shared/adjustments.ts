import type { Currency, Member } from "./expenses.ts";
import { sumNativeAmounts } from "./money.ts";
import type { ProjectedWalletBalance, WalletEffect } from "./wallets.ts";

export const adjustmentsPath = "/api/adjustments";

export type AdjustmentCount = { countedAmount: string; reason: string };
export type AdjustmentPreview = { balance: string; currency: Currency; date: string };
export type AdjustmentInput = AdjustmentCount & {
  walletId: string;
  currency: Currency;
  reviewedBalance: string;
  reviewedOn: string;
};

export type AdjustmentCorrectionInput = AdjustmentCount & {
  revision: number;
  confirmedBalances?: ProjectedWalletBalance[];
};

export type AdjustmentValues = AdjustmentCount & {
  wallet: { id: string; name: string };
  currency: Currency;
  effectiveDate: string;
  priorBalance: string;
  originalAmount: string;
};

export type Adjustment = AdjustmentValues & { id: string; revision: number; createdAt: string; recorder: Member };
export type AdjustmentCorrection = { id: string; correctedBy: Member; correctedAt: string; previous: AdjustmentValues };
export type AdjustmentDetails = Adjustment & { corrections: AdjustmentCorrection[] };

export function adjustmentDifference(countedAmount: string, priorBalance: string) {
  const reversed = priorBalance.startsWith("-") ? priorBalance.slice(1) : `-${priorBalance}`;
  return sumNativeAmounts([countedAmount, reversed]);
}

export function adjustmentEffects(entry?: AdjustmentValues): WalletEffect[] {
  return entry ? [{ id: entry.wallet.id, amount: entry.originalAmount }] : [];
}
