import type { Currency, Expense, Member } from "./expenses.ts";
import { parseOpeningBalance, sumNativeAmounts, sumPayments } from "./money.ts";
import type { Income } from "./income.ts";
import { exchangesPath, transfersPath, type Transfer } from "./transfers.ts";
import { adjustmentsPath, type Adjustment } from "./adjustments.ts";
import type { TransactionKind } from "./transactions.ts";

export const walletsPath = "/api/wallets";
export function walletMovementPath(path: string) {
  return [transfersPath, exchangesPath, adjustmentsPath].find(base => path === base || path.startsWith(`${base}/`));
}

export const walletTypes = ["cash", "bank", "electronic", "other"] as const;
export type WalletType = typeof walletTypes[number];
export const walletNameMaxLength = 100;

export type WalletInput = {
  name: string;
  currency: Currency;
  type: WalletType;
  openingBalance: string;
  isDefault: boolean;
};

export type OpeningBalanceCorrection = {
  id: string; correctedBy: Member; correctedAt: string; reason: string;
  previousCurrency: Currency; previousBalance: string; currency: Currency; balance: string;
};

export type Wallet = WalletInput & {
  id: string; openingDate: string; balance: string; archived: boolean; revision: number; hasFinancialReferences: boolean; hasSavingsEarmarks?: true; hasSavingsHistory?: true;
  income?: Income[]; expenses?: Expense[]; transfers?: Transfer[]; adjustments?: Adjustment[]; openingBalanceCorrections?: OpeningBalanceCorrection[];
};

export const walletCorrectionReasonMaxLength = 500;
export type WalletEditInput = WalletInput & {
  revision: number; reason?: string; reviewedCurrency?: boolean; confirmedBalances?: ProjectedWalletBalance[];
};
export type WalletArchiveInput = {
  archived: boolean;
  revision: number;
  replacement?: { id: string; revision: number };
};

export type WalletLink = { id: string; name: string; includedInOpeningBalance: boolean };
export type WalletAssignment = { walletId?: string; includedInOpeningBalance?: boolean };
export type ProjectedWalletBalance = { id: string; name: string; currency: Currency; balance: string };
export type WalletDeletionPreview = {
  wallet: ProjectedWalletBalance;
  reviewToken: string;
  counts: Record<TransactionKind, number>;
  balances: ProjectedWalletBalance[];
  requiresNegativeConfirmation: boolean;
};
export type WalletDeletionResult = { applied: true; restoredWallets?: string[] };
export type WalletMovementContext = { currency: Currency; effectiveDate: string; wallet?: WalletLink };
type WalletImpact = { wallet?: WalletLink; signedAmount: string };
export type WalletEffect = { id: string; amount: string };

export function balanceAfterEffects(wallet: Pick<Wallet, "id" | "balance">, before: WalletEffect[], after: WalletEffect[]) {
  return sumNativeAmounts([
    wallet.balance,
    ...before.filter(effect => effect.id === wallet.id).map(({ amount }) => amount.startsWith("-") ? amount.slice(1) : `-${amount}`),
    ...after.filter(effect => effect.id === wallet.id).map(effect => effect.amount),
  ]);
}

export function currentWalletEffects(impact?: WalletImpact): WalletEffect[] {
  return impact?.wallet && !impact.wallet.includedInOpeningBalance ? [{ id: impact.wallet.id, amount: impact.signedAmount }] : [];
}

export function requiresWalletAssignment(current: WalletMovementContext | undefined, currency: Currency, effectiveDate: string) {
  return !current || Boolean(current.wallet) || current.currency !== currency || current.effectiveDate !== effectiveDate;
}

export function isHistoricalWalletMovement(effectiveDate: string, openingDate: string, alreadyIncluded?: boolean) {
  return effectiveDate < openingDate || (effectiveDate === openingDate && alreadyIncluded === true);
}

export function projectedWalletBalance(wallet: Pick<Wallet, "id" | "balance">, previous?: WalletImpact, next?: WalletImpact) {
  return balanceAfterEffects(wallet, currentWalletEffects(previous), currentWalletEffects(next));
}

export type WalletOverview = {
  trackingActive: boolean;
  wallets: Wallet[];
  archivedWallets?: Wallet[];
  rate: string;
  originalTotals: Record<Currency, string>;
  estimatedValue: string;
};

export type WalletInputError = "wallet-name" | "currency" | "wallet-type" | "wallet-opening-balance" | "request";
export const walletNameKey = (name: string) => name.trim().normalize("NFC").toLowerCase();

export function validateWalletInput(input: unknown): { wallet: WalletInput } | { error: WalletInputError } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { error: "request" };
  const { name, currency, type, openingBalance, isDefault, ...extra } = input as Record<string, unknown>;
  if (Object.keys(extra).length || typeof isDefault !== "boolean") return { error: "request" };
  if (typeof name !== "string" || !name.trim() || name.trim().length > walletNameMaxLength) return { error: "wallet-name" };
  if (currency !== "USD" && currency !== "LBP") return { error: "currency" };
  const walletType = walletTypes.find(value => value === type);
  if (!walletType) return { error: "wallet-type" };
  const balance = parseOpeningBalance(openingBalance);
  if (balance === null) return { error: "wallet-opening-balance" };
  return { wallet: { name: name.trim(), currency, type: walletType, openingBalance: balance, isDefault } };
}

export function sameWalletInput(wallet: WalletInput, input: WalletInput) {
  return wallet.name === input.name && wallet.currency === input.currency && wallet.type === input.type
    && wallet.openingBalance === input.openingBalance && wallet.isDefault === input.isDefault;
}

export function walletTotals(wallets: { currency: Currency; balance: string }[], rate: string) {
  const { originalTotals, convertedTotal } = sumPayments(wallets.map(wallet => ({
    originalAmount: wallet.balance, currency: wallet.currency, rate: wallet.currency === "LBP" ? rate : null,
  })));
  return { originalTotals, estimatedValue: convertedTotal };
}
