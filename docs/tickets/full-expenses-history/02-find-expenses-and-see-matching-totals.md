# 02 Find Expenses and see matching totals

## 1. What this ticket delivers

A parent can open Expenses, search saved Notes, and narrow the list by Category, Payment Date month, Recorder, or status. The count and totals cover the whole filtered set, including older Expenses the parent can reach with **Load more**. The selected filters stay in place when the parent edits, deletes, or opens an older Voided Expense.

This note describes the working-tree changes after `df91a2c`, the latest committed review of Ticket 01. The row actions introduced in Ticket 03 were already in the working tree. [Ticket 02](../../../.scratch/full-expenses-history/issues/02-find-expenses-and-see-matching-totals.md) · [Feature spec](../../../.scratch/full-expenses-history/spec.md)

## 2. Files changed

| Role | File | Change |
| --- | --- | --- |
| Screen | `src/ExpensesHistory.tsx` | Owns filter state and result requests, appends older pages, and displays the count, totals, loading, error, and empty states. |
| Screen | `src/ExpenseHistoryFilters.tsx` | Renders the search box and four selectors using localized labels and saved months and Recorders. |
| Screen | `src/copy.ts` | Adds English and Arabic filter and summary copy with English digits in the result count. |
| Screen | `src/styles.css` | Applies the pill shape and shadow from the approved Expenses filter toolbar. |
| Module interface | `src/api.ts` | Sends filters and the page cursor on the existing history request. Passes the abort signal through to `fetch`. |
| Module interface | `server/http.ts` | Reads history filters from the request and passes them through the existing private route. |
| Module interface | `shared/expenses.ts` | Defines the filter fields and the summary and filter options returned with the rows. |
| Rules and database | `server/household-expenses.ts` | Scopes reads to the signed-in parent’s household and derives the page and summary from the same matching rows. |
| Rules | `shared/money.ts` | Lets `sumPayments` accept just the original amount, currency, and saved Payment Rate. |
| Tests | `test/household-expenses.test.ts` | Checks combined filters, totals across pages, legacy Voids, household isolation, and rounding. |
| Documentation | `.scratch/full-expenses-history/issues/02-find-expenses-and-see-matching-totals.md` | Records verification of the ticket’s acceptance criteria. |

The existing D1 tables already contain all the fields required for the filters and totals.

## 3. How the pieces connect

Mom records $20 of groceries and a 900,000 LBP EDL Bill at a saved rate of 90,000 LBP per USD. Both Payments happened in November. Dad selects November on his phone.

```text
Tap November → Expenses sends GET /api/expenses/history?month=2026-11
  → Household Expenses verifies Dad and selects November Payments for his household
  → The Worker derives the page and count from those matching Expenses
  → sumPayments adds $20 plus the bill’s $10 equivalent at its saved rate
  → API returns 2 matches, 30.00 USD, and original totals of 20 USD and 900,000 LBP
  → The phone shows those totals above the matching rows
```

## 4. Decisions made

| Chosen | Alternative considered | Reason |
| --- | --- | --- |
| Filter by Payment Date month and original Recorder | The months a bill covers or the Payer | The spec defines month by when the Payment happened and the person filter by who entered it. [Feature spec](../../../.scratch/full-expenses-history/spec.md) |
| Use saved Payment Rates and round the Converted Total after adding all matches | Add the rounded values displayed on each row or use today’s rate | Historical conversions stay reproducible, and one final rounding keeps fractional cents from accumulating as row-level rounding errors. [Payment Rate ADR](../../adr/0001-preserve-payment-amounts-and-rate.md) · [Feature spec](../../../.scratch/full-expenses-history/spec.md) |
| Count Voided matches and exclude them from spending | Hide all Voided entries or count their Payments as spending | Parents can still find retained legacy entries while the total represents active Payments. [Feature spec](../../../.scratch/full-expenses-history/spec.md) · [Deletion ADR](../../adr/0005-permanently-delete-expenses.md) |
| Apply structured filters in D1, then match Notes in JavaScript | Do the Note comparison with a SQL collation (**inferred** alternative) | The implementation uses Unicode lowercase conversion so accented searches such as `DÉCEMBRE` match `Décembre`. |
| Keep the search and selected values in the mounted Expenses page | Store filters permanently or in the page URL (**inferred** alternatives) | The spec requires the view to preserve them when returning from a row action. The reason for choosing this state location over other options was not recorded. |

