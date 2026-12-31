# 03 Edit and delete expenses

## 1. What this ticket delivers

A parent can tap the pencil on an Expenses row, change the saved values, and return directly to Expenses. An expandable section in the edit form shows who first recorded it and the previous values from Corrections. The trash icon opens a confirmation with the Expense’s identifying fields. Confirming permanently deletes the Expense, its Payment, and its linked history from the live database.

This note describes the working-tree changes made against `df91a2c`, the latest committed review of Ticket 01. [Ticket 03](../../../.scratch/full-expenses-history/issues/03-correct-and-void-from-expenses.md) · [Expenses History spec](../../../.scratch/full-expenses-history/spec.md)

## 2. Files changed

| Role | File | Change |
| --- | --- | --- |
| Screen | `src/ExpensesHistory.tsx` | Renders direct row actions in the desktop table and phone list, and reloads history after a saved change. |
| Screen | `src/App.tsx` | Routes Edit from a row and returns to Expenses after save or cancel. Connects Delete to the existing details view for Home and legacy entries. |
| Screen | `src/ExpenseForm.tsx` | Supplies the original Recorder and saved Corrections to the expandable section of the edit form. |
| Screen | `src/CorrectionHistory.tsx` | Extends the existing disclosure to show the Recorder, including when there are no visible Corrections. |
| Screen | `src/DeleteExpenseAction.tsx` | Replaces `src/VoidExpenseAction.tsx` with a confirmation that identifies the Expense and sends its revision on Delete. |
| Screen | `src/copy.ts` | Adds English and Arabic action and confirmation labels. |
| Module interface | `src/api.ts` | Sends `DELETE` with the Expense revision in a JSON body. |
| Module interface | `server/http.ts` | Routes `DELETE /api/expenses/:id` and checks that the request came from the same origin. |
| Module interface | `shared/expenses.ts` | Removes the legacy Void write request shape and reason validation code. |
| Rules and database | `server/household-expenses.ts` | Checks household membership and the revision and removes all dependent rows in one D1 batch. The schema already contains the required relationships. |
| Tests | `test/household-expenses.test.ts` | Covers authorization, child-row deletion, stale and concurrent changes, rollback, and older Voided Expenses. |
| Documentation | `.scratch/full-expenses-history/spec.md` | Records the direct row actions and permanent deletion rules. |
| Documentation | `.scratch/full-expenses-history/issues/03-correct-and-void-from-expenses.md` | Records the approved replacement for the original Void ticket. |
| Documentation | `.scratch/full-expenses-history/issues/02-find-expenses-and-see-matching-totals.md` | Records how the later search and filters should behave after an action. |
| Documentation | `.scratch/expense-entry/spec.md` | Points readers of the original Void requirement to its replacement. |
| Documentation | `docs/adr/0005-permanently-delete-expenses.md` | Records the decision and its implications for backups and legacy Voids. |
| Documentation | `GLOSSARY.md` | Defines Delete and describes Void as a legacy status. |
| Documentation | `README.md` | Explains the new edit and delete flows for local users. |

## 3. How the pieces connect

Mom records $20 of groceries and Dad corrects it to $25. If it turns out to be a duplicate, either parent can delete the corrected Expense.

```text
Phone trash icon → confirmation shows Groceries, $25, and its Payment Date
  → Confirm sends DELETE /api/expenses/<id> with the displayed revision
  → HTTP verifies the request origin and calls Household Expenses
  → Household Expenses checks the parent, household, and revision
  → D1 deletes the Correction, Payment, and Expense in one transaction
  → API returns success → Expenses removes the row and refreshes
  → Next Home fetch excludes the $25 Payment from the monthly total
```

## 4. Decisions made

