import { isSavingsGoalsPath } from "../shared/savings-goals.ts";
import { savingsGoalsResponse } from "./savings-goals-http.ts";
import { hostedAppPath, isHostedAppPath } from "../shared/expenses.ts";
import { pilotAcceptancePath, pilotInvitationReviewPath } from "../shared/pilot-invitations.ts";
import { transactionsPath } from "../shared/transactions.ts";
import { isWalletMovementPath, walletMovementResponse } from "./http.ts";
import { workspaceExchangeRatePath } from "../shared/workspace-exchange-rate.ts";
import { isDebtsPath } from "../shared/debts.ts";
import { monthlyBudgetsPath } from "../shared/monthly-budgets.ts";
import { isCategoriesPath } from "../shared/categories.ts";
import { accessIdentity } from "./access-identity.ts";
import { householdExpenses } from "./household-expenses.ts";
import { categoriesResponse, debtsResponse, expenseResponse, type Env, incomeResponse, isIncomePath, isWorkspaceMembersPath, json, monthlyBudgetResponse, pilotInvitationResponse, problem, transactionsResponse, workspaceMembersResponse, workspaceExchangeRateResponse, workspaceSession, isWalletsPath, walletsResponse } from "./http.ts";
import { RequestError } from "./request-error.ts";
import { loadWorkspaceSession } from "./workspace-memberships.ts";

type HostedEnv = Env & { DB?: D1Database; ACCESS_ISSUER?: string; ACCESS_AUDIENCE?: string };

export default {
  async fetch(request: Request, env: HostedEnv): Promise<Response> {
    const url = new URL(request.url);
    const appPage = isHostedAppPath(url.pathname);
    const apiRoute = url.pathname === "/api" || url.pathname.startsWith("/api/");
    if (!appPage && !apiRoute) return env.ASSETS.fetch(request);

    const identity = env.DB ? await accessIdentity(request, env.ACCESS_ISSUER, env.ACCESS_AUDIENCE) : null;
    if (appPage) {
      if (!identity) {
        const landing = new URL("/", url);
        if (url.pathname !== hostedAppPath) landing.searchParams.set("returnTo", url.pathname + url.search);
        return Response.redirect(landing, 303);
      }
      const assets = await env.ASSETS.fetch(new Request(new URL("/", url), request));
      const response = new Response(assets.body, assets);
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
    if (!identity || !env.DB) return problem("sign-in", 401);
    if (url.pathname === pilotAcceptancePath || url.pathname === pilotInvitationReviewPath) return pilotInvitationResponse(request, url, env.DB, identity, false, env);
    if (isWorkspaceMembersPath(url.pathname)) return workspaceMembersResponse(request, url, env.DB, identity, false, env);

    if (url.pathname === "/api/session" && request.method === "GET") {
      try {
        return json(workspaceSession(await loadWorkspaceSession(env.DB, identity), false, env));
      } catch (error) {
        return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
      }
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
  },
};
