import { readWorkspaceExchangeRate, changeWorkspaceExchangeRate } from "./workspace-exchange-rate.ts";
import { CategoryBudgetFieldError, readMonthlyBudget, readPreviousMonthlyBudget, saveMonthlyBudget } from "./monthly-budgets.ts";
import { activateWallets, changeWalletLifecycle, createWallet, editWallet, listWallets, readWallet, reviewWalletLifecycleSubmission } from "./workspace-wallets.ts";
import { walletMovementPath, walletsPath } from "../shared/wallets.ts";
import { exchangesPath } from "../shared/transfers.ts";
import { workspaceTransfers } from "./workspace-transfers.ts";
import { adjustmentsPath } from "../shared/adjustments.ts";
import { StaleAdjustmentPreview, workspaceAdjustments } from "./workspace-adjustments.ts";
import { dateToday } from "../shared/calendar.ts";
import { incomePath } from "../shared/income.ts";
import { workspaceIncome } from "./workspace-income.ts";
import { workspaceTransactions } from "./workspace-transactions.ts";
import { canManageExpenses, type ExpenseHistoryFilters, type SignedInSession } from "../shared/expenses.ts";
import type { ErrorCode } from "../shared/request-errors.ts";
import { membersPath, workspaceAcceptancePath, workspaceInvitationReviewPath, workspaceInvitationsPath } from "../shared/workspace-invitations.ts";
import { pilotInvitationReviewPath } from "../shared/pilot-invitations.ts";
import type { householdExpenses } from "./household-expenses.ts";
import { transcribeExpense } from "./expense-transcription.ts";
import { acceptPilotInvitation } from "./pilot-invitations.ts";
import { debtsPath, openDebtCountPath, debtSubmissionsPath, debtRepaymentRoute, debtDetailsRoute } from "../shared/debts.ts";
import { correctDebt, correctDebtRepayment, deleteDebt, deleteDebtRepayment, readDebt, readOpenDebtCount, reviewDebtCorrection, listDebts, recordDebt, recordDebtRepayment, reviewDebtRepayment, reviewDebtSubmission } from "./workspace-debts.ts";
import { RequestError } from "./request-error.ts";
import { isRecordId } from "./request-id.ts";
import { workspaceWalletDeletion } from "./workspace-wallet-deletion.ts";
import { NegativeWalletBalance } from "./wallet-balances.ts";
import { reviewInvitationAcceptance } from "./invitation-links.ts";
import { acceptWorkspaceInvitation, createWorkspaceInvitation, listWorkspaceMembers, reviewWorkspaceInvitationSubmission, withdrawWorkspaceInvitation } from "./workspace-invitations.ts";
import { changeWorkspaceMemberRole, removeWorkspaceMember } from "./workspace-memberships.ts";
import { createWorkspaceCategory, deleteWorkspaceCategory, listWorkspaceCategories, setWorkspaceCategoryArchived, updateWorkspaceCategory } from "./workspace-categories.ts";
import { categoriesPath } from "../shared/categories.ts";

export interface Env {
  ASSETS: Fetcher;
  OPENAI_API_KEY?: string;
}

export function workspaceSession(membership: Omit<SignedInSession, "localSignIn" | "audioTranscription">, localSignIn: boolean, env: Env): SignedInSession {
  return { ...membership, localSignIn, ...(canManageExpenses(membership.role) && env.OPENAI_API_KEY?.trim() && { audioTranscription: true }) };
}

export function json(body: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Cache-Control", "no-store");
  return Response.json(body, { status, headers });
}

export const problem = (error: ErrorCode, status: number) => json({ error }, status);

export async function jsonBody(request: Request): Promise<unknown> {
  if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") {
    throw new RequestError("request", 415);
  }
  try { return await request.json(); }
  catch { throw new RequestError("request"); }
}

export function sameOrigin(request: Request, url: URL) {
  return request.headers.get("Origin") === url.origin;
}

