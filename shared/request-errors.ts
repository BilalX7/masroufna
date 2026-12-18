import type { PilotInviteError } from "./pilot-invitations.ts";

export type ErrorCode = "sign-in" | "forbidden" | "not-found" | "amount" | "currency" |
  "rate" | "category" | "income-category" | "payer" | "payment-date" | "income-date" | "billing-months" | "note" | "month" | "request" | "unavailable" | "conflict" |
  "voided" | "invite-email" | "invite-role" | "invite-not-pending" | "member-role" | "member-unavailable" | "workspace-access-lost" | PilotInviteError;
