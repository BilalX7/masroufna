import { recordSavingsActivity, reviewActivitySubmission, reviewSavingsActivity } from "./workspace-savings-activity.ts";
import { changeSavingsActivity, ConflictingSavingsRelease, reviewSavingsCorrection } from "./workspace-savings-corrections.ts";
import { savingsGoalsPath } from "../shared/savings-goals.ts";
import { json, jsonBody, problem, sameOrigin } from "./http.ts";
import { isRecordId } from "./request-id.ts";
import { RequestError } from "./request-error.ts";
import { createSavingsGoal, editSavingsGoal, listSavingsGoals } from "./workspace-savings-goals.ts";

export async function savingsGoalsResponse(request: Request, url: URL, db: D1Database, identity: string | null) {
  try {
    if (url.pathname !== savingsGoalsPath) {
      const [id, activity, segment, action, key, ...extra] = url.pathname.slice(savingsGoalsPath.length + 1).split("/");
      if (!isRecordId(id) || extra.length) return problem("not-found", 404);
      if (activity === "activity") {
        if (!segment || !isRecordId(segment)) return problem("not-found", 404);
        if (action === "submissions" && key && request.method === "GET") {
          return json(await reviewSavingsCorrection(db, identity, id, segment, key));
        }
        if (action !== undefined) return problem("not-found", 404);
        if (request.method !== "PATCH" && request.method !== "DELETE") return problem("request", 405);
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json(await changeSavingsActivity(db, identity, id, segment, await jsonBody(request), request.method === "DELETE", request.headers.get("Idempotency-Key")));
      }
      if (activity === "contributions" || activity === "releases") {
        const kind = activity === "contributions" ? "contribution" : "release";
        if (segment === "submissions" && action && key === undefined && request.method === "GET") {
          return json(await reviewActivitySubmission(db, identity, id, action, kind));
        }
        if (segment !== undefined) return problem("not-found", 404);
        if (request.method === "GET" && kind === "contribution") return json(await reviewSavingsActivity(db, identity, id));
        if (request.method !== "POST") return problem("request", 405);
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json(await recordSavingsActivity(db, identity, id, await jsonBody(request), request.headers.get("Idempotency-Key"), kind), 201);
      }
      if (activity !== undefined) return problem("not-found", 404);
      if (request.method !== "PATCH") return problem("request", 405);
      if (!sameOrigin(request, url)) return problem("forbidden", 403);
      return json(await editSavingsGoal(db, identity, id, await jsonBody(request)));
    }
    if (request.method === "GET") return json(await listSavingsGoals(db, identity));
    if (request.method === "POST") {
      if (!sameOrigin(request, url)) return problem("forbidden", 403);
      return json(await createSavingsGoal(db, identity, await jsonBody(request), request.headers.get("Idempotency-Key")), 201);
    }
    return problem("request", 405);
  } catch (error) {
    if (error instanceof ConflictingSavingsRelease) return json({ error: error.code, release: error.release }, error.status);
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}
