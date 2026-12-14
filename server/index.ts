import { isHostedAppPath } from "../shared/expenses.ts";
import { pilotAcceptancePath } from "../shared/pilot-invitations.ts";
import { accessIdentity } from "./access-identity.ts";
import { ExpenseError, householdExpenses } from "./household-expenses.ts";
import { expenseResponse, type Env, json, pilotInvitationResponse, problem, workspaceSession } from "./http.ts";

type HostedEnv = Env & { DB?: D1Database; ACCESS_ISSUER?: string; ACCESS_AUDIENCE?: string };

export default {
  async fetch(request: Request, env: HostedEnv): Promise<Response> {
    const url = new URL(request.url);
    const appPage = isHostedAppPath(url.pathname);
    const apiRoute = url.pathname === "/api" || url.pathname.startsWith("/api/");
    if (!appPage && !apiRoute) return env.ASSETS.fetch(request);

    const identity = env.DB ? await accessIdentity(request, env.ACCESS_ISSUER, env.ACCESS_AUDIENCE) : null;
    if (appPage) {
      if (!identity) return Response.redirect(new URL("/", url), 303);
      const assets = await env.ASSETS.fetch(new Request(new URL("/", url), request));
      const response = new Response(assets.body, assets);
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
    if (!identity || !env.DB) return problem("sign-in", 401);
    if (url.pathname === pilotAcceptancePath) return pilotInvitationResponse(request, url, env.DB, identity, false, env);

    const domain = householdExpenses(env.DB, identity);
    if (url.pathname === "/api/session" && request.method === "GET") {
      try {
        return json(workspaceSession(await domain.session(), false, env));
      } catch (error) {
        return error instanceof ExpenseError ? problem(error.code, error.status) : problem("unavailable", 500);
      }
    }
    return expenseResponse(request, domain, env);
  },
};