export async function pilotInvitationResponse(request: Request, url: URL, db: D1Database, identity: string | null, localSignIn: boolean, env: Env) {
  if (request.method !== "POST") return problem("request", 405);
  if (!sameOrigin(request, url)) return problem("forbidden", 403);
  try {
    if (url.pathname === pilotInvitationReviewPath) return await invitationReviewResponse(db, identity, await jsonBody(request), "pilot", localSignIn, env);
    return json(workspaceSession(await acceptPilotInvitation(db, identity, await jsonBody(request)), localSignIn, env));
  } catch (error) {
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}

async function invitationReviewResponse(db: D1Database, identity: string | null, input: unknown, kind: "pilot" | "workspace", localSignIn: boolean, env: Env) {
  const result = await reviewInvitationAcceptance(db, identity, input, kind);
  return json(result.status === "accepted" ? { status: "accepted", session: workspaceSession(result.membership, localSignIn, env) } : result);
}

const workspaceInvitationPrefix = `${workspaceInvitationsPath}/`;
const workspaceMemberPrefix = `${membersPath}/`;

export function isWorkspaceMembersPath(path: string) {
  return path === membersPath || path.startsWith(workspaceMemberPrefix) || path === workspaceInvitationsPath || path.startsWith(workspaceInvitationPrefix);
}

export async function workspaceMembersResponse(request: Request, url: URL, db: D1Database, identity: string | null, localSignIn: boolean, env: Env) {
  try {
    if (url.pathname === membersPath && request.method === "GET") return json(await listWorkspaceMembers(db, identity));
    const invitationSubmission = /^\/api\/workspace-invitations\/submissions\/([0-9a-f-]{36})$/i.exec(url.pathname);
    if (invitationSubmission && request.method === "GET") return json(await reviewWorkspaceInvitationSubmission(db, identity, invitationSubmission[1]));
    if (request.method !== "POST" && request.method !== "DELETE" && request.method !== "PATCH") return problem("request", 405);
    if (!sameOrigin(request, url)) return problem("forbidden", 403);
    if (url.pathname.startsWith(workspaceMemberPrefix) && (request.method === "PATCH" || request.method === "DELETE")) {
      const segment = url.pathname.slice(workspaceMemberPrefix.length);
      if (!segment || segment.includes("/")) return problem("request", 404);
      const memberId = decodeURIComponent(segment);
      if (request.method === "PATCH") {
        return json(await changeWorkspaceMemberRole(db, identity, memberId, await jsonBody(request)));
      }
      await removeWorkspaceMember(db, identity, memberId);
      return json({ removed: true });
    }
    if (url.pathname === workspaceAcceptancePath && request.method === "POST") {
      return json(workspaceSession(await acceptWorkspaceInvitation(db, identity, await jsonBody(request)), localSignIn, env));
    }
    if (url.pathname === workspaceInvitationReviewPath && request.method === "POST") {
      return await invitationReviewResponse(db, identity, await jsonBody(request), "workspace", localSignIn, env);
    }
    if (url.pathname === workspaceInvitationsPath && request.method === "POST") {
      return json(await createWorkspaceInvitation(db, identity, await jsonBody(request), request.headers.get("Idempotency-Key") ?? undefined), 201);
    }
    if (request.method === "DELETE" && url.pathname.startsWith(workspaceInvitationPrefix)) {
      const id = url.pathname.slice(workspaceInvitationPrefix.length);
      if (/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) {
        await withdrawWorkspaceInvitation(db, identity, id);
        return json({ withdrawn: true });
      }
    }
    return problem("request", 405);
  } catch (error) {
    if (error instanceof URIError) return problem("request", 400);
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}

export function isIncomePath(path: string) {
  return path === incomePath || path.startsWith(`${incomePath}/`);
}

export async function incomeResponse(request: Request, url: URL, db: D1Database, identity: string | null) {
  const income = workspaceIncome(db, identity);
  try {
    if (url.pathname === incomePath) {
      if (request.method === "GET") {
        return json(await income.list(url.searchParams.get("month") ?? dateToday().slice(0, 7)));
      }
      if (request.method === "POST") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json(await income.record(await jsonBody(request), request.headers.get("Idempotency-Key") ?? undefined), 201);
      }
      return problem("request", 405);
    }
    const submission = /^\/api\/income\/submissions\/([0-9a-f-]{36})$/i.exec(url.pathname);
    if (submission && request.method === "GET") return json(await income.lookupSubmission(submission[1]));
    const id = url.pathname.slice(incomePath.length + 1);
    if (!isRecordId(id)) return problem("not-found", 404);
    if (request.method === "GET") return json(await income.lookup(id));
    if (request.method === "PATCH" || request.method === "DELETE") {
      if (!sameOrigin(request, url)) return problem("forbidden", 403);
      const input = await jsonBody(request);
      if (request.method === "PATCH") return json(await income.correct(id, input));
      return json(await income.delete(id, input));
    }
    return problem("request", 405);
  } catch (error) {
    if (error instanceof NegativeWalletBalance) return json({ error: error.code, balances: error.balances }, error.status);
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}

export async function transactionsResponse(request: Request, url: URL, db: D1Database, identity: string | null) {
  if (request.method !== "GET") return problem("request", 405);
  try {
    const params = url.searchParams;
    return json(await workspaceTransactions(db, identity).history(params.get("after"), {
      ...historyFilters(params),
      type: params.get("type") ?? undefined,
      wallet: params.get("wallet") ?? undefined,
    }));
  } catch (error) {
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}

export function isWalletsPath(path: string) {
  return path === walletsPath || path.startsWith(`${walletsPath}/`);
}

export function isWalletMovementPath(path: string) {
  return Boolean(walletMovementPath(path));
}

export async function walletMovementResponse(request: Request, url: URL, db: D1Database, identity: string | null) {
  const base = walletMovementPath(url.pathname);
  if (!base) return problem("not-found", 404);
  const movements = base === adjustmentsPath ? workspaceAdjustments(db, identity) :
    workspaceTransfers(db, identity, base === exchangesPath ? "exchange" : "transfer");
  try {
    if (request.method !== "GET" && !sameOrigin(request, url)) return problem("forbidden", 403);
    if (url.pathname === base && request.method === "POST") {
      return json(await movements.record(await jsonBody(request), request.headers.get("Idempotency-Key")), 201);
    }
    const path = url.pathname.slice(base.length + 1);
    const submission = /^submissions\/([0-9a-f-]{36})$/i.exec(path);
    if (submission && request.method === "GET") return json(await movements.lookupSubmission(submission[1]));
    const id = path;
    if (!isRecordId(id)) return problem("not-found", 404);
    if (request.method === "GET") return json(await movements.read(id));
    if (request.method === "PATCH") return json(await movements.correct(id, await jsonBody(request)));
    if (request.method === "DELETE") return json(await movements.remove(id, await jsonBody(request)));
    return problem("request", 405);
  } catch (error) {
    if (error instanceof NegativeWalletBalance) return json({ error: error.code, balances: error.balances }, error.status);
    if (error instanceof StaleAdjustmentPreview) return json({ error: error.code, preview: error.preview }, error.status);
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}

export async function walletsResponse(request: Request, db: D1Database, identity: string | null) {
  const url = new URL(request.url);
  try {
    if (url.pathname === `${walletsPath}/activate` && request.method === "POST") {
      if (!sameOrigin(request, url)) return problem("forbidden", 403);
      return json(await activateWallets(db, identity, await jsonBody(request), request.headers.get("Idempotency-Key")));
    }
    if (url.pathname === walletsPath) {
      if (request.method === "GET") return json(await listWallets(db, identity));
      if (request.method === "POST") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json(await createWallet(db, identity, await jsonBody(request), request.headers.get("Idempotency-Key")), 201);
      }
    } else {
      const path = url.pathname.slice(walletsPath.length + 1);
      const submission = /^lifecycle-submissions\/([0-9a-f-]{36})$/i.exec(path);
      if (submission && request.method === "GET") return json(await reviewWalletLifecycleSubmission(db, identity, submission[1]));
      if (path.endsWith("/deletion")) {
        const id = path.slice(0, -"/deletion".length);
        if (!isRecordId(id)) return problem("wallet-not-found", 404);
        const deletion = workspaceWalletDeletion(db, identity);
        if (request.method === "GET") return json(await deletion.preview(id));
        if (request.method === "DELETE") {
          if (!sameOrigin(request, url)) return problem("forbidden", 403);
          return json(await deletion.remove(id, await jsonBody(request), request.headers.get("Idempotency-Key")));
        }
        return problem("request", 405);
      }
      const match = /^([0-9a-f-]{36})(\/archive)?$/i.exec(path);
      if (!match) return problem("wallet-not-found", 404);
      const [, id, archive] = match;
      if ((archive && request.method === "PATCH") || (!archive && request.method === "DELETE")) {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json(await changeWalletLifecycle(db, identity, id, await jsonBody(request), request.headers.get("Idempotency-Key"), !archive));
      }
      if (archive) return problem("request", 405);
      if (request.method === "PATCH") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json(await editWallet(db, identity, id, await jsonBody(request), request.headers.get("Idempotency-Key")));
      }
      if (request.method === "GET") return json(await readWallet(db, identity, id, url.searchParams.get("view") !== "opening"));
    }
    return problem("request", 405);
  } catch (error) {
    if (error instanceof NegativeWalletBalance) return json({ error: error.code, balances: error.balances }, error.status);
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}

export async function debtsResponse(request: Request, url: URL, db: D1Database, identity: string | null) {
  try {
    if (url.pathname === openDebtCountPath) {
      if (request.method !== "GET") return problem("request", 405);
      return json(await readOpenDebtCount(db, identity));
    }
    const repayment = debtRepaymentRoute.exec(url.pathname);
    if (repayment) {
      const [, debtId, submissionId, repaymentId] = repayment;
      if (!isRecordId(debtId)) return problem("not-found", 404);
      if (submissionId && request.method === "GET") return json(await reviewDebtRepayment(db, identity, debtId, submissionId));
      if (repaymentId && (request.method === "PATCH" || request.method === "DELETE")) {
        if (!isRecordId(repaymentId)) return problem("not-found", 404);
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        const input = await jsonBody(request);
        return json(request.method === "DELETE"
          ? await deleteDebtRepayment(db, identity, debtId, repaymentId, input)
          : await correctDebtRepayment(db, identity, debtId, repaymentId, input, request.headers.get("Idempotency-Key") ?? undefined));
      }
      if (!submissionId && !repaymentId && request.method === "POST") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json(await recordDebtRepayment(db, identity, debtId, await jsonBody(request), request.headers.get("Idempotency-Key") ?? undefined), 201);
      }
      return problem("request", 405);
    }
    if (url.pathname.startsWith(debtSubmissionsPath)) {
      if (request.method !== "GET") return problem("request", 405);
      return json(await reviewDebtSubmission(db, identity, url.pathname.slice(debtSubmissionsPath.length)));
    }
    const details = debtDetailsRoute.exec(url.pathname);
    if (details) {
      const [, debtId, submissionId] = details;
      if (!isRecordId(debtId)) return problem("not-found", 404);
      if (request.method === "GET") return json(submissionId
        ? await reviewDebtCorrection(db, identity, debtId, submissionId)
        : await readDebt(db, identity, debtId));
      if (!submissionId && (request.method === "PATCH" || request.method === "DELETE")) {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        const input = await jsonBody(request);
        return json(request.method === "DELETE"
          ? await deleteDebt(db, identity, debtId, input)
          : await correctDebt(db, identity, debtId, input, request.headers.get("Idempotency-Key") ?? undefined));
      }
      return problem("request", 405);
    }
    if (url.pathname !== debtsPath) return problem("not-found", 404);
    if (request.method === "GET") return json(await listDebts(db, identity));
    if (request.method === "POST") {
      if (!sameOrigin(request, url)) return problem("forbidden", 403);
      return json(await recordDebt(db, identity, await jsonBody(request), request.headers.get("Idempotency-Key") ?? undefined), 201);
    }
    return problem("request", 405);
  } catch (error) {
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}

export async function monthlyBudgetResponse(request: Request, url: URL, db: D1Database, identity: string | null) {
  const month = url.searchParams.get("month");
  try {
    if (request.method === "GET") return json(await (url.searchParams.get("copy") === "previous"
      ? readPreviousMonthlyBudget(db, identity, month) : readMonthlyBudget(db, identity, month)));
    if (request.method === "PATCH") {
      if (!sameOrigin(request, url)) return problem("forbidden", 403);
      return json(await saveMonthlyBudget(db, identity, month, await jsonBody(request)));
    }
    return problem("request", 405);
  } catch (error) {
    if (error instanceof CategoryBudgetFieldError) return json({ error: error.code, categoryIds: error.categoryIds }, error.status);
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}

export async function workspaceExchangeRateResponse(request: Request, db: D1Database, identity: string | null) {
  try {
    if (request.method === "GET") return json(await readWorkspaceExchangeRate(db, identity));
    if (request.method === "PATCH") {
      if (!sameOrigin(request, new URL(request.url))) return problem("forbidden", 403);
      return json(await changeWorkspaceExchangeRate(db, identity, await jsonBody(request)));
    }
    return problem("request", 405);
  } catch (error) {
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}

export async function categoriesResponse(request: Request, db: D1Database, identity: string | null) {
  const url = new URL(request.url);
  try {
    if (url.pathname === categoriesPath) {
      if (request.method === "GET") return json(await listWorkspaceCategories(db, identity));
      if (request.method === "POST") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json(await createWorkspaceCategory(db, identity, await jsonBody(request)), 201);
      }
    } else {
      const route = /^([a-z0-9-]+)(\/archive)?$/i.exec(url.pathname.slice(categoriesPath.length + 1));
      if (!route) return problem("not-found", 404);
      if (request.method === "PATCH") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        const input = await jsonBody(request);
        return json(await (route[2] ? setWorkspaceCategoryArchived(db, identity, route[1], input) : updateWorkspaceCategory(db, identity, route[1], input)));
      }
      if (request.method === "DELETE" && !route[2]) {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        await deleteWorkspaceCategory(db, identity, route[1]);
        return json({ deleted: true });
      }
    }
    return problem("request", 405);
  } catch (error) {
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}

function historyFilters(params: URLSearchParams): Partial<ExpenseHistoryFilters> {
  return {
    note: params.get("note") ?? undefined,
    category: params.get("category") ?? undefined,
    month: params.get("month") ?? undefined,
    recorder: params.get("recorder") ?? undefined,
    status: params.get("status") ?? undefined,
  };
}

export async function expenseResponse(request: Request, domain: ReturnType<typeof householdExpenses>, env: Env) {
  const url = new URL(request.url);
  try {
    if (url.pathname === "/api/expenses") {
      if (request.method === "GET") return json(await domain.reviewMonth(url.searchParams.get("month")));
      if (request.method === "POST") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json(await domain.record(await jsonBody(request), request.headers.get("Idempotency-Key") ?? undefined), 201);
      }
      return problem("request", 405);
    }
    if (url.pathname === "/api/expenses/history") {
      if (request.method === "GET") {
        const params = url.searchParams;
        return json(await domain.history(params.get("after"), historyFilters(params)));
      }
      return problem("request", 405);
    }
    if (url.pathname === "/api/expenses/transcription") {
      if (request.method !== "POST") return problem("request", 405);
      if (!sameOrigin(request, url)) return problem("forbidden", 403);
      await domain.requireWriter();
      return json(await transcribeExpense(request, env.OPENAI_API_KEY));
    }
    const submissionRoute = /^\/api\/expenses\/submissions\/([0-9a-f-]{36})$/i.exec(url.pathname);
    if (submissionRoute && request.method === "GET") return json(await domain.lookupSubmission(submissionRoute[1]));
    const expenseRoute = /^\/api\/expenses\/([0-9a-f-]{36})$/i.exec(url.pathname);
    if (!expenseRoute) return problem("not-found", 404);
    const [, expenseId] = expenseRoute;
    if (request.method === "GET") return json(await domain.lookup(expenseId));
    if (request.method === "PATCH" || request.method === "DELETE") {
      if (!sameOrigin(request, url)) return problem("forbidden", 403);
      const input = await jsonBody(request);
      if (request.method === "PATCH") return json(await domain.correct(expenseId, input));
      return json(await domain.delete(expenseId, input));
    }
    return problem("not-found", 404);
  } catch (error) {
    if (error instanceof NegativeWalletBalance) return json({ error: error.code, balances: error.balances }, error.status);
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}
