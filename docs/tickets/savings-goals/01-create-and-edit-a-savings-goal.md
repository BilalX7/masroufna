# Ticket 01 — Create and edit a Savings Goal

## What this ticket delivers

Workspace members can open **Goals** on desktop or in the mobile tab bar. Owners and Editors can create a goal and change its name, currency, target, or optional deadline. Viewers can review the same goals. A new goal shows zero saved and stays open after its deadline passes. When a goal lacks a matching active Wallet, the page explains the requirement and gives the Owner a route to Wallet setup or management.

The reviewed implementation spans `64dc2a0..c5ed655`, with the feature in `a6bb8af` and review fixes in `c5ed655`. [Ticket 01](../../../.scratch/savings-goals/issues/01-create-and-edit-a-savings-goal.md) · [Savings Goals spec](../../../.scratch/savings-goals/spec.md) · [ADR 0015](../../adr/0015-earmark-wallet-funds-for-savings-goals.md)

## How the pieces connect

| Role | Files | What to look for |
| --- | --- | --- |
| Navigation and screen | `src/App.tsx`, `src/components/AppNavigation.tsx`, `src/SavingsGoalsScreen.tsx` | Goals occupies the approved mobile tab, and Wallets is in **More** on mobile. The form, progress cards, and feedback reuse the app's existing visual patterns. |
| Browser and Worker contract | `src/api.ts`, `shared/savings-goals.ts`, `server/savings-goals-http.ts` | The screen reads the Workspace Goals overview. Create sends an idempotency key, while edit sends the revision displayed when the draft opened. |
| Persistence and access | `server/workspace-savings-goals.ts`, `db/migrations/0038-savings-goals.sql` | SQLite stores the target as an exact decimal string. The Worker resolves active Membership and scopes each query to the authenticated Workspace. Writes check the current role again in SQL. |
| Verification | `test/household-expenses.test.ts` | Authenticated Worker requests exercise exact USD and LBP targets, invalid inputs, optional dates, stale edits, disabled Membership, and access from a second Workspace. |

For example, an Editor can create a goal for USD 1,250.05 before the Owner sets up Wallet tracking. The server returns the exact target and zero saved. If the household decides to save in LBP, the Editor can edit the currency and target together. If another account has already updated the goal, the revision check rejects the stale edit and the feedback dialog lets the Editor review the latest details with the draft still open.

## Decisions and review

- A deadline is a calendar date. Review caught a browser edge case where an incomplete date looks empty to JavaScript. The form now checks the native input's validity before treating a blank value as an intentional omission.
- Create requests with the same submission key and unchanged input resolve to the same goal. Browser verification simulated losing the response after the Worker saved the goal, then reviewed and retried the draft. The goal appeared once.
- The existing decimal parser supports both currencies and Arabic numeral entry. The form, API, and displayed amounts use the same money conventions.
- The spec places Wallet earmarking and the first-contribution currency lock in Ticket 02. ADR 0015 explains why earmarks are separate from Wallet Movements and cash flow.

The rendered Goals page, forms, navigation, and feedback were checked in English and Arabic at desktop and mobile sizes against the design handoff, the Lovable Goals route, and the shared layout and dialog screenshots. [Design handoff](../../design/DESIGN_HANDOFF.md)
