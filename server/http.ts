import type { ErrorCode } from "../shared/expenses.ts";
import { ExpenseError, householdExpenses } from "./household-expenses.ts";

export interface Env {
  ASSETS: Fetcher;
}

export function json(body: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Cache-Control", "no-store");
  return Response.json(body, { status, headers });
}

export const problem = (error: ErrorCode, status: number) => json({ error }, status);

export async function jsonBody(request: Request): Promise<unknown> {
  if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") {
    throw new ExpenseError("request", 415);
  }
  try { return await request.json(); }
  catch { throw new ExpenseError("request"); }
}

export function sameOrigin(request: Request, url: URL) {
  return request.headers.get("Origin") === url.origin;
}

export async function expenseResponse(request: Request, domain: ReturnType<typeof householdExpenses>) {
  const url = new URL(request.url);
  try {
    if (url.pathname === "/api/expenses") {
      if (request.method === "GET") return json(await domain.reviewMonth(url.searchParams.get("month")));
      if (request.method === "POST") {
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json(await domain.record(await jsonBody(request)), 201);
      }
      return problem("request", 405);
    }
    const expenseId = /^\/api\/expenses\/([0-9a-f-]{36})$/i.exec(url.pathname)?.[1];
    if (expenseId && request.method === "GET") return json(await domain.lookup(expenseId));
    if (expenseId && request.method === "PATCH") {
      if (!sameOrigin(request, url)) return problem("forbidden", 403);
      return json(await domain.correct(expenseId, await jsonBody(request)));
    }
    const voidExpenseId = /^\/api\/expenses\/([0-9a-f-]{36})\/void$/i.exec(url.pathname)?.[1];
    if (voidExpenseId && request.method === "POST") {
      if (!sameOrigin(request, url)) return problem("forbidden", 403);
      return json(await domain.void(voidExpenseId, await jsonBody(request)));
    }
    return problem("not-found", 404);
  } catch (error) {
    return error instanceof ExpenseError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}
