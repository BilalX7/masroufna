import { recordSavingsContribution, reviewContributionSubmission, reviewSavingsContributions } from "./workspace-savings-contributions.ts";
import { savingsGoalsPath } from "../shared/savings-goals.ts";
import { json, jsonBody, problem, sameOrigin } from "./http.ts";
import { isRecordId } from "./request-id.ts";
import { RequestError } from "./request-error.ts";
import { createSavingsGoal, editSavingsGoal, listSavingsGoals } from "./workspace-savings-goals.ts";

export async function savingsGoalsResponse(request: Request, url: URL, db: D1Database, identity: string | null) {
  try {
    if (url.pathname !== savingsGoalsPath) {
      const [id, activity, submissions, key, ...extra] = url.pathname.slice(savingsGoalsPath.length + 1).split("/");
      if (!isRecordId(id) || extra.length) return problem("not-found", 404);
      if (activity === "contributions") {
        if (submissions === "submissions" && key && request.method === "GET") {
          return json(await reviewContributionSubmission(db, identity, id, key));
        }
        if (submissions !== undefined) return problem("not-found", 404);
        if (request.method === "GET") return json(await reviewSavingsContributions(db, identity, id));
        if (request.method !== "POST") return problem("request", 405);
        if (!sameOrigin(request, url)) return problem("forbidden", 403);
        return json(await recordSavingsContribution(db, identity, id, await jsonBody(request), request.headers.get("Idempotency-Key")), 201);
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
    return error instanceof RequestError ? problem(error.code, error.status) : problem("unavailable", 500);
  }
}
