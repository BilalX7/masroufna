import type { CorrectionInput, Expense, ExpenseDetails, ExpenseHistoryPage, ExpenseInput, MonthReview, Session, VoidInput } from "../shared/expenses.ts";

export class ApiError extends Error {
  constructor(readonly code: unknown) { super("The request did not succeed."); }
}

export const failureCode = (error: unknown) => error instanceof ApiError ? error.code : "unavailable";
export const hostedSessionExpired = "masroufna-session-expired";

async function request<T>(path: string, body?: object, method: "POST" | "PATCH" = "POST"): Promise<T> {
  const headers = new Headers({ Accept: "application/json", "X-Requested-With": "XMLHttpRequest" });
  if (body !== undefined) headers.set("Content-Type", "application/json");
  const response = await fetch(path, { headers, method: body === undefined ? "GET" : method, body: JSON.stringify(body) });
  if (response.status === 401) {
    if (!import.meta.env.DEV) window.dispatchEvent(new Event(hostedSessionExpired));
    throw new ApiError("sign-in");
  }
  const data = response.headers.get("Content-Type")?.includes("application/json") ? await response.json() : null;
  if (!response.ok) {
    throw new ApiError(data && typeof data === "object" && "error" in data ? data.error : response.status === 403 ? "forbidden" : "unavailable");
  }
  if (data === null) throw new ApiError("unavailable");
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
  expenseHistory: (after: string | null) => request<ExpenseHistoryPage>(after === null
    ? "/api/expenses/history" : `/api/expenses/history?after=${encodeURIComponent(after)}`),
};