| Chosen | Alternative considered | Recorded reason |
| --- | --- | --- |
| Direct pencil and trash icons, with Recorder and prior values in the edit form | The Lovable three-dot menu or a separate details screen before editing | The approved follow-up makes both actions available from the list and keeps the audit information accessible while editing. [Ticket 03](../../../.scratch/full-expenses-history/issues/03-correct-and-void-from-expenses.md) |
| Confirmed permanent deletion | Void retaining the Expense and a removal reason | The parent requested that mistaken or duplicate entries be removed from live records. [Deletion ADR](../../adr/0005-permanently-delete-expenses.md) |
| One transaction with a revision predicate on the linked and parent records | Separate independent writes or deletion by ID alone (**inferred** alternatives) | The Expense and Payment are stored separately and must change atomically. The ticket also requires a stale confirmation to fail. [Expense and Payment ADR](../../adr/0003-store-expenses-and-payments-separately.md) · [Ticket 03](../../../.scratch/full-expenses-history/issues/03-correct-and-void-from-expenses.md) |
| Use explicit D1 batch deletes with the existing schema | Add foreign-key cascading deletes in a migration (**inferred** alternative) | Reason not recorded. |

## 5. Which tests prove which rule

| Check | Rule verified |
| --- | --- |
| Delete rejects a stale revision and permanently removes linked records | An old revision fails. A cross-origin request fails. The current revision deletes the Expense, Payment, and Correction from D1. Repeating Delete returns 404, the record leaves history, and monthly totals exclude it. |
| A simultaneous Delete and Correction | Only one action can change the same revision. The resulting amount and monthly total agree with the winning action. |
| A failed Delete rolls back linked deletions | A failure on the last delete restores the Payment and Correction and leaves the original total intact. |
| Legacy Void and authorization cases | Old Void information is readable and removable. An outside household, child, or signed-out visitor cannot delete the record. |
| Local Chromium walkthrough | Edit, save, review previous values, cancel Delete, reject a stale confirmation, and confirm Delete from English desktop and Arabic phone layouts. |

The hosted deletion flow, restore behavior for older backups, and filter preservation with Ticket 02’s future toolbar were outside these checks.

## 6. How this affects the next tickets

- Ticket 02 can refresh the history reads after a change while the history screen remains mounted. It owns the search toolbar, matching count, and summary.
- Wallets will need an explicit rule for what happens to a wallet link when its Payment is deleted. The existing ADR gives the Payment a stable identity for that future association. [Expense and Payment ADR](../../adr/0003-store-expenses-and-payments-separately.md)
- Voice produces a draft for Add Expense before saving. After saving, that Expense follows the same Edit and Delete rules as other Expenses.
- An advisor reading current spending will see totals that exclude deleted Payments. Any future cached snapshot would need a refresh rule of its own.

## 7. Risks and shortcuts

- Older backups can retain a deleted Expense. Restoring one can bring it back.
- Each future database table linked to an Expense or Payment will need a deliberate deletion rule. The current transaction knows about Payment, Correction, and legacy Void rows.
- The confirmation uses the revision visible when the parent opened it. A conflicting change requires reviewing the refreshed Expense before confirming again.

## 8. Concepts to know

**Revision check** — A revision is the version number of a saved Expense. Correction increments it, and Delete must match the value the parent confirmed. [Household Expenses](../../../server/household-expenses.ts)

**Atomic batch** — The child rows and parent Expense are deleted inside one transaction. If any statement fails, D1 rolls back the others. [Household Expenses](../../../server/household-expenses.ts)

**Household scope** — The verified session determines which household a parent belongs to. Every deletion statement uses that scope along with the Expense ID and revision. [HTTP route](../../../server/http.ts) · [Household Expenses](../../../server/household-expenses.ts)

**Native dialog** — `showModal()` places the confirmation over the page and directs keyboard focus into it. The Cancel button closes it without submitting the form. [Delete confirmation](../../../src/DeleteExpenseAction.tsx)

## 9. Quiz

1. Why does Delete carry a revision as well as an Expense ID?
2. Why does the deletion batch remove the Payment before deleting the Expense row?
3. If the last SQL statement fails after the earlier ones ran, what happens to the Payment and Correction history?

### Answers

1. The revision ensures the parent deletes the specific version they reviewed. A newer Correction invalidates the old confirmation.
2. The Payment has a foreign key to the Expense. The transaction clears the dependent rows first so it can remove the parent row safely.
3. D1 rolls back the batch and restores both linked records. The Expense continues to count in the month as before.
