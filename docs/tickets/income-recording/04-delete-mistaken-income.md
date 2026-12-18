# Income Ticket 04 — Delete mistaken Income

## 1. What the ticket delivers

An Owner or Editor can confirm Delete from Income details to permanently remove a mistaken or duplicate entry and its Correction history from live records. The confirmation identifies the original amount, currency, and Income Date. A Viewer can still read Income details and history. The implementation is in `b400313` and the review fixes are in `0677a46`. [Ticket 04](../../../.scratch/income-recording/issues/04-delete-mistaken-income.md) · [Income Recording spec](../../../.scratch/income-recording/spec.md)

## 2. Files changed

| Area | What changed |
| --- | --- |
| Income details | Writers can open Delete, review the current original values and Note, cancel, or confirm. Success returns to the list for the selected month. [Income screen](../../../src/IncomeScreen.tsx) |
| Shared confirmation | Income and Expense use one bilingual confirmation component with a destructive action, a Cancel action, and a refresh path after a stale request. The reviewed Income supplies the appropriate copy and values. [Delete action](../../../src/DeleteRecordAction.tsx) · [Expense adapter](../../../src/DeleteExpenseAction.tsx) · [Translations](../../../src/copy.ts) |
| Worker and API | A DELETE request passes the reviewed revision. The Worker validates the active Membership and same-origin request, and the database write matches the Workspace, entry, revision, and active writer. [API](../../../src/api.ts) · [HTTP routing](../../../server/http.ts) · [Workspace Income](../../../server/workspace-income.ts) |
| D1 and tests | The foreign key introduced in Ticket 03 cascades deletion to Correction history. Tests exercise permanent removal, stale revisions, current Membership, Workspace privacy, and concurrent Correction. [Migration](../../../db/migrations/0010-income-corrections.sql) · [Worker tests](../../../test/household-expenses.test.ts) |

## 3. How the pieces connect

Mom records 100 USD received on November 30. Dad corrects it to 110 USD, creating revision 1 and a Correction that preserves the previous 100 USD. Mom opens Income details and selects Delete income. The dialog shows 110 USD and November 30. Cancel closes the dialog and Dad's Correction remains readable.

When Mom confirms, the browser sends DELETE with revision 1. The Worker checks her Membership, finds the Income in her Workspace, and checks the reviewed revision. D1 deletes the Income and its Correction history together. The browser closes the details and fetches the November list again. The removed entry is unavailable through its former ID.

If Dad changes the amount to 125 USD while Mom's confirmation is open, revision 2 replaces revision 1. Mom's pending Delete receives a conflict, and the confirmation requires a refresh. She can then review the new amount and open a fresh confirmation. If Dad already deleted the entry, the refresh instead displays the unavailable state. [Income screen](../../../src/IncomeScreen.tsx) · [Workspace Income](../../../server/workspace-income.ts)

## 4. Decisions made

| Decision | Rationale |
| --- | --- |
| Delete the Income directly and let the existing foreign key cascade to its Correction history. | The spec requires permanent removal of both from live records. **Inferred:** The cascade enforces that requirement in a single database operation and avoids a separate cleanup request. [ADR 0005](../../adr/0005-permanently-delete-expenses.md) · [Migration](../../../db/migrations/0010-income-corrections.sql) |
| Include the reviewed revision, Workspace, and active writer in the write predicate. | The spec requires rejecting pending actions after a change and applying current Workspace access. Matching all of these conditions at write time protects the entry if another request reaches D1 first. [Income Recording spec](../../../.scratch/income-recording/spec.md) · [Workspace Income](../../../server/workspace-income.ts) |
| Return to the previously selected month's list after success. | The spec requires refreshing that month. **Inferred:** The details screen unmounts the list, so returning to it starts a new read using the retained month. [Income screen](../../../src/IncomeScreen.tsx) |
| Share the confirmation component with Expense. | **Inferred:** Both actions use the same confirmation, progress, cancellation, and stale-error behavior. The review matched the Lovable alert dialog's mobile action stack, round buttons, icon stroke width, centered mobile heading, and dimmed backdrop. [Design handoff](../../design/DESIGN_HANDOFF.md) · [Lovable alert dialog](../../design/lovable-reference/src/components/ui/alert-dialog.tsx) |
| Reuse the same mutation predicate for Correction and Delete after review. | **Inferred:** Sharing the SQL conditions and bound values reduces the risk that the protections for the two actions diverge. [Workspace Income](../../../server/workspace-income.ts) |

## 5. Tests and their limits

| Test or check | Rule it demonstrates |
| --- | --- |
| Permanent Delete of corrected Income | An Editor can remove the Income and dependent Correction rows. The Viewer receives an empty month list and a 404 for its former ID. |
| Reviewed revision | Missing revisions fail validation. A stale Delete returns a conflict and preserves the updated entry and history. The Owner can refresh and delete the current revision. |
| Access boundaries | A Viewer, signed-out visitor, demoted or removed member, and Owner of another Workspace cannot delete the entry. |
| Concurrent Correction and Delete | Two mutation requests based on one revision cannot both succeed. |
| Local browser | At 360 and 1440 pixels, English LTR and Arabic RTL showed the amount, currency, date, and confirmation. Cancel preserved history, Confirm removed the entry, and the November list refreshed. Both the Owner and Editor flows and Viewer read-only details were covered. Stale confirmation, refresh, and concurrent deletion were also verified. |
| Existing Expense flow | The Expense ledger still opens its confirmation, preserves the Expense on Cancel, and removes the Expense on Confirm. |

All 59 tests, TypeScript checks, and production build passed after review. The browser checks used an isolated local Worker and D1 database with a dedicated Chromium-based Edge browser. The rendered dialogs and list states were compared with the Lovable handoff, reference code, and screenshots. Hosted sessions and physical phones remain unverified.

## 6. What carries forward

Income Recording now supports the full record, read, correct, and delete lifecycle. Future reporting can use the current Income entries for the selected period. Permanent Delete removes the entry and history from live records, and an older backup may still contain them. [Income Recording spec](../../../.scratch/income-recording/spec.md) · [ADR 0005](../../adr/0005-permanently-delete-expenses.md)

## 7. Concepts to know before changing the code

| Concept | What to look for |
| --- | --- |
| Cascade deletion | The foreign key in the Correction table tells D1 to remove dependent rows when the Income is deleted. [Migration](../../../db/migrations/0010-income-corrections.sql) |
| Reviewed revision | The revision is the version that the member opened and reviewed. It must still match when the database performs the mutation. [Reviewed revision validation](../../../server/request-revision.ts) |
| Write-time authorization | The Worker checks Membership when handling the request and the SQL predicate checks that the same writer is active when the deletion executes. [Workspace Income](../../../server/workspace-income.ts) · [Memberships](../../../server/workspace-memberships.ts) |

## 8. Quiz

1. Why does a confirmation send the reviewed revision?
2. What happens to the Correction history when Income is deleted?
3. If Dad corrects an entry while Mom's confirmation is open, what must Mom do before deleting it?

### Answers

1. The revision lets the Worker and D1 detect a change to the entry between review and confirmation.
2. The foreign key cascade removes the history with the Income from live records.
3. Mom must refresh and review the current values, then confirm Delete again.
