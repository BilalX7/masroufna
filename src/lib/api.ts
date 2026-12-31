import type { CorrectionInput, Expense, ExpenseDetails, ExpenseHistoryFilters, ExpenseHistoryPage, ExpenseInput, Member, MonthReview, Session, SignedInSession } from "../../shared/expenses.ts";
import { incomePath, type Income, type IncomeCorrectionInput, type IncomeDetails, type IncomeInput, type IncomeMutation, type IncomeDeletion } from "../../shared/income.ts";
import { transactionsPath, type TransactionHistoryFilters, type TransactionHistoryPage } from "../../shared/transactions.ts";
import { categoriesPath, isCategoriesPath, type CatalogCategory, type CategoryCatalog, type CategoryInput, type CategoryPresentationInput } from "../../shared/categories.ts";
import { pilotAcceptancePath, pilotInvitationReviewPath, type InvitationAcceptanceReview } from "../../shared/pilot-invitations.ts";
import { membersPath, workspaceAcceptancePath, workspaceInvitationReviewPath, workspaceInvitationsPath, type CreatedWorkspaceInvitation, type InvitationSubmissionReview, type InvitedRole, type PendingWorkspaceInvitation, type WorkspaceMember, type WorkspaceMembers } from "../../shared/workspace-invitations.ts";

import { workspaceExchangeRatePath, type WorkspaceExchangeRate } from "../../shared/workspace-exchange-rate.ts";
import { debtsPath, openDebtCountPath, debtSubmissionsPath, debtPath, debtRepaymentsPath, isDebtsPath, type Debt, type DebtDeletionReview, type DebtInput, type DebtRepayment, type DebtRepaymentInput, type OpenDebtCount, type RepaymentDeletionReview } from "../../shared/debts.ts";
import { isSavingsGoalsPath, savingsActivityPath, savingsCorrectionSubmissionPath, savingsContributionsPath, savingsReleasesPath, savingsGoalPath, savingsGoalsPath, type SavingsActivity, type SavingsActivityEntry, type SavingsActivityKind, type SavingsActivityInput, type SavingsContributionReview, type SavingsGoal, type SavingsGoalInput, type SavingsGoals } from "../../shared/savings-goals.ts";
import { monthlyBudgetsPath, type MonthlyBudget, type PreviousBudgetOffer } from "../../shared/monthly-budgets.ts";
import { exchangesPath, transfersPath, type Transfer, type TransferDetails, type TransferInput, type WalletMovementKind } from "../../shared/transfers.ts";
import { adjustmentsPath, type Adjustment, type AdjustmentCorrectionInput, type AdjustmentDetails, type AdjustmentInput } from "../../shared/adjustments.ts";
import { walletMovementPath, walletsPath, validateWalletInput, type Wallet, type WalletArchiveInput, type WalletDeletionPreview,
  type WalletDeletionResult, type WalletInput, type WalletEditInput, type WalletOverview, type ProjectedWalletBalance } from "../../shared/wallets.ts";
import { isCalendarDate } from "../../shared/calendar.ts";
import { parseExchangeRate } from "../../shared/money.ts";

export class ApiError extends Error {
  constructor(readonly code: unknown, readonly balances?: ProjectedWalletBalance[], readonly preview?: unknown,
    readonly categoryIds?: string[], readonly release?: unknown) { super("The request did not succeed."); }
}

export function balanceWarning(error: unknown) {
  if (error instanceof ApiError && error.code === "wallet-negative-balance" && Array.isArray(error.balances) &&
    error.balances.length > 0 && error.balances.every(balance => balance && typeof balance.id === "string" && typeof balance.name === "string" &&
      (balance.currency === "USD" || balance.currency === "LBP") && typeof balance.balance === "string" && /^-?\d+(?:\.\d{1,2})?$/.test(balance.balance))) return error.balances;
  return null;
}

