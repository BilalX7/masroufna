# 04 Add an Expense and return to the same history

## 1. What this ticket delivers

A parent can open Add Expense from the desktop sidebar or the phone’s center plus button on Home or Expenses. Cancel returns to the same view. Save opens the new Expense for review, and Back returns to the originating view. In Expenses, the search and filters remain selected, and the list and totals refresh after saving.

This note describes the working-tree changes after `df91a2c`, the most recent committed review of Ticket 01. Tickets 02 and 03 were already in the working tree when this work began. [Ticket 04](../../../.scratch/full-expenses-history/issues/04-add-expense-and-return-to-history.md) · [Feature spec](../../../.scratch/full-expenses-history/spec.md)

## 2. Files changed

| Role | File | Change |
| --- | --- | --- |
| Screen and navigation | `src/App.tsx` | Tracks the Add dialog separately from the current screen, records where Back should go, and refreshes Expenses after save. |
| Navigation | `src/components/AppNavigation.tsx` | Adds the desktop Add Expense button and the labeled phone plus button, both connected to the same action. |
| Screen styling | `src/styles.css` | Centers and raises the phone action, gives it room above the bottom bar, and uses the existing navigation green. |
| Ticket | `.scratch/full-expenses-history/issues/04-add-expense-and-return-to-history.md` | Records the acceptance checks. |

The popup uses the existing `ExpenseForm`, `POST /api/expenses`, and `householdExpenses.record` to save the Expense and Payment. [Expense form](../../../src/ExpenseForm.tsx) · [HTTP route](../../../server/http.ts) · [Household Expenses](../../../server/household-expenses.ts)

## 3. How the pieces connect

Mom is looking at a November grocery Payment of $20. She records a new $25 grocery Payment dated in December.

```text
Phone center plus → Add Expense opens over the November-filtered list
  → Save submits the December Payment through POST /api/expenses
  → Household Expenses verifies the parent and validates the amounts and date
  → D1 saves the Expense and Payment together and returns the saved ID
  → App opens Expense Details by that ID and refreshes the mounted history view
  → Back reveals the same November filters and the original $20 total
```

If the new Payment had been dated in November and matched the other filters, the refreshed total would be $45.

## 4. Decisions made

| Chosen | Alternative considered | Reason |
| --- | --- | --- |
| Open the existing Add Expense form from both views | Give Expenses a second create form (**inferred** alternative) | The ticket explicitly calls for reusing the existing popup and create operation. [Ticket 04](../../../.scratch/full-expenses-history/issues/04-add-expense-and-return-to-history.md) |
| Keep the active screen mounted behind the modal | Navigate to an Add screen and reconstruct its former filters on return (**inferred** alternative) | Keeping the screen mounted preserves the current search, filters, and loaded results on cancel. The implementation rationale is inferred from the code and the preservation requirement. |
| Show the saved Expense by ID before returning to the list | Return immediately to the filtered list | An Expense recorded outside the active filters needs a place where the parent can review it immediately. [Feature spec](../../../.scratch/full-expenses-history/spec.md) |
| Center the plus button between the two currently implemented phone destinations | Include the prototype’s additional navigation destinations | The ticket covers Home, Expenses, and Add Expense. The design handoff specifies the raised center action. [Design handoff](../../design/DESIGN_HANDOFF.md#22-shell-architecture-srccomponentsappshelltsx) |
| Reuse the existing atomic recording transaction | Save the Expense and Payment separately (**inferred** alternative) | The ADR requires linked writes to commit together. [Expense and Payment ADR](../../adr/0003-store-expenses-and-payments-separately.md) |

## 5. Which tests prove which rule

| Check | Rule verified |
| --- | --- |
| Chromium at desktop and phone widths in English and Arabic | The sidebar or center plus opens the popup from both Home and Expenses. Cancel, the close button, and Escape return to the opening view. The filters remain selected, and Cancel issues no new history request. |
| December save while filtering November | The new Expense opens for review by ID. Back restores the November result and its $20 total. |
| Matching November save | The filtered list includes the new $10 Payment, the count changes from one to two, and the total becomes $30. |
| Save from Home | Back returns to Home with the saved Payment month selected, as in the existing flow. |
| Existing D1 integration tests | Recording, household authorization, saved Payment Rates, and filtered totals still pass through the same public interfaces. |

The walkthrough ran in local Chromium. Hosted Access sign-in, native phone browsers, and live voice transcription were outside these checks.

## 6. How this affects later tickets

- Future screens can use the same Add action when their workflows are approved. The current return destinations are Home and Expenses.
- Wallets can continue attaching information to the saved Payment ID. Where the form opened does not affect the ID or the save operation.
- The popup passes the same transcription availability flag from the current session wherever the parent opens it.
- A future advisor reading current Expenses can find the new record through the normal data interface even if the parent’s current filter hides it.

## 7. Risks and shortcuts

- Filters are kept for an in-app return. Reloading the page or leaving Expenses for Home starts a new view.
- Reviewing a saved Expense uses a separate read by ID after the write. If that read fails, the write may still have succeeded. The parent can return to Expenses to check the saved record.

## 8. Concepts to know

**Modal and screen state** — The current screen determines what is behind the popup. A separate open flag lets Add Expense appear without replacing that screen. [App](../../../src/App.tsx)

**Origin of a navigation** — The saved Expense detail stores `backTo` as Home or Expenses. That lets Back return to the parent’s prior view even when the new Expense falls outside the filters. [App](../../../src/App.tsx)

**Refresh without a remount** — The history version changes after a save and triggers a fresh request. The same Expenses component instance still owns the chosen filters. [App](../../../src/App.tsx) · [Expenses history](../../../src/ExpensesHistory.tsx)

## 9. Quiz

1. Why does closing Add Expense preserve the selected month and Note search?
2. How can a December Expense be reviewed immediately from a November-filtered list?
3. What makes the filtered total update after a matching Expense is saved?

### Answers

1. Closing the dialog changes its open flag. The Expenses screen stays mounted with its state.
2. The create operation returns the new Expense’s ID. The review screen fetches that record directly and remembers where Back should go.
3. The save increments the history version. The existing Expenses component requests a fresh result using its current filters.
