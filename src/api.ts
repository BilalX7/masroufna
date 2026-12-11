import type { CorrectionInput, Expense, ExpenseDetails, ExpenseInput, MonthReview, Session, VoidInput } from "../shared/expenses.ts";

export class ApiError extends Error {
  constructor(readonly code: unknown) { super("The request did not succeed."); }
}

export const failureCode = (error: unknown) => error instanceof ApiError ? error.code : "unavailable";

async function request<T>(path: string, body?: object, method: "POST" | "PATCH" = "POST"): Promise<T> {
  const response = await fetch(path, body === undefined ? undefined : {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new ApiError(data && typeof data === "object" && "error" in data ? data.error : "request");
  }
  return data as T;
}

export const api = {
  session: () => request<Session>("/api/session"),
  localSignIn: (parentId: string) => request<Session>("/api/local/sign-in", { parentId }),
  signOut: () => request<Session>("/api/local/sign-out", {}),
  record: (expense: ExpenseInput) => request<Expense>("/api/expenses", expense),
  lookup: (id: string) => request<ExpenseDetails>(`/api/expenses/${encodeURIComponent(id)}`),
  correct: (id: string, correction: CorrectionInput) => request<Expense>(`/api/expenses/${encodeURIComponent(id)}`, correction, "PATCH"),
  voidExpense: (id: string, input: VoidInput) => request<Expense>(`/api/expenses/${encodeURIComponent(id)}/void`, input),
  reviewMonth: (month: string) => request<MonthReview>(`/api/expenses?month=${encodeURIComponent(month)}`),
};
