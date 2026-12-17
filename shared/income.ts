import type { Currency, Member } from "./expenses.ts";

export const incomePath = "/api/income";
export const incomeNoteMaxLength = 300;
export const suggestedIncomeRate = "90000";

export type Income = {
  id: string;
  originalAmount: string;
  currency: Currency;
  receivedOn: string;
  note: string | null;
  recorder: Member;
  rate: string | null;
};

export type IncomeInput = {
  amount: string;
  receivedOn: string;
  note?: string;
} & ({ currency: "USD"; rate?: never } | { currency: "LBP"; rate: string });