export const failureCode = (error: unknown) => error instanceof ApiError ? error.code : "unavailable";
export const hostedSessionExpired = "masroufna-session-expired";
export const workspaceAccessNeedsRefresh = "masroufna-access-refresh";
export const openDebtCountInvalidated = "masroufna-open-debt-count-invalidated";
export const walletOverviewInvalidated = "masroufna-wallet-overview-invalidated";
export function invalidateWalletOverview() {
  window.dispatchEvent(new Event(walletOverviewInvalidated));
}

async function request<T>(path: string, body?: object, method: "POST" | "PATCH" | "DELETE" = "POST", signal?: AbortSignal, submissionId?: string): Promise<T> {
  const headers = new Headers({ Accept: "application/json", "X-Requested-With": "XMLHttpRequest" });
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (submissionId) headers.set("Idempotency-Key", submissionId);
  const response = await fetch(path, { headers, method: body === undefined ? "GET" : method, body: JSON.stringify(body), signal });
  const workspaceRecordRequest = path.startsWith("/api/expenses") || path === incomePath || path.startsWith(`${incomePath}/`) || path.startsWith(`${incomePath}?`) ||
    isDebtsPath(path) || isSavingsGoalsPath(path) || path === transactionsPath || path.startsWith(`${transactionsPath}?`) || isCategoriesPath(path) || path === workspaceExchangeRatePath ||
    path.startsWith(`${monthlyBudgetsPath}?`) || path === walletsPath || path.startsWith(`${walletsPath}/`) ||
    walletMovementPath(path) !== undefined;
  const membershipRequest = path === membersPath || path.startsWith(`${membersPath}/`) || path === workspaceInvitationsPath ||
    (path.startsWith(`${workspaceInvitationsPath}/`) && path !== workspaceAcceptancePath && path !== workspaceInvitationReviewPath);
  if (response.status === 401) {
    if (!signal?.aborted && !import.meta.env.DEV) window.dispatchEvent(new Event(hostedSessionExpired));
    if (!signal?.aborted && import.meta.env.DEV && (workspaceRecordRequest || membershipRequest)) window.dispatchEvent(new Event(workspaceAccessNeedsRefresh));
    throw new ApiError("sign-in");
  }
  const data = response.headers.get("Content-Type")?.includes("application/json") ? await response.json() : null;
  const code = data && typeof data === "object" && "error" in data ? data.error : undefined;
  if (!signal?.aborted && workspaceRecordRequest && ((response.ok && path !== openDebtCountPath) || response.status === 403 || code === "payer")) {
    window.dispatchEvent(new Event(workspaceAccessNeedsRefresh));
  }
  if (!signal?.aborted && membershipRequest && response.status === 403) window.dispatchEvent(new Event(workspaceAccessNeedsRefresh));
  if (!response.ok) {
    const balances = data && typeof data === "object" && "balances" in data && Array.isArray(data.balances) ? data.balances : undefined;
    const preview = data && typeof data === "object" && "preview" in data ? data.preview : undefined;
    const categoryIds = data && typeof data === "object" && "categoryIds" in data && Array.isArray(data.categoryIds)
      && data.categoryIds.every((id: unknown) => typeof id === "string") ? data.categoryIds as string[] : undefined;
    throw new ApiError(code ?? (response.status === 403 ? "forbidden" : "unavailable"), balances, preview, categoryIds,
      data && typeof data === "object" && "release" in data ? data.release : undefined);
  }
  if (data === null) throw new ApiError("unavailable");
  return data as T;
}

function refreshOpenDebtCountAfter<T>(result: Promise<T>, signal?: AbortSignal) {
  return result.finally(() => {
    if (!signal?.aborted) window.dispatchEvent(new Event(openDebtCountInvalidated));
  });
}

function debtRequest<T>(path: string, body?: object, method?: "POST" | "PATCH", signal?: AbortSignal, submissionId?: string) {
  return refreshOpenDebtCountAfter(request<T>(path, body, method, signal, submissionId), signal);
}

function historyParams(after: string | null, filters: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  for (const [field, value] of Object.entries(filters)) if (value?.trim()) params.set(field, value);
  if (after) params.set("after", after);
  return params;
}

