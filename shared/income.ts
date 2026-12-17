import type { Member } from "./expenses.ts";

export const incomePath = "/api/income";
export const incomeNoteMaxLength = 300;

export type Income = {
  id: string;
  originalAmount: string;
  currency: "USD";
  receivedOn: string;
  note: string | null;
  recorder: Member;
  rate: null;
};

export type IncomeInput = {
  amount: string;
  currency: "USD";
  receivedOn: string;
  note?: string;
};
