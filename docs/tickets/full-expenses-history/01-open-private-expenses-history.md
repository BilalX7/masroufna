# Full Expenses History Ticket 01 — Open the private Expenses history

## 1. What this ticket delivers

An approved parent can tap **Expenses** in the main navigation to review Paid and Voided Expenses across all payment months. The newest Payment Dates appear first. On a phone, the history is a compact list with Category icons. On a desktop, it is an aligned table with the Payment Date, Note, Category, amount, and Recorder. **Load more** brings in older Expenses. Tapping an entry opens the existing details view, and **Back** returns to Expenses.

The implementation commit is `8b1b60d`, based on `1f6dadd`. Review fixes matched Lovable's amount order and visual states, and kept loaded pages open when going Back from details. Ticket 02 owns the search, filters, and spending summary. [Ticket 01](../../../.scratch/full-expenses-history/issues/01-open-private-expenses-history.md) · [Feature spec](../../../.scratch/full-expenses-history/spec.md)

## 2. Files changed

Paths are relative to the repository root.

| Role | File | What it does and why it changed |
| --- | --- | --- |
| Screen | `src/App.tsx` | Adds the signed-in Expenses destination and remembers whether a detail screen was opened from Home or Expenses. |
| Screen | `src/ExpensesHistory.tsx` | Shows the desktop table and phone list, loads older pages, and handles loading, retry, empty history, and end of history. |
| Screen | `src/components/AppNavigation.tsx` | Shows Home and Expenses in the same navigation landmark, styled as a desktop sidebar or a phone bottom bar. |
| Screen | `src/components/CategoryMark.tsx` | Uses the approved Category tint and icon map to render marks for the picker and history. |
| Screen | `src/components/CategoryPicker.tsx` | Reuses the shared Category icon so the entry form and history use the same artwork. |
| Screen | `src/copy.ts` | Adds localized navigation, status, and loading labels. |
| Screen | `src/styles.css` | Styles the signed-in shell, responsive history card, and Paid and Voided states. |
| Module interface | `shared/expenses.ts` | Defines the history page contract with Expense rows and the optional next cursor. |
| Module interface | `src/api.ts` | Adds the browser call for the first or next page of Expenses. |
| Module interface | `server/http.ts` | Maps the History GET request to the Household Expenses interface and returns the existing JSON response format. |
| Rules and database query | `server/household-expenses.ts` | Checks household membership and reads a page with stable ordering from the existing Expense, Payment, and Void records. |
| Tests | `test/household-expenses.test.ts` | Adds coverage for cross-month paging, same-day ties, Voids, and household isolation. |
| Documentation | `.scratch/full-expenses-history/issues/01-open-private-expenses-history.md` | Records the ticket's acceptance criteria and completion checks. |
| Documentation | `.scratch/full-expenses-history/spec.md` | Captures the rules and boundaries of the full feature. |

## 3. How the pieces connect

Take a 20 USD grocery Expense that Mom recorded and Dad paid. It already exists in the household database. Mom opens **Expenses** on her phone and can read it alongside Expenses from other months.

```text
Tap Expenses in the phone bottom bar
  -> App selects History and renders ExpensesHistory
  -> GET /api/expenses/history inside the existing signed-in app
  -> HTTP handler calls Household Expenses history
  -> Worker confirms Mom is an active parent and scopes the query to her household
  -> D1 reads linked Expense, Payment, Recorder, and Void data in Payment Date order
  -> API returns Expense rows and the cursor for any older records
  -> Phone list shows Groceries, 20.00 USD, Payment Date, Recorder Mom, and Paid
  -> Tap the grocery row to open Expense details and see Payer Dad
```

An LBP Payment displays its USD equivalent first and its original LBP amount below. The existing Payment Rate calculation supplies the equivalent from the rate recorded when the Payment was made. [History screen](../../../src/ExpensesHistory.tsx) · [HTTP handler](../../../server/http.ts) · [Household Expenses](../../../server/household-expenses.ts)

The UI follow-up used English digits for money and dates in both languages and hid the saved Payment Rate row in Expense details. It also labeled the then-current Void action **Remove expense**. Ticket 03 replaced that action with permanent Delete. [Formatting](../../../src/copy.ts) · [Edit and Delete](03-edit-and-delete-expenses.md)

## 4. Decisions made

| Choice | Alternative set aside | Reason and evidence |
| --- | --- | --- |
| Open history across all months with Paid and Voided Expenses visible. | Default to the current month or to Paid records only. | A parent needs to find older Expenses and inspect Voided records. This is part of the agreed ticket scope. [Ticket 01](../../../.scratch/full-expenses-history/issues/01-open-private-expenses-history.md) |
| Sort by Payment Date, then creation time, then Expense ID. | Order by creation time alone or rely on the database's default order for ties. The alternatives are **inferred**. | Payment Date describes when the household paid. Creation time and ID give a stable order when multiple Expenses share a Payment Date. [Feature spec](../../../.scratch/full-expenses-history/spec.md) |
| Continue with a cursor that carries the last row's sort values. | Fetch the whole history or continue using a row offset. These design alternatives are **inferred**. | **Inferred:** A cursor gives the query a clear boundary for the next batch without depending on a row's current position. The reason for choosing 25 records per page is `reason not recorded`. [History query](../../../server/household-expenses.ts) |
| Reuse the private app, household authorization, and Expense details. | Add a second sign-in flow or duplicate the details screen. The alternatives are **inferred**. | The ticket requires the same private household boundary and existing details view. [Feature spec](../../../.scratch/full-expenses-history/spec.md) |
| Show the original Payment amount and the USD equivalent for LBP. | Give USD Payments an estimated LBP equivalent. | V1 stores one original currency, and the confirmed rate belongs to LBP Payments. [ADR 0001](../../adr/0001-preserve-payment-amounts-and-rate.md) |
| Read Expense and Payment together for each row. | Store another copy of the Expense and Payment data for history. The alternative is **inferred**. | ADR 0003 keeps stable Expense and Payment identities. History reads the linked records where those values are maintained. [ADR 0003](../../adr/0003-store-expenses-and-payments-separately.md) |
| Keep the loaded history when a parent opens details. Reload it on return after a saved Correction or Void. | Restart every time the parent taps Back, as the first implementation did. | Review found that restarting made parents load the same pages again to inspect several older records. A saved change can affect how the rows sort and what the history displays. [App navigation](../../../src/App.tsx) |

