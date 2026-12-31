# Ticket 02 — Accept a Pilot Invitation and record an Expense

## 1. What this ticket delivers

A pilot operator can issue a private link for an approved email and withdraw it before acceptance. The recipient signs in with that email and accepts the invitation to open a private Workspace as its sole Owner. They can immediately record an Expense and find it in their monthly view or ledger. [Ticket 02](../../../.scratch/workspace-and-permissions/issues/02-accept-pilot-invitation-and-record-expense.md) · [Workspace and permissions spec](../../../.scratch/workspace-and-permissions/spec.md)

The implementation commit is `4baf186`, based on `6849c6e` from Ticket 01. The follow-up commit records the review fixes and verification. The Lovable prototype has no invitation screen, so the invitation uses the existing header treatment, typography, card surfaces, and interaction styles. [Ticket 01 learning note](01-open-existing-household-as-workspace.md) · [Design handoff](../../design/DESIGN_HANDOFF.md)

## 2. Files changed

| Area | Files | What changed |
| --- | --- | --- |
| Operator | `scripts/pilot-invitation.mjs`, `package.json`, `README.md` | Added the `pilot:invite` command to issue and withdraw an invitation. It prints the private link, the operator's invitation ID, and the expiry. |
| Storage | `db/migrations/0006-pilot-invitations.sql`, `db/local-parents.sql` | Backfills Workspace IDs from current records. Adds the invitations table, separates sign-in identity from new historical member IDs, and allows at most one active Membership for any sign-in identity. |
| Acceptance | `server/pilot-invitations.ts`, `server/index.ts`, `server/local.ts`, `server/http.ts` | Uses the verified identity to redeem the token. Writes the Workspace, Owner Membership, and consumed invitation together. The local adapter has two fixed demo identities for checking the invitation flow. |
| Membership | `server/workspace-memberships.ts`, `server/household-expenses.ts` | Uses a shared active Membership check and session loader. New Owners use the existing Expense entry and history APIs. |
| UI | `src/PilotInvitation.tsx`, `src/App.tsx`, `src/api.ts`, `src/copy.ts`, `src/styles.css` | Adds the localized invitation and recovery screen, keeps the token across sign-in on the same tab, and opens the Owner's monthly view when acceptance succeeds. |
| Verification | `test/household-expenses.test.ts` | Exercises the Worker request boundary and local D1 for email matching, denial, expiry, withdrawal, retries, competing requests, rollback, and first Expense entry. |

## 3. How the pieces connect

1. The operator command generates a random token and stores its hash, the invited email, and the expiry in D1. The recipient gets the token in the URL fragment. The browser holds it during sign-in and removes it after acceptance.
2. The hosted Worker takes the identity from the verified Cloudflare Access assertion. The acceptance POST checks the origin and matches that identity to the stored invitation. The same code runs against the two fixed local demo identities for verification.
3. D1 checks the invitation's expiry at write time. A batch creates the Workspace and active Owner Membership and consumes the invitation together. A repeated request for the accepted invitation can return the same active Membership. A competing invitation for the same account leaves the existing Workspace and pending invitation intact.
4. The browser gets an Owner session and opens Home. The Owner's first Expense uses the same separate Expense and Payment records as an existing Workspace. [Expense storage ADR](../../adr/0003-store-expenses-and-payments-separately.md) · [Payment amount and rate ADR](../../adr/0001-preserve-payment-amounts-and-rate.md)

The operator command defaults to seven days for a link (**reason not recorded**). The hosted pilot uses the approved recipient's email in the Cloudflare Access policy. The local browser walkthrough uses the two fixed test accounts, and live hosted sign-in is part of Ticket 05. [Operator instructions](../../../README.md#pilot-invitations) · [Hosted pilot ticket](../../../.scratch/workspace-and-permissions/issues/05-verify-hosted-pilot-with-sample-records.md)

## 4. Review

### Standards

The review identified one documented design mismatch and three maintainability concerns. The invitation now uses the shared fade and slide entrance and button press feedback for browsers that allow motion. The invitation and app reuse the same language switch. Membership authorization, session loading, and request errors are shared across the invitation and Expense flows.

### Spec

The review found an expiry race when the Worker clock was captured before the database write. Expiry and the error response now use D1's clock. A regression test proves an expired invitation cannot succeed even when the request handler's clock still reads an earlier time.

## 5. Verification

TypeScript, the full suite of 36 tests, and the production build passed. Chromium walked through invitation acceptance, wrong-account recovery, and the resulting Owner's Expense ledger at 390 px and 1440 px in English LTR and Arabic RTL. The walkthrough recorded an Expense, checked the withdrawn and existing-Workspace screens, and compared the invitation card with Lovable's shared empty-state treatment. The local operator command also refused to withdraw an accepted invitation.
