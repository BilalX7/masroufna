import type { Currency, Member } from "./expenses.ts";
import type { ProjectedWalletBalance, WalletEffect } from "./wallets.ts";

export const transfersPath = "/api/transfers";
export const exchangesPath = "/api/exchanges";
export type WalletMovementKind = "transfer" | "exchange";

export type TransferInput = {
  fromWalletId: string;
  toWalletId: string;
  amount: string;
  receivedAmount?: string;
  sentCurrency?: Currency;
  receivedCurrency?: Currency;
  effectiveDate: string;
  afterOpeningCounts?: boolean;
  note: string | null;
  confirmedBalances?: ProjectedWalletBalance[];
};

type TransferWallet = { id: string; name: string };

export type TransferValues = {
  from: TransferWallet;
  to: TransferWallet;
  currency: Currency;
  originalAmount: string;
  effectiveDate: string;
  note: string | null;
  exchange?: { receivedAmount: string; receivedCurrency: Currency; effectiveRate: string };
};

export type Transfer = TransferValues & { id: string; revision: number; createdAt: string; recorder: Member };
export type TransferCorrection = {
  id: string; correctedBy: Member; correctedAt: string; previous: TransferValues;
};
export type TransferDetails = Transfer & { corrections: TransferCorrection[] };

export function transferEffects(transfer?: {
  from: Pick<TransferWallet, "id">; to: Pick<TransferWallet, "id">; originalAmount: string; exchange?: { receivedAmount: string };
}): WalletEffect[] {
  return transfer ? [{ id: transfer.from.id, amount: `-${transfer.originalAmount}` },
    { id: transfer.to.id, amount: transfer.exchange?.receivedAmount ?? transfer.originalAmount }] : [];
}