## 5. Tests and their limits

| Check | Rule it demonstrates |
| --- | --- |
| Private history pages across months | The test crosses a page boundary between Expenses with the same Payment Date and creation time. It verifies descending order, the ID tie-breaker, a Voided record on the next page, and the final cursor. |
| Private history scopes data to the parent | Two households get different histories. The test also checks empty history, invalid cursors, and denial for signed-out visitors, unapproved identities, and a child. |
| Real local API check | A signed-out request receives 401. A demo parent receives the expected page structure after sign-in. |
| Chromium walkthrough | English and Arabic on desktop and phone show the respective layouts, retry after initial and Load more errors, keep loaded pages on Back, refresh after Void, and handle empty history and sign-out. |

The full suite passed 24 tests, along with type checking and the production build. The browser walkthrough used fixture API responses. The database rules were tested separately against local D1. A live hosted browser walkthrough, large-history performance benchmarks, and concurrent changes to Payment Dates during pagination were outside these checks. [Integration tests](../../../test/household-expenses.test.ts)

## 6. What this changes for later work

- **Search and totals.** Ticket 02 can add search conditions to the history read. The conditions must apply before picking the next page. The count and spending summary cover all matching records, including pages the parent has yet to load. [Feature spec](../../../.scratch/full-expenses-history/spec.md)
- **Actions and Add Expense.** The app already knows which destination opened an Expense. Tickets 03 and 04 will use that context to restore the history's search and filters after an action or after reviewing a new Expense. [Feature spec](../../../.scratch/full-expenses-history/spec.md)
- **Wallets.** History reuses the existing Expense and Payment IDs. A wallet link can still attach to a Payment under ADR 0003. [ADR 0003](../../adr/0003-store-expenses-and-payments-separately.md)
- **Voice and Advisor.** Voice and typing still fill the Add Expense form. The Advisor can use the same saved Payments as inputs to an affordability calculation. It will need the other household information and assumptions described by its ADR. [Quick Entry](../../../src/ExpenseQuickEntry.tsx) · [Advisor ADR](../../adr/0002-calculate-advisor-affordability.md)

## 7. Risks, shortcuts, and uncertainties

- **Paging reads live records.** A Correction by the other parent could move a Payment between pages while the history is open. The browser prevents duplicate appended IDs. Leaving and reopening Expenses gets a fresh first page.
- **View state.** The app keeps loaded pages during a read-only visit to Expense details. Navigating to Home leaves that history view, and a new visit to Expenses loads the first page. The app's existing in-memory navigation drives this ticket.
- **Verification scope.** The checked browser layouts used sample records and Chromium. Real-device and hosted behavior can be checked when this feature is released.

## 8. Concepts to know before changing the code

| Concept | What to look for |
| --- | --- |
| Cursor pagination | The page contains a continuation value when there are older rows. The next request asks for sort values older than that value, using the same ordering as the first page. [History query](../../../server/household-expenses.ts) |
| Tie-breaker | Several Expenses can share one Payment Date. Creation time and Expense ID give those records an order that the next page can continue correctly. [History integration test](../../../test/household-expenses.test.ts) |
| Household authorization | The Worker resolves the active parent before reading data and applies that parent's household ID to the SQL query. Each page goes through the same check. [Household Expenses](../../../server/household-expenses.ts) |
| UI request state | The screen keeps the loaded rows, the next cursor, and the current request. If a page fails, the old rows stay visible and Retry uses the same cursor. [History screen](../../../src/ExpensesHistory.tsx) |
| Responsive and directional layout | The page presents a table at wider widths and a compact list on phones. The same navigation landmark becomes a sidebar or bottom bar. Logical CSS properties keep the layout working in Arabic RTL. [Styles](../../../src/styles.css) |

## 9. Quiz

1. Two Expenses share a Payment Date. What else determines their order, and why does Load more need those values?
2. Which part of the app prevents a parent from another household reading your Expenses?
3. A parent opens a Voided Expense from history. Where does Back take them, and why can the Expense still be opened?

### Answers

1. Creation time comes next, then Expense ID. The cursor includes all three sort values so the next page starts after the exact last row.
2. The Household Expenses module verifies active parent membership and queries only the verified parent's household. The browser uses the results permitted by that check.
3. Back returns to the Expenses history because the detail screen remembers its origin. Void removes a Payment from spending totals and retains the Expense for review.
