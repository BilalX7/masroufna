import type { CorrectionInput, Expense, ExpenseDetails, ExpenseHistoryFilters, ExpenseHistoryPage, ExpenseInput, MonthReview, Session, SignedInSession } from "../shared/expenses.ts";
import { incomePath, type Income, type IncomeCorrectionInput, type IncomeDetails, type IncomeInput } from "../shared/income.ts";
import { transactionsPath, type TransactionHistoryFilters, type TransactionHistoryPage } from "../shared/transactions.ts";
import { categoriesPath, isCategoriesPath, type CatalogCategory, type CategoryCatalog, type CategoryInput, type CategoryPresentationInput } from "../shared/categories.ts";
import { pilotAcceptancePath } from "../shared/pilot-invitations.ts";
import { membersPath, workspaceAcceptancePath, workspaceInvitationsPath, type CreatedWorkspaceInvitation, type InvitedRole, type PendingWorkspaceInvitation, type WorkspaceMember, type WorkspaceMembers } from "../shared/workspace-invitations.ts";

export class ApiError extends Error {
  constructor(readonly code: unknown) { super("The request did not succeed."); }
}

export const failureCode = (error: unknown) => error instanceof ApiError ? error.code : "unavailable";
export const hostedSessionExpired = "masroufna-session-expired";
export const workspaceAccessNeedsRefresh = "masroufna-access-refresh";

async function request<T>(path: string, body?: object, method: "POST" | "PATCH" | "DELETE" = "POST", signal?: AbortSignal, submissionId?: string): Promise<T> {
  const binary = body instanceof Blob;
  const headers = new Headers({ Accept: "application/json", "X-Requested-With": "XMLHttpRequest" });
  if (body !== undefined) headers.set("Content-Type", binary ? body.type : "application/json");
  if (submissionId) headers.set("Idempotency-Key", submissionId);
  const response = await fetch(path, { headers, method: body === undefined ? "GET" : method, body: binary ? body : JSON.stringify(body), signal });
  const workspaceRecordRequest = path.startsWith("/api/expenses") || path === incomePath || path.startsWith(`${incomePath}/`) || path.startsWith(`${incomePath}?`) ||
    path === transactionsPath || path.startsWith(`${transactionsPath}?`) || isCategoriesPath(path);
  const membershipRequest = path === membersPath || path.startsWith(`${membersPath}/`);
  if (response.status === 401) {
    if (!signal?.aborted && !import.meta.env.DEV) window.dispatchEvent(new Event(hostedSessionExpired));
    if (!signal?.aborted && import.meta.env.DEV && (workspaceRecordRequest || membershipRequest)) window.dispatchEvent(new Event(workspaceAccessNeedsRefresh));
    throw new ApiError("sign-in");
  }
  const data = response.headers.get("Content-Type")?.includes("application/json") ? await response.json() : null;
  const code = data && typeof data === "object" && "error" in data ? data.error : undefined;
  if (!signal?.aborted && workspaceRecordRequest && (response.ok || response.status === 403 || code === "payer")) {
    window.dispatchEvent(new Event(workspaceAccessNeedsRefresh));
  }
  if (!signal?.aborted && membershipRequest && response.status === 403) window.dispatchEvent(new Event(workspaceAccessNeedsRefresh));
  if (!response.ok) {
    throw new ApiError(code ?? (response.status === 403 ? "forbidden" : "unavailable"));
  }
  if (data === null) throw new ApiError("unavailable");
  return data as T;
}

function historyParams(after: string | null, filters: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  for (const [field, value] of Object.entries(filters)) if (value?.trim()) params.set(field, value);
  if (after) params.set("after", after);
  return params;
}

async function deleteTransaction(path: string, revision: number) {
  const result = await request<{ deleted: true }>(path, { revision }, "DELETE");
  if (result?.deleted !== true) throw new ApiError("unavailable");
  return result;
}

function isWorkspaceMember(member: WorkspaceMember): boolean {
  return typeof member?.id === "string" && typeof member.name === "string" && typeof member.nameAr === "string"
    && (member.role === "owner" || member.role === "editor" || member.role === "viewer");
}

function isPendingInvitation(invitation: PendingWorkspaceInvitation): boolean {
  return typeof invitation?.id === "string" && typeof invitation.email === "string"
    && (invitation.role === "editor" || invitation.role === "viewer")
    && typeof invitation.expiresAt === "number" && Number.isFinite(new Date(invitation.expiresAt).getTime());
}

