# Transaction Ledgers Ticket 02 — Share the Transaction history and calculation contract

## 1. What this ticket delivers

The Workspace now has a common read contract for Income and outgoing Expense Payments at `GET /api/transactions`. It exposes one record per movement with the source identity, effective date, original amount, confirmed rate, Category, Note, Recorder, revision, and saved-rate USD equivalent. A member can request the entire mixed history or just one transaction type, combine filters, page through it, and calculate received, spent, and Net Cash Flow totals over the complete matching set. Existing Expenses history uses the same contract through its established API. The implementation is in `95117c4` and the review refinements are in `8734cea`. [Ticket 02](../../../.scratch/transaction-ledgers/issues/02-share-transaction-history-contract.md) · [Feature spec](../../../.scratch/transaction-ledgers/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Shared interface | `shared/transactions.ts` | Define the type-discriminated Transaction, matching history filters, and page containing the summary and filter options. |
| Read model | `server/workspace-transactions.ts` | Require active Membership, query applicable source tables, combine filters, derive the chronological order, calculate complete matching totals, and adapt the result to the existing Expense history response. |
| Source projection | `server/transaction-sources.ts` | Move the existing Expense/Payment and Income row projections into a shared module used by the original record operations and Transaction history. |
| Existing domains | `server/household-expenses.ts`, `server/workspace-income.ts` | Reuse the extracted source reads while preserving source-specific validation, Correction and Delete commands. Expense history delegates to the shared query and retains its original interface. |
| Money rules | `shared/money.ts` | Extract the existing exact aggregate calculation for reuse with received and spent totals, and compute the signed difference before rounding Net Cash Flow once. |
| Request boundary | `server/http.ts`, `server/local.ts`, `server/index.ts` | Serve the new read in both Workers through existing authentication and Workspace access paths, sharing filter parsing with the Expense endpoint. |
| Tests | `test/household-expenses.test.ts` | Add five Transaction integration scenarios and extend legacy history, hosted access, and uncategorized Income checks. |

## 3. How the pieces connect

Mom records 100 USD salary. Dad records a 900,000 LBP electricity Payment at 90,000 LBP per USD. A Viewer requests the Workspace's history.

```text
GET /api/transactions?month=2026-11
  -> Worker resolves the verified identity and active Workspace Membership
  -> Transaction history selects the applicable Income and Expense Payment sources
  -> Combine effective-date, Category, Recorder, status, and Note filters
  -> Sort matches by effective date, creation time, and type-qualified ID
  -> Calculate exact complete-set received and spent totals and Net Cash Flow
  -> Return up to 25 Transaction rows, cursor, matching count, and filter options
```

The response has 100.00 USD received, 10.00 USD spent, and 90.00 USD Net Cash Flow. An older Voided Expense can be found in the history and increases the matching count. Its amount contributes zero to spending or Net Cash Flow. A correction changes the authoritative source record and its history. The next Transaction read reflects the corrected values. [Shared history](../../../server/workspace-transactions.ts) · [Shared money rules](../../../shared/money.ts)

For the existing Expenses page, `GET /api/expenses/history` invokes the same read with only Expense Payments selected. Its `Paid` filter is translated to `active`, the matching-spending summary is adapted to the existing response, and its original cursor format is retained. The browser continues to use the familiar filters, table, pagination, and source actions.

## 4. Decisions made

| Decision | Rationale |
| --- | --- |
| One common read model over existing Income, Expense, and Payment records. | The approved architecture provides reusable data without a duplicate financial table. Each Payment remains separately identified for later Wallet linkage. [ADR 0006](../../adr/0006-share-transaction-read-model.md) · [ADR 0003](../../adr/0003-store-expenses-and-payments-separately.md) |
| Type-qualified IDs such as `income:<incomeId>` and `expense:<expenseId>`. | **Inferred:** The v1 one-Payment-per-Expense relationship lets the Expense-qualified ID preserve existing Expense history order and cursor compatibility. The original linked Payment ID is still present in the source object. |
| Source-specific Categories and Recorder filters. | Equal English labels, such as Other, have distinct source identifiers. Historical Recorders are included even after their Membership is removed so old records remain findable. [Feature spec](../../../.scratch/transaction-ledgers/spec.md) |
| Calculate summaries over all filtered matches before slicing the page. | The first page needs to show the complete count and totals, even when older matches remain available through Load more. Legacy Voided Payments remain visible for review and add zero to totals. |
| Round the exact signed Net Cash Flow sum once. | The approved spec applies the confirmed rate to each movement and rounds the aggregate. Received and spent totals are independently rounded for display. [Feature spec](../../../.scratch/transaction-ledgers/spec.md) · [ADR 0001](../../adr/0001-preserve-payment-amounts-and-rate.md) |
| Preserve the existing Expense and Income sources and their write paths. | Source-specific corrections and deletions keep the existing revision, attribution, and atomicity rules. [ADR 0004](../../adr/0004-preserve-values-on-correction.md) · [ADR 0005](../../adr/0005-permanently-delete-expenses.md) |

### Why Net Cash Flow rounds separately

If exact converted Income is 10.004 USD and exact converted spending is 5.006 USD, their displayed totals are 10.00 and 5.01. The exact signed difference is 4.998 USD, which rounds to 5.00. Subtracting the two displayed rounded values would give 4.99. The contract computes the exact difference before it rounds, including negative half-cent boundaries.

## 5. Review and verification

### Standards

The review found two maintainability issues. The identity and effective date were derived separately for sorting and output, and query arrays were linked to source results by position. Commit `8734cea` computes identity and date once per source row, groups each source's row, month and Recorder queries, and associates read results with that source type. The focused rereview found both issues resolved.

### Spec

The Spec review found no missing, partial, or incorrect Ticket 02 requirements and no unrequested behavior.

### Checks

| Test or check | Rule it demonstrates |
| --- | --- |
| Mixed Income and Expense Payments | Each source is represented once, preserving effective dates, positive original amounts, confirmed rates, revisions, and source identifiers. Older voided records appear with zero financial contribution. |
| Combined filters and paging | Unicode Note matching, category namespaces, month, Recorder, type and status combine. Same-date ties remain stable and all 27 matches contribute to the summary before the 25-row first page is exhausted. |
| Signed conversion boundaries | The exact 10.004 less 5.006 scenario returns 5.00 Net Cash Flow; an exact negative half-cent returns -0.01. Source IDs shared across tables remain distinct when type-qualified. |
| Workspace and Membership access | Owners, Editors and Viewers see only their Workspace. Removing a Recorder prevents later reads from their account while preserving the historical filter option. Hosted identity checks apply the same restrictions. |
| Changes to source records | Correcting date, Category, amount or rate changes subsequent results. Stale mutations fail and confirmed deletion removes the source from the next summary. |
| Legacy Expense-only migration | A full suite initially detected an Expense-only history query referencing an Income table that did not yet exist. Type-specific reads now query only their applicable source and the old migration test passes. |

- The final full suite passed all 67 tests after the legacy compatibility repair and both review refinements. Type checking and the production build passed.
- The existing Expenses UI was exercised against the actual local Worker and demo database at desktop and phone widths in English and Arabic. A temporary fixture created 26 matching Expenses and one matching Income. The existing ledger still displayed 26 results and 26.00 USD total, supported combined filters and Load more, and omitted mutation actions for a Viewer. The UI fixture was removed afterward. Live API parity was also checked after the review refinements. [Lovable Expenses reference](../../design/screenshots/expenses_page.png)

## 6. What this changes for later work

Ticket 03 can replace the monthly Income ledger's data read with `GET /api/transactions?type=income`, using its matching received totals, month and Recorder options, and cursor. Ticket 05 can use the same read for mixed transactions and the shared signed Net Cash Flow summary. The original source IDs and reviewed revisions let those screens continue using existing Income and Expense detail and mutation operations. Future reports can reuse the common calculations from the read model.

## 7. Risks, shortcuts, and uncertainties

- The shared query reads the full filtered set to calculate exact summaries and perform Unicode Note matching, as the existing Expense history did. **Inferred:** A substantially larger dataset may merit query or aggregation optimization.
- The browser walkthrough uses responsive local Chromium viewports and the local Worker. Hosted and physical-device browser verification remain outside this check.
- A row's `revision` is a reviewed source version. A concurrent edit can make it stale. The existing source mutation APIs validate the revision during the write.

## 8. Concepts to know before changing the code

- A **Transaction** is incoming Income or an outgoing Payment for an Expense. Its typed key keeps the two source kinds distinct.
- The effective date is the saved Income Date or Payment Date. Creation time and typed ID give consistent tie ordering.
- Pagination selects a page from the matching history while the summary is calculated from every match.
- A **Converted Total** is a saved-rate USD aggregate. Net Cash Flow is the exact signed difference of received and spent values, rounded once.
- The unified history is a read contract. The existing source-specific record, correction, and deletion operations govern changes to financial entries.

## 9. Quiz

1. Why does the combined history keep both the Expense ID and its Payment ID?
2. If 27 records match and the first page contains 25, how many contribute to the count and financial summary?
3. How is a legacy Voided Expense handled by the Net Cash Flow calculation?
4. Why can the displayed Net Cash Flow differ by one cent from subtracting the displayed received and spent figures?

### Answers

1. The Expense ID identifies the source detail/action, while the Payment ID identifies the outgoing movement and supports future Wallet linkage.
2. All 27 match the count; every active matching movement contributes to the financial totals.
3. It remains reviewable and contributes zero to financial totals.
4. The exact signed difference is rounded once, while the received and spent totals are each rounded independently for display.
