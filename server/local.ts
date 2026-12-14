import type { Parent, Session } from "../shared/expenses.ts";
import { ExpenseError, householdExpenses } from "./household-expenses.ts";
import { expenseResponse, type Env, json, jsonBody, parentSession, problem, sameOrigin } from "./http.ts";

const cookie = "masroufna-local";
const testIdentities = new Map([["mom", "local-mom"], ["dad", "local-dad"]]);
const cookieAttributes = "; Path=/; HttpOnly; SameSite=Strict";
const clearCookie = { "Set-Cookie": `${cookie}=${cookieAttributes}; Max-Age=0` };

async function signedOutSession(db: D1Database): Promise<Session> {
  const { results: parents } = await db.prepare(`SELECT id, name, name_ar AS nameAr FROM household_members
    WHERE identity_id IN (?, ?) AND active = 1 AND role = 'parent' ORDER BY id`)
    .bind(...testIdentities.values()).all<Parent>();
  return { parent: null, parents, localSignIn: true };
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
      if (url.pathname === "/api/session" && request.method === "GET") {
        if (identity !== null) {
          try {
            return json(parentSession(await householdExpenses(env.DB, identity).viewer(), true, env));
          } catch (error) {
            if (!(error instanceof ExpenseError && error.code === "forbidden")) throw error;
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
        return json(parentSession(await householdExpenses(env.DB, selected).viewer(), true, env), 200, {
          "Set-Cookie": `${cookie}=${parentId}${cookieAttributes}`,
        });
      }
      if (url.pathname === "/api/local/sign-out" && request.method === "POST") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json({ parent: null, parents: [], localSignIn: true } satisfies Session, 200, clearCookie);
      }
      return expenseResponse(request, householdExpenses(env.DB, identity), env);
    } catch (error) {
      return error instanceof ExpenseError ? problem(error.code, error.status) : problem("unavailable", 500);
    }
  },
};
