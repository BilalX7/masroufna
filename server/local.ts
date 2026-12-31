import { isSavingsGoalsPath } from "../shared/savings-goals.ts";
import { savingsGoalsResponse } from "./savings-goals-http.ts";
import { isHostedAppPath, type Member, type Session } from "../shared/expenses.ts";
import { pilotAcceptancePath, pilotDemoAccounts, pilotInvitationReviewPath } from "../shared/pilot-invitations.ts";
import { workspaceDemoAccounts } from "../shared/workspace-invitations.ts";
import { transactionsPath } from "../shared/transactions.ts";
import { isWalletMovementPath, walletMovementResponse } from "./http.ts";
import { workspaceExchangeRatePath } from "../shared/workspace-exchange-rate.ts";
import { isDebtsPath } from "../shared/debts.ts";
import { monthlyBudgetsPath } from "../shared/monthly-budgets.ts";
import { isCategoriesPath } from "../shared/categories.ts";
import { householdExpenses } from "./household-expenses.ts";
import { categoriesResponse, debtsResponse, expenseResponse, type Env, incomeResponse, isIncomePath, isWorkspaceMembersPath, json, jsonBody, monthlyBudgetResponse, pilotInvitationResponse, problem, sameOrigin, transactionsResponse, workspaceMembersResponse, workspaceExchangeRateResponse, workspaceSession, isWalletsPath, walletsResponse } from "./http.ts";
import { RequestError } from "./request-error.ts";
import { activeMembershipFilter, loadWorkspaceSession, membershipSignInIdentity } from "./workspace-memberships.ts";

const cookie = "masroufna-local";
const demoInvitationAccounts = { ...pilotDemoAccounts, ...workspaceDemoAccounts };
const testIdentities = new Map([
  ["mom", "local-mom"], ["dad", "local-dad"], ["viewer", "local-viewer"],
  ...Object.entries(demoInvitationAccounts).map(([id, account]): [string, string] => [id, `access:${account.email}`]),
]);
const accountIds = new Map(Array.from(testIdentities, ([id, identity]) => [identity, id]));
const cookieAttributes = "; Path=/; HttpOnly; SameSite=Strict";
const clearCookie = { "Set-Cookie": `${cookie}=${cookieAttributes}; Max-Age=0` };

async function signedOutSession(db: D1Database): Promise<Session> {
  const placeholders = Array.from(testIdentities, () => "?").join(", ");
  const { results } = await db.prepare(`SELECT name, name_ar AS nameAr, ${membershipSignInIdentity} AS identity FROM household_members
    WHERE ${membershipSignInIdentity} IN (${placeholders}) AND ${activeMembershipFilter} ORDER BY id`)
    .bind(...testIdentities.values()).all<Omit<Member, "id"> & { identity: string }>();
  const parents = results.map(({ identity, ...member }) => ({ ...member, id: accountIds.get(identity)! }));
  return { parent: null, parents, localSignIn: true };
}

export default {
  async fetch(request: Request, env: Env & { DB: D1Database }): Promise<Response> {
    const url = new URL(request.url);
    if (isHostedAppPath(url.pathname)) return env.ASSETS.fetch(new Request(new URL("/", url), request));
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return problem("forbidden", 403);
    const cookieValue = request.headers.get("Cookie")?.split(";").map(value => value.trim())
      .find(value => value.startsWith(`${cookie}=`))?.slice(cookie.length + 1);
    const identity = cookieValue ? testIdentities.get(cookieValue) ?? null : null;
    if (url.pathname === pilotAcceptancePath || url.pathname === pilotInvitationReviewPath) return pilotInvitationResponse(request, url, env.DB, identity, true, env);
    if (isWorkspaceMembersPath(url.pathname)) return workspaceMembersResponse(request, url, env.DB, identity, true, env);
    try {
      if (url.pathname === "/api/session" && request.method === "GET") {
        if (identity !== null) {
          try {
            return json(workspaceSession(await loadWorkspaceSession(env.DB, identity), true, env));
          } catch (error) {
            if (!(error instanceof RequestError && error.code === "forbidden")) throw error;
          }
        }
        return json(await signedOutSession(env.DB), 200, cookieValue ? clearCookie : undefined);
      }
      if (url.pathname === "/api/local/sign-in" && request.method === "POST") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        const body = await jsonBody(request);
        const parentId = body && typeof body === "object" && "parentId" in body ? body.parentId : null;
        const selected = typeof parentId === "string" ? testIdentities.get(parentId) : undefined;
        if (!selected) return problem("forbidden", 403);
        const headers = { "Set-Cookie": `${cookie}=${parentId}${cookieAttributes}` };
        try {
          return json(workspaceSession(await loadWorkspaceSession(env.DB, selected), true, env), 200, headers);
        } catch (error) {
          if (!(error instanceof RequestError && error.code === "forbidden" && typeof parentId === "string" && Object.hasOwn(demoInvitationAccounts, parentId))) throw error;
          return json(await signedOutSession(env.DB), 200, headers);
        }
      }
      if (url.pathname === "/api/local/sign-out" && request.method === "POST") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json({ parent: null, parents: [], localSignIn: true } satisfies Session, 200, clearCookie);
      }
      if (isIncomePath(url.pathname)) return incomeResponse(request, url, env.DB, identity);
      if (url.pathname === transactionsPath) return transactionsResponse(request, url, env.DB, identity);
      if (isWalletMovementPath(url.pathname)) return walletMovementResponse(request, url, env.DB, identity);
      if (isWalletsPath(url.pathname)) return walletsResponse(request, env.DB, identity);
      if (url.pathname === workspaceExchangeRatePath) return workspaceExchangeRateResponse(request, env.DB, identity);
      if (isSavingsGoalsPath(url.pathname)) return savingsGoalsResponse(request, url, env.DB, identity);
      if (isDebtsPath(url.pathname)) return debtsResponse(request, url, env.DB, identity);
      if (url.pathname === monthlyBudgetsPath) return monthlyBudgetResponse(request, url, env.DB, identity);
      if (isCategoriesPath(url.pathname)) return categoriesResponse(request, env.DB, identity);
      return expenseResponse(request, householdExpenses(env.DB, identity), env);
    } catch (error) {
      return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
    }
  },
};
