import type { PilotInviteError } from "./pilot-invitations.ts";

export type ErrorCode = "sign-in" | "forbidden" | "not-found" | "expense-submission-used" | "income-submission-used" | "amount" | "currency" |
  "rate" | "category" | "income-category" | "category-name" | "category-name-taken" | "category-icon" | "category-color" | "category-unavailable" | "category-last-active" | "category-current-reference" | "category-correction-reference" | "payer" | "payment-date" | "income-date" | "billing-months" | "note" | "month" | "request" | "unavailable" | "conflict" |
  "voided" | "invite-email" | "invite-role" | "invite-not-pending" | "invite-submission-used" | "member-role" | "member-unavailable" | "workspace-access-lost" | PilotInviteError;
