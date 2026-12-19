# Transaction Ledgers Ticket 03 — Review and filter the full Income history

## 1. What this ticket delivers

The Income page opens a full chronological ledger across all receipt months, powered by the shared Transaction read model. Members can search saved Notes, filter by Income Category, month and Recorder, and load older results. The matching count, received USD equivalent and original USD and LBP totals cover all matching Income. Owners and Editors can record, correct and delete entries, while Viewers can review the ledger, saved details and Correction history. Returning from a saved entry retains the ledger filters. The implementation is in `fd3c835` and responsive and Standards review refinements are in `a5c0497`. [Ticket 03](../../../.scratch/transaction-ledgers/issues/03-review-filtered-income-history.md) · [Feature spec](../../../.scratch/transaction-ledgers/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Shared read contract | `shared/transactions.ts`, `src/api.ts` | Define Income-specific filter inputs, call Transaction history and share query serialization with Expense history. |
| History state | `src/useHistory.ts` | Share filters, debounced search, loading, retry, cursor pagination, result accumulation and request cancellation. |
| History presentation | `src/HistoryFilters.tsx`, `src/HistoryLedger.tsx`, `src/ExpensesHistory.tsx`, `src/IncomeHistory.tsx` | Reuse the existing Expense ledger patterns with the appropriate Category catalog, language, result totals, rows and actions for each transaction type. |
| Income details and actions | `src/IncomeScreen.tsx`, `src/DeleteIncomeAction.tsx`, `src/DeleteRecordAction.tsx` | Open and review source entries, launch corrections and confirmed deletion, retain filters, and capture the revision reviewed when a deletion dialog opens. |
| Styling and copy | `src/components/CategoryMark.tsx`, `src/copy.ts`, `src/styles.css` | Correct category wrapping, Income-specific labels and counts, English digits in Arabic, responsive ledger amounts and shared error styling. |
| Tests | `test/household-expenses.test.ts`, `test/expense-copy.test.ts` | Check Income-only history, filters, older Uncategorized records, totals across pages and bilingual result counts. |

## 3. How the pieces connect

A member filters Income to Freelance and selects a receipt month. The browser requests matching transactions from the local or hosted Worker.

```text
IncomeScreen keeps IncomeHistory mounted
  -> HistoryFilters updates the selected filters
  -> useHistory resets the cursor and cancels the previous request
  -> GET /api/transactions?type=income&category=freelance&month=...
  -> Worker checks active Membership and returns the matching page and totals
  -> HistoryResults renders the Income summary and rows
  -> Open a row using its source Income ID
  -> Review details or save a Correction through the existing Income API
  -> Refresh history and show the saved entry
  -> Back reveals the ledger with the previous filters
```

For example, 100 USD Salary and 900,000 LBP Freelance received at 90,000 LBP per USD contribute 110.00 USD to the converted total. The original totals remain 100.00 USD and 900,000 LBP. The Worker computes summaries over all matches, so the numbers still account for older entries before Load more is pressed. [Shared Transaction history](../../../server/workspace-transactions.ts) · [Income history](../../../src/IncomeHistory.tsx)

## 4. Decisions made

| Decision | Rationale |
| --- | --- |
| Use the Transaction endpoint with `type=income`. | The approved shared contract supplies the complete matching received totals, filters, source identifiers and revision. [ADR 0006](../../adr/0006-share-transaction-read-model.md) |
| Reuse the Expense ledger's filters, result presentation and paging behavior. | The feature specifies matching functionality and appearance. The source types retain their own Category catalogs and terminology. [Lovable reference](../../design/screenshots/expenses_page.png) |
| Keep the ledger mounted while viewing or correcting an Income entry. | Active filters survive opening details or a correction. A successful save refreshes history and permits review of the updated entry even when it no longer matches. |
| Cancel superseded reads and guard completion by request identity. | **Inferred:** An older asynchronous search, pagination or refresh response could otherwise replace newer matches. Keeping the selected historical Recorder in filter options preserves the selected filter if its last matching record is removed. |
| Capture the summary, Note and confirmation callback when opening a Delete dialog. | A later row refresh may change the source revision. The confirmed deletion should use the version the member reviewed, so a concurrent correction produces a conflict and requires renewed review. [ADR 0004](../../adr/0004-preserve-values-on-correction.md) · [ADR 0005](../../adr/0005-permanently-delete-expenses.md) |
| Let long money values wrap and mobile row groups reflow. | The supported amount and rate limits can produce a long converted balance. The 320px browser check exposed horizontal overflow that the review patch repaired. |

## 5. Review and verification

### Standards

The Standards review requested consistent icon strokes and reduced-motion-aware button feedback, explicitly isolated numeric result counts and month options, and consolidation of repeated presentation labels and query parameter serialization. The independent Spec review found zero issues. The follow-up patch addressed the Standards findings and fixed the narrow-screen amount overflow. The agent's final recheck was unavailable due to a usage limit, so the primary agent verified the fixes and reran the checks.

### Checks

| Test or check | Rule it demonstrates |
| --- | --- |
| Income-only Worker integration | 27 entries in multiple months and currencies, including Uncategorized Income, contribute to the full summary while the first page holds 25. Filters combine and Load more reaches the older entries. |
| Localization | Amounts, dates and numeric result counts use English digits with localized labels. |
| Browser walkthrough | A temporary mixed-currency Income fixture exercises search, combined filters, clearing filters, paging, details, add and correction outside the filter, legacy recategorization, stale deletion, cancellation, successful deletion, errors and retry. |
| Workspace permissions | Owner and Editor can manage Income; Viewer can review details and Correction history without mutation controls. |
| Concurrent row refresh | Opening a Delete confirmation, changing the entry and releasing a background history response preserves the previously reviewed revision. Confirming returns a conflict, and the entry remains present. |
| Existing Expenses browser regression | A fixture with 26 Expenses verifies the existing filters, full totals, pagination, detail navigation, edit and delete cancellation, and Viewer presentation. |
| Responsive layouts | English and Arabic desktop and mobile were compared with the approved Expenses style. At 320px, a supported 999,999,999,999 LBP entry at a rate of 0.000001 fits within the mobile ledger, including Editor actions. |

The initial browser assertion for Income Note search failed before the ledger implementation and passed afterward. All 69 automated tests passed on the final code, along with type checking and the production build. The local browser fixtures were removed after verification.

## 6. What this changes for later work

Ticket 04 can open the existing Income entry form from the global add action while using the saved-entry and filter-preservation behavior established here. Ticket 05 can build on the filter and history components and the shared Transaction endpoint for the combined ledger. Reports can use the same three financial measures, received, spent and signed Net Cash Flow, from the Transaction read contract.

## 7. Risks, shortcuts, and uncertainties

- The visual checks use local Chromium desktop and responsive phone viewports with the local Worker. Hosted and physical-device verification remain pending.
- The native selects retain platform-specific option presentation, while the closed controls follow Masroufna's shared styling.
- A previously loaded row can become stale after another member changes it. Existing revision checks handle the conflict during a source mutation.

## 8. Concepts to know before changing the code

- Income History uses the saved Income Date as its effective date and opens all months by default.
- The shared ledger transports the source record identity for details and mutation actions.
- The count and totals describe the complete filtered result, including rows on subsequent pages.
- Request identity and cancellation prevent a late response from replacing the current filter results.
- A reviewed deletion revision identifies the source version displayed when the confirmation opened.

## 9. Quiz

1. Why does Load more leave the matching Income total unchanged when the underlying records stay the same?
2. How can a corrected Income entry be reviewed if the correction moves it outside the selected month?
3. Why does a deletion dialog capture its confirmation callback when opened?
4. What type of Income requires a saved-rate USD equivalent alongside its original amount?

### Answers

1. The Worker computes the total across every matching entry before selecting the page.
2. The ledger stays mounted with its filters while the saved source entry is displayed. Back reveals the refreshed ledger.
3. The callback retains the revision that was reviewed. A concurrent change therefore fails the existing revision check.
4. LBP Income preserves its received LBP amount and confirmed conversion rate and displays the saved-rate equivalent in USD.
