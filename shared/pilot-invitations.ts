import type { SignedInSession } from "./expenses.ts";

export const pilotAcceptancePath = "/api/pilot-invitations/accept";
export const pilotInvitationReviewPath = "/api/pilot-invitations/review";
export const pilotFragment = "pilot";

export const pilotDemoAccounts = {
  pilot: { email: "pilot@example.test", en: "Pilot recipient", ar: "المدعو للتجربة" },
  "pilot-other": { email: "pilot-other@example.test", en: "Other test account", ar: "حساب تجريبي آخر" },
} as const;

export type PilotInviteError = "invite-invalid" | "invite-wrong-account" | "invite-expired" |
  "invite-withdrawn" | "invite-used" | "already-in-workspace";
export type InvitationAcceptanceReview = { status: "pending" } | { status: "accepted"; session: SignedInSession };
