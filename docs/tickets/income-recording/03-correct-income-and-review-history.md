# Income Ticket 03 — Correct Income and review history

## 1. What the ticket delivers

An Owner or Editor can correct the amount, currency, Income Date, Note, or Income Rate on a shared Income entry. Active members can review the old values, who made the Correction, and when. The Recorder remains attached to the entry. The implementation is in `e936280`. The review fixes are in `4d3fddf`. [Ticket 03](../../../.scratch/income-recording/issues/03-correct-income-and-review-history.md) · [Income Recording spec](../../../.scratch/income-recording/spec.md)

## 2. Files changed

| Area | What changed |
| --- | --- |
| Income screen and form | Details open the prefilled form for writers. Saving returns to the month of the saved Income Date. The history panel is readable by Viewers. [Income screen](../../../src/IncomeScreen.tsx) · [Income form](../../../src/IncomeForm.tsx) · [Correction history](../../../src/CorrectionHistory.tsx) |
| Worker and API | The details response includes the current revision and history. A Correction submits the reviewed revision through PATCH. [Worker routing](../../../server/http.ts) · [Workspace Income](../../../server/workspace-income.ts) · [Income types](../../../shared/income.ts) |
| D1 and tests | Existing entries start at revision zero. Each changed save writes the new values and one history row in the same batch. [Migration](../../../db/migrations/0010-income-corrections.sql) · [Worker tests](../../../test/household-expenses.test.ts) |
| Review | Income and Expenses share revision validation and the history presentation for prior rates and Notes. The history and Correction buttons follow the handoff's tabular monetary typography and interaction styling. [Revision validation](../../../server/request-revision.ts) · [Correction history](../../../src/CorrectionHistory.tsx) |

## 3. How the pieces connect

Mom records 895,000 LBP received on November 30 at a confirmed rate of 89,500 LBP per USD. Dad opens the entry at revision zero and switches to USD. The form clears the amount, so Dad enters 10.50 USD, and he changes the Income Date to December 1. The Worker checks his current Membership and the revision, then saves both the updated entry and a Correction. December lists 10.50 USD and November excludes it. A Viewer can open December’s entry and see the old LBP amount, rate, and November 30 date, with Dad credited for the Correction and Mom still shown as Recorder. [Income form](../../../src/IncomeForm.tsx) · [Workspace Income](../../../server/workspace-income.ts) · [Correction history](../../../src/CorrectionHistory.tsx)

## 4. Decisions made

| Decision | Rationale |
| --- | --- |
| Preserve the saved LBP rate on subsequent edits. Require a rate when changing from USD to LBP. | The spec calls for keeping the saved rate unless the member changes it. Save confirms the rate shown for an LBP entry. [Income Recording spec](../../../.scratch/income-recording/spec.md) · [ADR 0001](../../adr/0001-preserve-payment-amounts-and-rate.md) |
| Keep the previous amount and currency together when either changes. | **Inferred:** A number needs its currency for a member to interpret the previous value. The rate, date, and Note are stored in history when each changes. [Workspace Income](../../../server/workspace-income.ts) · [ADR 0004](../../adr/0004-preserve-values-on-correction.md) |
| Require the reviewed revision and an active writer when the batch runs. | The revision makes a stale form observable even when two requests start together. The Membership check applies a role change that reaches D1 before the pending save. [Income Recording spec](../../../.scratch/income-recording/spec.md) · [Workspace Income](../../../server/workspace-income.ts) |
| Store the correcting Membership ID. | Removal ends the member’s access and preserves the Membership row for historical attribution. A continuing member can still see who recorded and corrected the entry. [Workspace Memberships](../../../server/workspace-memberships.ts) · [ADR 0004](../../adr/0004-preserve-values-on-correction.md) |
| Reuse the existing Income dialog and the Expense history layout. | The approved reference uses a rounded dialog with amount and currency together and pairs rate with date. **Inferred:** The expandable history follows the production Expense pattern so members encounter a familiar interface. [Design handoff](../../design/DESIGN_HANDOFF.md) · [Expense dialog reference](../../design/lovable-reference/src/components/app/add-expense.tsx) |

## 5. Tests and their limits

| Test or check | Rule it demonstrates |
| --- | --- |
| Cross-month Correction | Moving an Income Date from November 30 to December 1 moves the entry into December. The history preserves the old date and other changed values. |
| Currency and rate Correction | USD to LBP requires a valid rate, LBP to USD clears the rate, and an omitted rate on an existing LBP entry preserves its saved value. |
| Membership and Workspace boundaries | Writers can correct Income. Viewers can read history. Demotion and removal revoke later write access and preserve attribution. Another Workspace cannot correct the entry. |
| Simultaneous and identical saves | Two Corrections against the same revision cannot both succeed. Saving equal normalized values against the current revision adds no history. |
| Failed update | A D1 trigger that aborts the Income update also rolls back the history insert. |

All 55 tests, TypeScript checks, and the production build passed after review. The tests exercise the actual local Worker request boundary with migrated D1. [Worker tests](../../../test/household-expenses.test.ts)

Chromium at 360 and 1440 pixels verified the prefilled form, currency and date changes, the updated month list, and writer and Viewer history in English LTR and Arabic RTL. The mobile walkthrough also verified stale-save recovery. The rendered form was compared with the Lovable handoff and screenshots. These checks used an isolated local Worker and D1 database. Hosted sessions and physical phones remain unverified.

## 6. What carries forward

Income details expose the revision required by the later Delete confirmation. The history rows already reference Income with cascade deletion, so removing a confirmed entry can remove its history in the same operation. Ticket 04 defines the confirmation and the delete request. [Ticket 04](../../../.scratch/income-recording/issues/04-delete-mistaken-income.md) · [Migration](../../../db/migrations/0010-income-corrections.sql) · [ADR 0005](../../adr/0005-permanently-delete-expenses.md)

## 7. Concepts to know before changing the code

| Concept | What to look for |
| --- | --- |
| Reviewed revision | The revision is the current saved version of the entry. A Correction supplies the version the member reviewed. [Revision validation](../../../server/request-revision.ts) |
| Atomic batch | D1 runs the history insert and Income update together. The update targets the Income linked to the newly inserted history row. [Workspace Income](../../../server/workspace-income.ts) |
| Correction attribution | The history refers to the correcting Membership. Inactive Membership rows can still supply historical names and IDs. [Workspace Memberships](../../../server/workspace-memberships.ts) |

## 8. Quiz

1. Why does the Correction that changes currency clear the amount field?
2. Why does Dad’s Correction use the revision he opened?
3. What can a Viewer still see after Dad loses Workspace access?

### Answers

1. The old number was entered for the old currency. The member enters the correct amount for the new currency.
2. The Worker can tell whether another request changed the entry since Dad reviewed it and reject the stale save.
3. The Viewer can still read the entry and see Dad’s attribution on its Correction, because the history refers to the retained Membership.