## 5. Which tests prove which rule

| Check | Rule verified |
| --- | --- |
| History totals across pages | Combined Note, month, Recorder, Category, and status filters work together. A different Recorder with the same Payer is excluded. Blank Notes are excluded from a text search, `%` is literal, and accents compare case-insensitively. Totals include an older EDL Bill before its row loads and exclude the older Voided Payment. |
| Household-scoped history | An Expense from another household can match the filters without entering the returned rows, totals, month options, or Recorder options. Signed-out users, unapproved identities, and child accounts cannot read the history. |
| Existing EDL and rounding scenarios | A $20 grocery Payment plus a 900,000 LBP EDL Payment at 90,000 LBP per USD totals $30.00. Six small Payments that each round to zero individually total $0.01 when summed first. |
| Chromium walkthrough | Verified English and Arabic at phone and desktop widths. Checked Load more, Clear filters, and filter persistence through row actions. A saved Correction and a confirmed Delete update the summary. |
| Chromium legacy and delayed-response checks | With fixture responses, a slower earlier search cannot replace the current results. Back from a legacy Voided Expense restores the Note and status filters. |

Verification covered local D1 and Chromium. Large-history performance, hosted deployment behavior, and Add Expense from a filtered history were outside this ticket’s checks.

## 6. How this affects the next tickets

- Ticket 04 can keep the same filter state when it opens Add Expense from the Expenses page and returns after save or cancel.
- A future wallet feature can use the original currency figures for actual cash movements. The Converted Total represents spending across currencies and does not describe a wallet balance.
- Voice can help fill the Add Expense form. Searching history uses the saved Note, if the parent entered one.
- An advisor can use the same recorded Payments and conversion rules, though affordability also depends on commitments, reserves, and assumptions. [Advisor ADR](../../adr/0002-calculate-advisor-affordability.md)

## 7. Risks and shortcuts

- Each history request reads all candidate rows in its structured filter scope so it can match Note text and calculate exact totals. Only the requested page is returned to the browser. The cost of reading and summarizing a much larger household history was not benchmarked.
- An edit from a second device can change the data between two requests. The row cursor sets a position in the current sort order. It does not freeze the whole result set across requests.
- Filters live in the open Expenses view. Leaving for Home and opening Expenses again starts a new view with the defaults.

## 8. Concepts to know

**Cursor pagination** — The cursor contains the Payment Date, creation time, and ID of the last displayed Expense. The next request returns only matching rows that sort after that position. [Household Expenses](../../../server/household-expenses.ts)

**Case-insensitive substring** — The worker lowercases the saved Note and search text and uses `includes`. This lets a phrase match anywhere inside the Note and treats characters such as `%` as literal text. [Household Expenses](../../../server/household-expenses.ts)

**Exact money arithmetic** — Original amounts are accumulated as integer minor units. LBP conversions keep their fractional value until the final USD cent rounding. [Payment totals](../../../shared/money.ts)

**Debounce and cancellation** — Typing waits briefly before starting a request. When a new request replaces the old one, the old response cannot overwrite the newer results. [Expenses screen](../../../src/ExpensesHistory.tsx)

## 9. Quiz

1. An Expense was paid by Dad in November, recorded by Mom, and covered a bill for October. Which month and Recorder match it?
2. Why can the total include an EDL Bill when its row is still behind **Load more**?
3. Why could adding all displayed row conversions give a different number from the summary?

### Answers

1. Select November and Mom. The filters use the Payment Date and the original Recorder.
2. The Worker uses the complete matching set for the summary and slices it only when selecting the rows to send to the browser.
3. Displayed rows are rounded individually. The summary adds the conversions at their saved rates before rounding the total once.
