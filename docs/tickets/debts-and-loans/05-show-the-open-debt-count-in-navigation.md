# Ticket 05 — Show the open Debt count in navigation

## 1. What this ticket delivers

The **Debts** navigation item shows a red badge for the current Workspace count of Debts with a positive Remaining Debt Balance. It counts both **We owe** and **Owed to us**, includes Viewers, and hides at zero. On mobile, the badge sits on **More** while the menu is closed and beside **Debts** while it is open.

The implementation is `e6516a7`, with review fixes in `45e3140`, based on `2ae98e5`. [Ticket 05](../../../.scratch/debts-and-loans/issues/05-show-the-open-debt-count-in-navigation.md) · [Debts and Loans specification](../../../.scratch/debts-and-loans/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Worker | `server/workspace-debts.ts`, `server/http.ts`, `shared/debts.ts` | Adds an authenticated count endpoint that checks active Membership and returns the Workspace ID and number of open Debts. |
| Client | `src/api.ts`, `src/App.tsx`, `src/components/AppNavigation.tsx` | Scopes the badge to the signed-in Workspace and refreshes it after Debt activity, on returning to the app, and while the tab remains visible. |
| Presentation | `src/copy.ts`, `src/styles.css`, `src/components/AppNavigation.tsx` | Adds the localized accessible description, positions the badge alongside the responsive navigation items, and uses the shared destructive color tokens. |
| Tests | `test/household-expenses.test.ts` | Exercises the count through the Worker with both directions, exact native amounts, Viewer access, Workspace isolation, settlement, reopening, and deletion. |

## 3. How the pieces connect

1. The Worker resolves the caller to an active Membership and scopes the read to that Workspace. It compares the agreed amount and saved repayment sum in exact minor units. Each Debt with a positive balance adds one to the count.
2. The navigation checks the response Workspace ID before showing the badge. Debt operations refresh the count, and a visible tab also checks every 30 seconds so activity from other members appears while the tab remains open. Returning to a hidden tab refreshes it immediately.
3. The same visible count is rendered beside Debts on desktop and in mobile More. With More closed, its trigger presents the badge and a localized accessible description. [Design handoff](../../design/DESIGN_HANDOFF.md)

## 4. Review and verification

- The standards review led to the semantic foreground color and removed redundant route matching. The spec review led to refreshing the count while the page remains visible.
- The Worker test verified a count of two with open Debts in opposite directions and a settled Debt excluded. It also checked a remaining LBP amount of `0.01`, updates after settling and reopening, and zero after the last open Debt was deleted.
- The English and Arabic browser walkthrough covered desktop and mobile navigation, zero-state hiding, Viewer access, and badge updates after recording, correcting, and deleting. A separate browser check verified that a Viewer sees another member’s update without switching away, and that hidden tabs do not poll.
