import type { PilotInviteError } from "./pilot-invitations.ts";

export type ErrorCode = "sign-in" | "forbidden" | "not-found" | "expense-submission-used" | "income-submission-used" | "amount" | "currency" |
  "goal-name" | "goal-deadline" | "goal-currency-locked" | "goal-currency-changed" | "contribution-capacity" | "contribution-conflict" | "contribution-submission-used" | "wallet-savings-earmarked" | "release-exceeds-earmark" | "release-submission-used" | "release-conflict" | "savings-release-conflict" | "savings-activity-capacity" | "savings-submission-deleted" |
  "debt-submission-deleted" | "debt-correction-below-repaid" | "debt-repayment-terms-locked" | "debt-repayment-date" | "debt-repayment-over-balance" | "debt-other-party" | "debt-direction" | "debt-due-date" | "budget-category-unavailable" | "category-budget-reference" |
  "wallet-currency-referenced" | "wallet-currency-review" | "wallet-opening-reason" |
  "wallet-archive-nonzero" | "wallet-replacement-required" | "wallet-replacement-unavailable" | "wallet-delete-referenced" | "wallet-submission-gone" |
  "transfer-pair" | "transfer-currency" | "transfer-date" | "transfer-opening" | "transfer-submission-used" | "transfer-submission-gone" |
  "exchange-currency" | "exchange-received" | "exchange-currency-changed" |
  "adjustment-count" | "adjustment-reason" | "adjustment-zero" | "adjustment-stale" | "adjustment-submission-used" | "adjustment-submission-gone" |
  "rate" | "category" | "income-category" | "category-name" | "category-name-taken" | "category-icon" | "category-color" | "category-unavailable" | "category-last-active" | "category-current-reference" | "category-correction-reference" | "payer" | "payment-date" | "income-date" | "billing-months" | "note" | "month" | "request" | "unavailable" | "conflict" |
  "wallet-name" | "wallet-name-taken" | "wallet-type" | "wallet-opening-balance" | "wallet-default-taken" | "wallet-tracking-inactive" | "wallet-submission-used" | "wallet-not-found" | "wallet-required" | "wallet-unavailable" | "wallet-opening-inclusion" | "wallet-negative-balance" | "voided" | "invite-email" | "invite-role" | "invite-not-pending" | "invite-submission-used" | "member-role" | "member-unavailable" | "workspace-access-lost" | PilotInviteError;
