import type { CorrectionInput, Expense, ExpenseDetails, ExpenseHistoryFilters, ExpenseHistoryPage, ExpenseInput, MonthReview, Session, SignedInSession } from "../shared/expenses.ts";
import { pilotAcceptancePath } from "../shared/pilot-invitations.ts";
import { membersPath, workspaceAcceptancePath, workspaceInvitationsPath, type CreatedWorkspaceInvitation, type InvitedRole, type WorkspaceMembers } from "../shared/workspace-invitations.ts";

export class ApiError extends Error {
  constructor(readonly code: unknown) { super("The request did not succeed."); }
}

export const failureCode = (error: unknown) => error instanceof ApiError ? error.code : "unavailable";
export const hostedSessionExpired = "masroufna-session-expired";

async function request<T>(path: string, body?: object, method: "POST" | "PATCH" | "DELETE" = "POST", signal?: AbortSignal): Promise<T> {
  const binary = body instanceof Blob;
  const headers = new Headers({ Accept: "application/json", "X-Requested-With": "XMLHttpRequest" });
  if (body !== undefined) headers.set("Content-Type", binary ? body.type : "application/json");
  const response = await fetch(path, { headers, method: body === undefined ? "GET" : method, body: binary ? body : JSON.stringify(body), signal });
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
  acceptPilotInvitation: (token: string) => request<SignedInSession>(pilotAcceptancePath, { token }),
  acceptWorkspaceInvitation: (token: string) => request<SignedInSession>(workspaceAcceptancePath, { token }),
  members: (signal: AbortSignal) => request<WorkspaceMembers>(membersPath, undefined, undefined, signal),
  createWorkspaceInvitation: (email: string, role: InvitedRole) => request<CreatedWorkspaceInvitation>(workspaceInvitationsPath, { email, role }),
  withdrawWorkspaceInvitation: (id: string) => request<{ withdrawn: true }>(`${workspaceInvitationsPath}/${encodeURIComponent(id)}`, {}, "DELETE"),
  record: (expense: ExpenseInput) => request<Expense>("/api/expenses", expense),
  lookup: (id: string) => request<ExpenseDetails>(`/api/expenses/${encodeURIComponent(id)}`),
  correct: (id: string, correction: CorrectionInput) => request<Expense>(`/api/expenses/${encodeURIComponent(id)}`, correction, "PATCH"),
  deleteExpense: (id: string, revision: number) => request<{ deleted: true }>(`/api/expenses/${encodeURIComponent(id)}`, { revision }, "DELETE"),
  reviewMonth: (month: string) => request<MonthReview>(`/api/expenses?month=${encodeURIComponent(month)}`),
  expenseHistory: (after: string | null, filters: ExpenseHistoryFilters, signal: AbortSignal) => {
    const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value.trim()));
    if (after) params.set("after", after);
    return request<ExpenseHistoryPage>(`/api/expenses/history?${params}`, undefined, undefined, signal);
  },
  transcribeExpense: (clip: Blob, signal: AbortSignal) => request<{ transcript: string }>("/api/expenses/transcription", clip, "POST", signal),
};
