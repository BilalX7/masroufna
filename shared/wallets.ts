import type { Currency } from "./expenses.ts";
import { parseOpeningBalance, sumPayments } from "./money.ts";
import type { Income } from "./income.ts";

export const walletsPath = "/api/wallets";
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

export type Wallet = WalletInput & { id: string; openingDate: string; balance: string; archived: boolean; income?: Income[] };

export type WalletLink = { id: string; name: string; includedInOpeningBalance: boolean };
export type WalletAssignment = { walletId?: string; includedInOpeningBalance?: boolean };
export type ProjectedWalletBalance = { id: string; name: string; currency: Currency; balance: string };

export type WalletOverview = {
  trackingActive: boolean;
  wallets: Wallet[];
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
