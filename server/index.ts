import type { Session } from "../shared/expenses.ts";
import { type Env, json, problem } from "./http.ts";

export default {
  fetch(request: Request, env: Env): Promise<Response> | Response {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/session" && request.method === "GET") {
      return json({ parent: null, parents: [], localSignIn: false } satisfies Session);
    }
    // Hosted identity verification and the production D1 binding are configured at rollout.
    if (pathname.startsWith("/api/")) return problem("sign-in", 401);
    return env.ASSETS.fetch(request);
  },
};
