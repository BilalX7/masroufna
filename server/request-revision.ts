import { RequestError } from "./request-error.ts";

export function requireReviewedRevision(input: unknown, currentRevision: number): number {
  const revision = input && typeof input === "object" && "revision" in input ? input.revision : undefined;
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0) throw new RequestError("request");
  if (revision !== currentRevision) throw new RequestError("conflict", 409);
  return revision;
}