async function deleteReviewedRecord<Result extends { deleted: true }>(path: string, reviewed: object): Promise<Result> {
  const result = await request<Result>(path, reviewed, "DELETE");
  if (result?.deleted !== true) throw new ApiError("unavailable");
  return result;
}

async function deleteTransaction(path: string, revision: number, confirmedBalances?: ProjectedWalletBalance[]) {
  return deleteReviewedRecord<IncomeDeletion>(path, { revision, confirmedBalances });
}

async function mutateWalletLifecycle(path: string, body: object, method: "PATCH" | "DELETE", key: string) {
  const outcome = await request<{ applied: true }>(path, body, method, undefined, key);
  if (outcome?.applied !== true) throw new ApiError("unavailable");
  invalidateWalletOverview();
}

function isMember(member: Member): boolean {
  return typeof member?.id === "string" && member.id.length > 0 && typeof member.name === "string" && typeof member.nameAr === "string";
}

function isWorkspaceMember(member: WorkspaceMember): boolean {
  return isMember(member) && (member.role === "owner" || member.role === "editor" || member.role === "viewer");
}

function isPendingInvitation(invitation: PendingWorkspaceInvitation): boolean {
  return typeof invitation?.id === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(invitation.id)
    && typeof invitation.email === "string"
    && (invitation.role === "editor" || invitation.role === "viewer")
    && typeof invitation.expiresAt === "number" && Number.isFinite(new Date(invitation.expiresAt).getTime());
}

function isSignedInSession(session: SignedInSession): boolean {
  return isMember(session?.parent) && typeof session.workspaceId === "string" && session.workspaceId.length > 0
    && (session.role === "owner" || session.role === "editor" || session.role === "viewer")
    && Array.isArray(session.parents) && session.parents.every(isMember)
    && session.parents.some(parent => parent.id === session.parent.id) && typeof session.localSignIn === "boolean";
}

async function acceptInvitation(path: string, token: string) {
  const session = await request<SignedInSession>(path, { token });
  if (!isSignedInSession(session)) throw new ApiError("unavailable");
  return session;
}

async function reviewInvitation(path: string, token: string, signal: AbortSignal) {
  const result = await request<InvitationAcceptanceReview>(path, { token }, "POST", signal);
  if (result?.status === "pending" || (result?.status === "accepted" && isSignedInSession(result.session))) return result;
  throw new ApiError("unavailable");
}

function isWallet(wallet: Wallet): boolean {
  if (!wallet || typeof wallet.id !== "string" || !isCalendarDate(wallet.openingDate)
    || !Number.isSafeInteger(wallet.revision) || wallet.revision < 0 || typeof wallet.hasFinancialReferences !== "boolean"
    || typeof wallet.archived !== "boolean" || typeof wallet.balance !== "string" || !/^-?\d+(?:\.\d{1,2})?$/.test(wallet.balance)) return false;
  const { name, currency, type, openingBalance, isDefault } = wallet;
  return "wallet" in validateWalletInput({ name, currency, type, openingBalance, isDefault });
}

const movementPath = { transfer: transfersPath, exchange: exchangesPath };