export const api = {
  session: (signal?: AbortSignal) => request<Session>("/api/session", undefined, undefined, signal),
  localSignIn: (parentId: string) => request<Session>("/api/local/sign-in", { parentId }),
  signOut: () => request<Session>("/api/local/sign-out", {}),
  acceptPilotInvitation: (token: string) => request<SignedInSession>(pilotAcceptancePath, { token }),
  acceptWorkspaceInvitation: (token: string) => request<SignedInSession>(workspaceAcceptancePath, { token }),
  members: async (signal: AbortSignal) => {
    const roster = await request<WorkspaceMembers>(membersPath, undefined, undefined, signal);
    if (!Array.isArray(roster?.members) || !roster.members.every(isWorkspaceMember)
      || !Array.isArray(roster.invitations) || !roster.invitations.every(isPendingInvitation)) throw new ApiError("unavailable");
    return roster;
  },
  categories: (signal: AbortSignal) => request<CategoryCatalog>(categoriesPath, undefined, undefined, signal),
  createCategory: (input: CategoryInput) => request<CatalogCategory>(categoriesPath, input),
  updateCategory: (id: string, input: CategoryPresentationInput) => request<CatalogCategory>(`${categoriesPath}/${encodeURIComponent(id)}`, input, "PATCH"),
  setCategoryArchived: (id: string, archived: boolean) => request<CatalogCategory>(`${categoriesPath}/${encodeURIComponent(id)}/archive`, { archived }, "PATCH"),
  deleteCategory: async (id: string) => {
    const result = await request<{ deleted: true }>(`${categoriesPath}/${encodeURIComponent(id)}`, {}, "DELETE");
    if (result?.deleted !== true) throw new ApiError("unavailable");
    return result;
  },
  changeMemberRole: async (id: string, role: InvitedRole) => {
    const member = await request<WorkspaceMember>(`${membersPath}/${encodeURIComponent(id)}`, { role }, "PATCH");
    if (!isWorkspaceMember(member) || member.id !== id || member.role !== role) throw new ApiError("unavailable");
    return member;
  },
  removeMember: async (id: string) => {
    const result = await request<{ removed: true }>(`${membersPath}/${encodeURIComponent(id)}`, {}, "DELETE");
    if (result?.removed !== true) throw new ApiError("unavailable");
    return result;
  },
  createWorkspaceInvitation: (email: string, role: InvitedRole) => request<CreatedWorkspaceInvitation>(workspaceInvitationsPath, { email, role }),
  withdrawWorkspaceInvitation: (id: string) => request<{ withdrawn: true }>(`${workspaceInvitationsPath}/${encodeURIComponent(id)}`, {}, "DELETE"),
  incomeMonth: (month: string, signal: AbortSignal) => request<Income[]>(`${incomePath}?month=${encodeURIComponent(month)}`, undefined, undefined, signal),
  transactionHistory: (after: string | null, filters: Partial<TransactionHistoryFilters>, signal: AbortSignal) => {
    const params = historyParams(after, filters);
    return request<TransactionHistoryPage>(`${transactionsPath}?${params}`, undefined, undefined, signal);
  },
  incomeDetails: (id: string, signal: AbortSignal) => request<IncomeDetails>(`${incomePath}/${encodeURIComponent(id)}`, undefined, undefined, signal),
  recordIncome: (input: IncomeInput, submissionId: string = crypto.randomUUID()) => request<Income>(incomePath, input, "POST", undefined, submissionId),
  lookupIncomeSubmission: (id: string, signal?: AbortSignal) => request<Income>(`${incomePath}/submissions/${encodeURIComponent(id)}`, undefined, undefined, signal),
  correctIncome: (id: string, input: IncomeCorrectionInput) => request<Income>(`${incomePath}/${encodeURIComponent(id)}`, input, "PATCH"),
  deleteIncome: (id: string, revision: number) => deleteTransaction(`${incomePath}/${encodeURIComponent(id)}`, revision),
  record: (expense: ExpenseInput, submissionId: string = crypto.randomUUID()) => request<Expense>("/api/expenses", expense, "POST", undefined, submissionId),
  lookup: (id: string, signal?: AbortSignal) => request<ExpenseDetails>(`/api/expenses/${encodeURIComponent(id)}`, undefined, undefined, signal),
  lookupExpenseSubmission: (id: string, signal?: AbortSignal) => request<Expense>(`/api/expenses/submissions/${encodeURIComponent(id)}`, undefined, undefined, signal),
  correct: (id: string, correction: CorrectionInput) => request<Expense>(`/api/expenses/${encodeURIComponent(id)}`, correction, "PATCH"),
  deleteExpense: (id: string, revision: number) => deleteTransaction(`/api/expenses/${encodeURIComponent(id)}`, revision),
  reviewMonth: (month: string, signal?: AbortSignal) => request<MonthReview>(`/api/expenses?month=${encodeURIComponent(month)}`, undefined, undefined, signal),
  expenseHistory: (after: string | null, filters: ExpenseHistoryFilters, signal: AbortSignal) => {
    const params = historyParams(after, filters);
    return request<ExpenseHistoryPage>(`/api/expenses/history?${params}`, undefined, undefined, signal);
  },
  transcribeExpense: (clip: Blob, signal: AbortSignal) => request<{ transcript: string }>("/api/expenses/transcription", clip, "POST", signal),
};
