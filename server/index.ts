import { hostedAppPath, type Session } from "../shared/expenses.ts";
import { accessIdentity } from "./access-identity.ts";
import { ExpenseError, householdExpenses } from "./household-expenses.ts";
import { expenseResponse, type Env, json, problem } from "./http.ts";

type HostedEnv = Env & { DB?: D1Database; ACCESS_ISSUER?: string; ACCESS_AUDIENCE?: string };

export default {
  async fetch(request: Request, env: HostedEnv): Promise<Response> {
    const url = new URL(request.url);
    const appPage = url.pathname === hostedAppPath || url.pathname === `${hostedAppPath}/`;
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

    const domain = householdExpenses(env.DB, identity);
    if (url.pathname === "/api/session" && request.method === "GET") {
      try {
        return json({ ...await domain.viewer(), localSignIn: false } satisfies Session);
      } catch (error) {
        return error instanceof ExpenseError ? problem(error.code, error.status) : problem("unavailable", 500);
      }
    }
    return expenseResponse(request, domain);
  },
};