export const api = {
  openDebtCount: async (signal: AbortSignal) => {
    const summary = await request<OpenDebtCount>(openDebtCountPath, undefined, undefined, signal);
    if (typeof summary.workspaceId !== "string" || !Number.isSafeInteger(summary.count) || summary.count < 0) throw new ApiError("unavailable");
    return summary;
  },
  savingsGoals: (signal?: AbortSignal) => request<SavingsGoals>(savingsGoalsPath, undefined, undefined, signal),
  correctSavingsActivity: (goalId: string, activityId: string, draft: SavingsActivityInput & { revision: number }, key: string) =>
    request<SavingsActivity>(savingsActivityPath(goalId, activityId), draft, "PATCH", undefined, key),
  reviewSavingsCorrection: (goalId: string, activityId: string, key: string) =>
    request<{ saved: boolean }>(savingsCorrectionSubmissionPath(goalId, activityId, key)),
  deleteSavingsActivity: (goalId: string, activityId: string, revision: number) =>
    deleteReviewedRecord(savingsActivityPath(goalId, activityId), { revision }),
  savingsActivity: (id: string, signal?: AbortSignal) =>
    request<SavingsContributionReview>(savingsContributionsPath(id), undefined, undefined, signal),
  recordSavingsActivity: (id: string, kind: SavingsActivityKind, draft: SavingsActivityInput, key: string) =>
    request<SavingsActivityEntry>((kind === "release" ? savingsReleasesPath : savingsContributionsPath)(id), draft, "POST", undefined, key),
  async reviewSavingsActivity(id: string, kind: SavingsActivityKind, key: string) {
    const path = (kind === "release" ? savingsReleasesPath : savingsContributionsPath)(id);
    const result = await request<Partial<Record<SavingsActivityKind, SavingsActivityEntry | null>>>(`${path}/submissions/${key}`);
    return result[kind] ?? null;
  },
  createSavingsGoal: (draft: SavingsGoalInput, submissionId: string) =>
    request<SavingsGoal>(savingsGoalsPath, draft, "POST", undefined, submissionId),
  editSavingsGoal: (id: string, draft: SavingsGoalInput & { revision: number }) =>
    request<SavingsGoal>(savingsGoalPath(id), draft, "PATCH"),
  debts: (signal?: AbortSignal) => debtRequest<Debt[]>(debtsPath, undefined, undefined, signal),
  debtDetails: (id: string) => debtRequest<Debt>(debtPath(id)),
  deleteDebt: (id: string, reviewed: DebtDeletionReview) => refreshOpenDebtCountAfter(deleteReviewedRecord(debtPath(id), reviewed)),
  deleteDebtRepayment: async (debtId: string, repaymentId: string, reviewed: RepaymentDeletionReview) => {
    const result = await refreshOpenDebtCountAfter(deleteReviewedRecord<{ deleted: true; debt: Debt }>(`${debtRepaymentsPath(debtId)}/${repaymentId}`, reviewed));
    if (result.debt?.id !== debtId) throw new ApiError("unavailable");
    return result;
  },
  reviewDebtSubmission: (submissionId: string) => debtRequest<{ debt: Debt | null }>(`${debtSubmissionsPath}${submissionId}`),
  recordDebt: (draft: DebtInput, submissionId: string) => debtRequest<Debt>(debtsPath, draft, "POST", undefined, submissionId),
  recordDebtRepayment: (id: string, draft: DebtRepaymentInput & Pick<Debt, "currency" | "direction">, submissionId: string) =>
    debtRequest<Debt>(debtRepaymentsPath(id), draft, "POST", undefined, submissionId),
  correctDebt: (id: string, draft: DebtInput & { revision: number }, submissionId: string) =>
    debtRequest<Debt>(debtPath(id), draft, "PATCH", undefined, submissionId),
  correctDebtRepayment: (debtId: string, repaymentId: string, draft: DebtRepaymentInput & { revision: number }, submissionId: string) =>
    debtRequest<Debt>(`${debtRepaymentsPath(debtId)}/${repaymentId}`, draft, "PATCH", undefined, submissionId),
  reviewDebtCorrection: (id: string, submissionId: string) =>
    debtRequest<{ debt: Debt; saved: boolean }>(`${debtPath(id)}/corrections/submissions/${submissionId}`),
  reviewDebtRepayment: (id: string, submissionId: string) =>
    debtRequest<{ debt: Debt; repayment: DebtRepayment | null }>(`${debtRepaymentsPath(id)}/submissions/${submissionId}`),
  session: (signal?: AbortSignal) => request<Session>("/api/session", undefined, undefined, signal),
  localSignIn: (parentId: string) => request<Session>("/api/local/sign-in", { parentId }),
  signOut: () => request<Session>("/api/local/sign-out", {}),
  acceptPilotInvitation: (token: string) => acceptInvitation(pilotAcceptancePath, token),
  acceptWorkspaceInvitation: (token: string) => acceptInvitation(workspaceAcceptancePath, token),
  reviewPilotInvitation: (token: string, signal: AbortSignal) => reviewInvitation(pilotInvitationReviewPath, token, signal),
  reviewWorkspaceInvitation: (token: string, signal: AbortSignal) => reviewInvitation(workspaceInvitationReviewPath, token, signal),
  members: async (signal: AbortSignal) => {
    const roster = await request<WorkspaceMembers>(membersPath, undefined, undefined, signal);
    if (!Array.isArray(roster?.members) || !roster.members.every(isWorkspaceMember)
      || !Array.isArray(roster.invitations) || !roster.invitations.every(isPendingInvitation)) throw new ApiError("unavailable");
    return roster;
  },
  wallets: async (signal?: AbortSignal) => {
    const overview = await request<WalletOverview>(walletsPath, undefined, undefined, signal);
    if (!overview || typeof overview.trackingActive !== "boolean" || !Array.isArray(overview.wallets) || !overview.wallets.every(wallet => isWallet(wallet) && !wallet.archived)
      || (overview.archivedWallets !== undefined && (!Array.isArray(overview.archivedWallets) || !overview.archivedWallets.every(wallet => isWallet(wallet) && wallet.archived)))
      || typeof overview.rate !== "string" || parseExchangeRate(overview.rate) !== overview.rate
      || typeof overview.originalTotals?.USD !== "string" || typeof overview.originalTotals?.LBP !== "string"
      || typeof overview.estimatedValue !== "string") throw new ApiError("unavailable");
    return overview;
  },
  wallet: async (id: string, signal?: AbortSignal, view?: "opening") => {
    const wallet = await request<Wallet>(`${walletsPath}/${encodeURIComponent(id)}${view ? "?view=opening" : ""}`, undefined, undefined, signal);
    if (!isWallet(wallet) || wallet.id !== id) throw new ApiError("unavailable");
    return wallet;
  },
  adjustment: (id: string, signal?: AbortSignal) =>
    request<AdjustmentDetails>(`${adjustmentsPath}/${encodeURIComponent(id)}`, undefined, undefined, signal),
  lookupAdjustmentSubmission: (key: string) =>
    request<Adjustment>(`${adjustmentsPath}/submissions/${encodeURIComponent(key)}`),
  recordAdjustment: (input: AdjustmentInput, key: string) =>
    request<Adjustment>(adjustmentsPath, input, "POST", undefined, key),
  correctAdjustment: (id: string, input: AdjustmentCorrectionInput) =>
    request<Adjustment & { restoredWallets?: string[] }>(`${adjustmentsPath}/${encodeURIComponent(id)}`, input, "PATCH"),
  deleteAdjustment: (id: string, revision: number, balances?: ProjectedWalletBalance[]) =>
    deleteTransaction(`${adjustmentsPath}/${encodeURIComponent(id)}`, revision, balances),
  transfer: (id: string, signal?: AbortSignal, kind: WalletMovementKind = "transfer") =>
    request<TransferDetails>(`${movementPath[kind]}/${encodeURIComponent(id)}`, undefined, undefined, signal),
  lookupTransferSubmission: (key: string, signal?: AbortSignal, kind: WalletMovementKind = "transfer") =>
    request<Transfer>(`${movementPath[kind]}/submissions/${encodeURIComponent(key)}`, undefined, undefined, signal),
  recordTransfer: (input: TransferInput, key: string, kind: WalletMovementKind = "transfer") =>
    request<Transfer>(movementPath[kind], input, "POST", undefined, key),
  correctTransfer: (id: string, input: TransferInput & { revision: number }, kind: WalletMovementKind = "transfer") =>
    request<Transfer & { restoredWallets?: string[] }>(`${movementPath[kind]}/${encodeURIComponent(id)}`, input, "PATCH"),
  deleteTransfer: (id: string, revision: number, confirmedBalances?: ProjectedWalletBalance[], kind: WalletMovementKind = "transfer") =>
    deleteTransaction(`${movementPath[kind]}/${encodeURIComponent(id)}`, revision, confirmedBalances),
  createWallet: async (input: WalletInput, submissionId: string) => {
    const wallet = await request<Wallet>(walletsPath, input, "POST", undefined, submissionId);
    if (!isWallet(wallet)) throw new ApiError("unavailable");
    invalidateWalletOverview();
    return wallet;
  },
  editWallet: async (id: string, input: WalletEditInput, submissionId: string) => {
    const wallet = await request<Wallet>(`${walletsPath}/${encodeURIComponent(id)}`, input, "PATCH", undefined, submissionId);
    if (!isWallet(wallet) || wallet.id !== id || wallet.revision <= input.revision) throw new ApiError("unavailable");
    return wallet;
  },
  archiveWallet: (id: string, input: WalletArchiveInput, key: string) =>
    mutateWalletLifecycle(`${walletsPath}/${encodeURIComponent(id)}/archive`, input, "PATCH", key),
  walletDeletionPreview: (id: string) =>
    request<WalletDeletionPreview>(`${walletsPath}/${encodeURIComponent(id)}/deletion`),
  deleteWallet: async (id: string, preview: WalletDeletionPreview, key: string) => {
    const outcome = await request<WalletDeletionResult>(`${walletsPath}/${encodeURIComponent(id)}/deletion`, {
      reviewToken: preview.reviewToken,
      ...(preview.requiresNegativeConfirmation && { confirmedBalances: preview.balances }),
    }, "DELETE", undefined, key);
    if (outcome?.applied !== true) throw new ApiError("unavailable");
    invalidateWalletOverview();
    return outcome;
  },
  reviewWalletLifecycle: async (key: string) => {
    const outcome = await request<WalletDeletionResult>(`${walletsPath}/lifecycle-submissions/${encodeURIComponent(key)}`);
    if (outcome?.applied !== true) throw new ApiError("unavailable");
    return outcome;
  },
  activateWallets: async (input: WalletInput[], submissionId: string) => {
    const overview = await request<WalletOverview>(`${walletsPath}/activate`, input, "POST", undefined, submissionId);
    if (!overview?.trackingActive || !Array.isArray(overview.wallets) || !overview.wallets.every(isWallet)) throw new ApiError("unavailable");
    return overview;
  },
  workspaceExchangeRate: async (signal: AbortSignal) => {
    const setting = await request<WorkspaceExchangeRate>(workspaceExchangeRatePath, undefined, undefined, signal);
    if (typeof setting?.rate !== "string" || parseExchangeRate(setting.rate) !== setting.rate) throw new ApiError("unavailable");
    return setting;
  },
  changeWorkspaceExchangeRate: async (rate: string) => {
    const setting = await request<WorkspaceExchangeRate>(workspaceExchangeRatePath, { rate }, "PATCH");
    if (setting?.rate !== rate) throw new ApiError("unavailable");
    return setting;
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
  createWorkspaceInvitation: async (email: string, role: InvitedRole, submissionId: string) => {
    const invitation = await request<CreatedWorkspaceInvitation>(workspaceInvitationsPath, { email, role }, "POST", undefined, submissionId);
    if (!isPendingInvitation(invitation) || invitation.email !== email.trim().toLowerCase() || invitation.role !== role
      || typeof invitation.token !== "string" || !/^[0-9a-f]{64}$/.test(invitation.token)) throw new ApiError("unavailable");
    return invitation;
  },
  reviewInvitationSubmission: async (submissionId: string, signal: AbortSignal) => {
    const result = await request<InvitationSubmissionReview>(`${workspaceInvitationsPath}/submissions/${encodeURIComponent(submissionId)}`, undefined, undefined, signal);
    if (result?.status === "missing" || (result?.status === "unavailable" && typeof result.id === "string" && result.id.length > 0)
      || (result?.status === "pending" && isPendingInvitation(result.invitation))) return result;
    throw new ApiError("unavailable");
  },
  withdrawWorkspaceInvitation: async (id: string) => {
    const result = await request<{ withdrawn: true }>(`${workspaceInvitationsPath}/${encodeURIComponent(id)}`, {}, "DELETE");
    if (result?.withdrawn !== true) throw new ApiError("unavailable");
    return result;
  },
  incomeMonth: (month: string, signal: AbortSignal) => request<Income[]>(`${incomePath}?month=${encodeURIComponent(month)}`, undefined, undefined, signal),
  transactionHistory: (after: string | null, filters: Partial<TransactionHistoryFilters>, signal: AbortSignal) => {
    const params = historyParams(after, filters);
    return request<TransactionHistoryPage>(`${transactionsPath}?${params}`, undefined, undefined, signal);
  },
  incomeDetails: (id: string, signal: AbortSignal) => request<IncomeDetails>(`${incomePath}/${encodeURIComponent(id)}`, undefined, undefined, signal),
  recordIncome: (input: IncomeInput, submissionId: string = crypto.randomUUID()) => request<Income>(incomePath, input, "POST", undefined, submissionId),
  lookupIncomeSubmission: (id: string, signal?: AbortSignal) => request<Income>(`${incomePath}/submissions/${encodeURIComponent(id)}`, undefined, undefined, signal),
  correctIncome: (id: string, input: IncomeCorrectionInput) => request<IncomeMutation>(`${incomePath}/${encodeURIComponent(id)}`, input, "PATCH"),
  deleteIncome: (id: string, revision: number, confirmedBalances?: ProjectedWalletBalance[]) => deleteTransaction(`${incomePath}/${encodeURIComponent(id)}`, revision, confirmedBalances),
  record: (expense: ExpenseInput, submissionId: string = crypto.randomUUID()) => request<Expense>("/api/expenses", expense, "POST", undefined, submissionId),
  lookup: (id: string, signal?: AbortSignal) => request<ExpenseDetails>(`/api/expenses/${encodeURIComponent(id)}`, undefined, undefined, signal),
  lookupExpenseSubmission: (id: string, signal?: AbortSignal) => request<Expense>(`/api/expenses/submissions/${encodeURIComponent(id)}`, undefined, undefined, signal),
  correct: (id: string, correction: CorrectionInput) => request<import("../../shared/expenses.ts").ExpenseMutation>(`/api/expenses/${encodeURIComponent(id)}`, correction, "PATCH"),
  deleteExpense: (id: string, revision: number, confirmedBalances?: ProjectedWalletBalance[]) => deleteTransaction(`/api/expenses/${encodeURIComponent(id)}`, revision, confirmedBalances),
  reviewMonth: (month: string, signal?: AbortSignal) => request<MonthReview>(`/api/expenses?month=${encodeURIComponent(month)}`, undefined, undefined, signal),
  monthlyBudget: (month: string, signal?: AbortSignal) =>
    request<MonthlyBudget>(`${monthlyBudgetsPath}?month=${encodeURIComponent(month)}`, undefined, undefined, signal),
  previousMonthlyBudget: (month: string, signal?: AbortSignal) =>
    request<PreviousBudgetOffer>(`${monthlyBudgetsPath}?month=${encodeURIComponent(month)}&copy=previous`, undefined, undefined, signal),
  saveMonthlyBudget: (month: string, draft: { overallLimit: string; categoryLimits: Record<string, string>; revision: number }) =>
    request<MonthlyBudget>(`${monthlyBudgetsPath}?month=${encodeURIComponent(month)}`, draft, "PATCH"),
  expenseHistory: (after: string | null, filters: ExpenseHistoryFilters, signal: AbortSignal) => {
    const params = historyParams(after, filters);
    return request<ExpenseHistoryPage>(`/api/expenses/history?${params}`, undefined, undefined, signal);
  },
};
