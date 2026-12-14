/**
 * Typed mock services. Every screen reads data only through these functions,
 * so a real API can replace the bodies without touching the UI.
 */
import { SEED_DEBTS, SEED_EXPENSES, SEED_GOALS, NOTE_AR } from "./mock";
import type { Debt, Expense, ExpenseInput, Goal, ReceiptExtraction } from "./types";
import { TODAY } from "@/lib/dates";

const delay = (ms = 350) => new Promise((r) => setTimeout(r, ms));
let expenses: Expense[] = [...SEED_EXPENSES];
let goals: Goal[] = [...SEED_GOALS];
let debts: Debt[] = [...SEED_DEBTS];
let seq = 1000;

export const expenseService = {
  async list(): Promise<Expense[]> { await delay(); return expenses; },
  async create(input: ExpenseInput): Promise<Expense> {
    await delay(500);
    const e: Expense = { ...input, id: `e${++seq}`, status: "paid" };
    expenses = [e, ...expenses].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return e;
  },
  async update(id: string, patch: Partial<ExpenseInput>): Promise<Expense> {
    await delay(400);
    let updated: Expense | undefined;
    expenses = expenses.map((e) => (e.id === id ? (updated = { ...e, ...patch }) : e));
    if (patch.note !== undefined) delete NOTE_AR[id];
    if (!updated) throw new Error("Expense not found");
    return updated;
  },
  async void(id: string): Promise<void> {
    await delay(300);
    expenses = expenses.map((e) => (e.id === id ? { ...e, status: "voided" } : e));
  },
};

export const noteFor = (e: Expense, lang: "ar" | "en") => (lang === "ar" ? NOTE_AR[e.id] ?? e.note : e.note);

export const goalService = {
  async list(): Promise<Goal[]> { await delay(); return goals; },
  async save(g: Omit<Goal, "id"> & { id?: string }): Promise<Goal> {
    await delay(400);
    if (g.id) { const id = g.id; goals = goals.map((x) => (x.id === id ? { ...g, id } : x)); return { ...g, id }; }
    const created = { ...g, id: `g${++seq}` };
    goals = [...goals, created];
    return created;
  },
};

export const debtService = {
  async list(): Promise<Debt[]> { await delay(); return debts; },
  async addPayment(id: string, usd: number): Promise<void> {
    await delay(400);
    debts = debts.map((d) => (d.id === id ? { ...d, paidUsd: Math.min(d.totalUsd, d.paidUsd + usd) } : d));
  },
  async create(d: Omit<Debt, "id">): Promise<void> { await delay(400); debts = [...debts, { ...d, id: `d${++seq}` }]; },
};

export const receiptService = {
  /** Simulated AI extraction of a receipt photo. */
  async extract(fileName: string): Promise<ReceiptExtraction> {
    await delay(1800);
    const lower = fileName.toLowerCase();
    const isFuel = lower.includes("fuel") || lower.includes("total") || lower.includes("gas");
    return isFuel
      ? { merchant: "TotalEnergies Achrafieh", usd: 38.9, lbp: 3_500_000, currency: "LBP", date: TODAY, categoryId: "fuel", confidence: 0.91 }
      : { merchant: "Spinneys Achrafieh", usd: 86.4, lbp: 7_776_000, currency: "USD", date: TODAY, categoryId: "groceries", confidence: 0.94 };
  },
};
