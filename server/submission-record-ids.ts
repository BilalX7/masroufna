import type { Membership } from "./workspace-memberships.ts";
import { RequestError } from "./request-error.ts";

export async function submissionRecordId(kind: "expense" | "savings-goal" | "savings-contribution" | "savings-release" | "savings-correction" | "debt" | "debt-repayment" | "debt-correction" | "income" | "transfer" | "exchange" | "adjustment" | "workspace-invitation" | "wallet" | "wallet-activation" | "wallet-edit" | "wallet-lifecycle", actor: Membership, submissionId: string): Promise<string> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId)) throw new RequestError("request");
  // Preserve the existing Expense identity encoding. Other submissions use separate namespaces.
  const scope = [actor.workspaceId, actor.id, submissionId.toLowerCase()];
  if (kind !== "expense") scope.unshift(kind);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(scope)));
  const bytes = new Uint8Array(digest).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
