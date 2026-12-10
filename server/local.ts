import type { Session } from "../shared/expenses.ts";
import { ExpenseError, householdExpenses } from "./household-expenses.ts";
import { expenseResponse, type Env, json, jsonBody, problem, sameOrigin } from "./http.ts";

const cookie = "masroufna-local";
const testIdentities = new Map([["mom", "local-mom"], ["dad", "local-dad"]]);
const cookieAttributes = "; Path=/; HttpOnly; SameSite=Strict";

async function localSession(db: D1Database, identity: string | null): Promise<Session> {
  const { parent, parents } = await householdExpenses(db, identity ?? "local-mom").viewer();
  return { parent: identity ? parent : null, parents, localSignIn: true };
}

export default {
  async fetch(request: Request, env: Env & { DB: D1Database }): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return problem("forbidden", 403);
    const cookieValue = request.headers.get("Cookie")?.split(";").map(value => value.trim())
      .find(value => value.startsWith(`${cookie}=`))?.slice(cookie.length + 1);
    const identity = cookieValue ? testIdentities.get(cookieValue) ?? null : null;
    try {
      if (url.pathname === "/api/session" && request.method === "GET") return json(await localSession(env.DB, identity));
      if (url.pathname === "/api/local/sign-in" && request.method === "POST") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        const body = await jsonBody(request);
        const parentId = body && typeof body === "object" && "parentId" in body ? body.parentId : null;
        const selected = typeof parentId === "string" ? testIdentities.get(parentId) : undefined;
        if (!selected) return problem("forbidden", 403);
        return json(await localSession(env.DB, selected), 200, { "Set-Cookie": `${cookie}=${parentId}${cookieAttributes}` });
      }
      if (url.pathname === "/api/local/sign-out" && request.method === "POST") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json(await localSession(env.DB, null), 200, { "Set-Cookie": `${cookie}=${cookieAttributes}; Max-Age=0` });
      }
      return expenseResponse(request, householdExpenses(env.DB, identity));
    } catch (error) {
      return error instanceof ExpenseError ? problem(error.code, error.status) : problem("unavailable", 500);
    }
  },
};
