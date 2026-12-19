# Transaction Ledgers Ticket 05 — Review All Transactions alongside Income and Expenses

## 1. What this ticket delivers

The Workspace now has one Transactions navigation item containing All, Expenses and Income tabs. All opens by default and combines incoming Income and outgoing Expense Payments in chronological order. Members can filter by Note, Category, effective-date month, Recorder and legacy Void status, page through matches and see the complete received and spent USD totals, their original currency breakdowns and Net Cash Flow. Owners and Editors use the existing source-specific forms and actions. All active members can review source details and Correction history and return to the initiating tab with its filters preserved. The implementation is in `d756591` and Standards refinements are in `1610f43`. [Ticket 05](../../../.scratch/transaction-ledgers/issues/05-review-all-transactions.md) · [Feature spec](../../../.scratch/transaction-ledgers/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Navigation and tabs | `src/components/AppNavigation.tsx`, `src/TransactionsScreen.tsx`, `src/App.tsx` | Group history destinations into one navigation item, add keyboard-accessible tabs, preserve visited tab state and coordinate saved details and return destinations. |
| Combined read | `src/AllTransactionsHistory.tsx`, `src/useHistory.ts` | Read the combined Transaction history with both source types, reuse search, cancellation, pagination and error states, and accept the complete cash flow summary. |
| Shared presentation | `src/HistoryFilters.tsx`, `src/HistoryLedger.tsx`, `src/ExpensesHistory.tsx`, `src/IncomeHistory.tsx` | Group source-qualified Categories, display direction and Void badges, complete received/spent/net summaries, and retain the type-specific filters and rows. |
| Source actions | `src/TransactionRowActions.tsx`, `src/DeleteRecordAction.tsx` | Reuse source-specific correction and deletion actions on all tabs and preserve the reviewed revision when a Delete dialog is rapidly closed and reopened. |
| Localization and styling | `src/copy.ts`, `src/styles.css` | Add bilingual labels and Transaction result counts, semantic direction colors, centered mobile navigation and responsive cards with heading spacing in both languages. |
| Tests | `test/expense-copy.test.ts` | Check localized singular and plural Transaction counts with English digits. |

## 3. How the pieces connect

A member opens Transactions and filters to November. That month includes 2,000 USD Income and 1,200 USD spending. The existing Transaction query provides the exact filtered totals before the browser displays the ledger.

```text
Transactions navigation
  -> All tab is selected
  -> HistoryFilters combines Note, Category, month, Recorder and status
  -> useHistory requests GET /api/transactions with filters and cursor
  -> Worker verifies active Workspace Membership
  -> Read Income and Expense Payment sources, order matches and calculate exact totals
  -> HistoryResults shows the complete count and a 25-row page
  -> CashFlowSummary shows 2,000.00 received, 1,200.00 spent, 800.00 net USD
  -> Select a row and open its source details or Correction
  -> Save refreshes visited tab queries and shows the saved entry
  -> Back returns to the initiating tab and filters
```

The browser uses the Worker-provided totals, including its exact signed Net Cash Flow. If exact received Income is 10.004 USD and exact spending is 5.006 USD, the visible totals are 10.00 USD received and 5.01 USD spent. The exact net is 4.998 USD and displays as 5.00 USD. Older Voided rows remain reviewable with zero contribution to financial totals. [Transaction history](../../../server/workspace-transactions.ts) · [Money calculations](../../../shared/money.ts) · [Combined ledger](../../../src/AllTransactionsHistory.tsx)

## 4. Decisions made

| Decision | Rationale |
| --- | --- |
| One Transactions navigation destination with three tabs. | The approved spec combines the two existing ledgers with All and uses the selected tab to resolve the global add action. |
| Mount tabs when first visited and retain them during tab switches and details. | **Inferred:** This preserves each tab's independent filters and results while avoiding an initial request for every ledger. Shared mutation invalidation refreshes visited tabs after a save, deletion or stale review. |
| Use the existing combined history contract and source-specific write APIs. | The common read model exposes typed identities and complete matching financial totals. Existing Income, Expense and Payment records remain authoritative. [ADR 0006](../../adr/0006-share-transaction-read-model.md) · [ADR 0003](../../adr/0003-store-expenses-and-payments-separately.md) |
| Group Categories using the source catalog and stable identifiers. | An Expense Other and Income Other have distinct identifiers, so the grouped filter and selected label clearly identify the source of the chosen Category. |
| Show combined received, spent and net values directly from the Worker. | The approved calculation uses saved rates and exact signed rounding. Independent rounding of the two displayed aggregates can differ by one cent from the Net Cash Flow. [ADR 0001](../../adr/0001-preserve-payment-amounts-and-rate.md) |
| Review saved details after either source correction. | The current feature spec requires review even when a saved Correction moves the row outside the active filter. This extends the earlier Expense row correction return behavior to saved-entry review and Back to the original tab. [ADR 0004](../../adr/0004-preserve-values-on-correction.md) |
| Keep the reviewed deletion snapshot on a rapid dialog reopen. | The previous native close event could arrive after reopening and clear the new confirmation. Ignoring a delayed close event while the dialog is open preserves the reviewed revision. [ADR 0005](../../adr/0005-permanently-delete-expenses.md) |
| Let summary cards and row groups reflow for exceptionally large amounts. | The supported LBP amount and rate can yield a converted value longer than one mobile card. The 320px check prompted stacked cards and readable wrapping without horizontal overflow. |

## 5. Review and verification

### Standards

The Standards review identified a heading letter-spacing mismatch against the Lovable handoff and two maintainability suggestions. Commit `1610f43` applies the documented English and Arabic heading tracking, derives the transaction-tab guard from its existing tuple, and consolidates filter presentation rules by view. The mobile plus was also centered with the reference's compact navigation labels. The focused rereview found all three findings resolved and no new issues.

### Spec

The independent Spec review found zero missing, partial, incorrect or unrequested Ticket 05 requirements. The combined ledger, filters, exact totals, source actions, permissions and tab restoration meet the approved acceptance criteria.

### Checks

| Test or check | Rule it demonstrates |
| --- | --- |
| Browser TDD assertions | The initial Transactions navigation/default All and mixed ledger search/800 USD Net Cash Flow assertions failed before implementation and passed afterward. |
| Worker integration | Existing tests cover mixed source projections, stable type-qualified IDs, combined filters, paging, source-specific Category identifiers, exact positive and negative rounding, legacy Voids, Workspace isolation and source mutations. |
| Full mixed browser fixture | 29 matching mixed transactions include both currencies, distinct Other Categories, saved LBP rates and a legacy Void. The 25-row first page and Load more reach every match while totals remain complete. |
| Grouped filters and status | Combined Note, month, Category and Recorder filtering is applied. Active includes incoming Income and paid Expenses; Voided finds the retained legacy entry with zero financial contribution. Clear filters, no-match, loading, empty response and error/retry states work. |
| Navigation and saved details | All and both type-specific tabs retain their separate filters; the global plus follows the selected tab, forms replace the chooser, and Back returns to the initiating context. Home and Members retain their prior chooser behavior. |
| Source mutations | Both Income and Expense Corrections open the saved details and preserve the prior filters, including an out-of-filter save. Confirmed deletion refreshes related tabs. A rapid cancel and reopen of a Delete confirmation was reproduced and repaired. |
| Membership | Owner and Editor can record either source and review corrections; Viewer can review both detail types and history without add, edit or delete controls. Existing Worker authorization checks continue to pass. |
| Responsive English and Arabic | Desktop and mobile tab, summary, ledger and chooser layouts were compared with the approved reference. Keyboard navigation respects LTR/RTL. A 320px large-value fixture fits the body, card, row and bottom navigation without horizontal overflow. |

All 70 automated tests, type checking and the production build passed after the final review refinements. The final full browser walkthrough passed with temporary entries, and a subsequent check confirmed those entries were removed. [Lovable Expenses reference](../../design/screenshots/expenses_page.png) · [Lovable dialog reference](../../design/screenshots/expense_popup.png)

## 6. What this changes for later work

All five Transaction Ledgers tickets are complete. The next planned feature, monthly Net Cash Flow, can query the shared Transaction history by effective-date month and display its received, spent and signed net values on the financial overview. Later dashboard and analytics features can build on the same authoritative financial calculation, while Wallets will need their own balance and movement requirements.

## 7. Risks, shortcuts, and uncertainties

- The final checks used the local Worker, local demo database and Chromium desktop and phone viewports. Hosted and physical-device verification remain pending.
- The existing shared history calculation reads all matching source rows for exact sums and Unicode Note matching. **Inferred:** Larger datasets may eventually need read or aggregation optimization.
- Native grouped select option appearance varies by platform. The option text includes the source type, with the closed control following the agreed Masroufna style.

## 8. Concepts to know before changing the code

- Transactions is the navigation group; All is the default combined read, while the Expenses and Income tabs choose the corresponding source type.
- `Transaction.id` qualifies the source type and stable source identity; source detail, Correction and Delete operations use the original source ID.
- Count and financial totals describe every filtered entry, including rows on subsequent cursor pages.
- Net Cash Flow is the exact signed aggregate rounded once. Legacy Voided Payments appear in history with zero financial contribution.
- Each mounted tab retains its own filter state, and the common history version invalidates its read after successful financial mutations.

## 9. Quiz

1. What does the All tab's status filter do when selecting Active?
2. Why can the number of displayed rows differ from the matching count?
3. What is the net cash flow when 2,000 USD is received and 1,200 USD is spent?
4. Why does the combined ledger keep Income Other and Expense Other as separate Category choices?
5. What happens if a correction moves an entry outside the initiating tab's filters?

### Answers

1. It includes Income and paid Expenses and excludes Voided Expenses.
2. The browser loads one cursor page at a time, while the Worker computes the matching count and totals over every filtered entry.
3. 800.00 USD.
4. The source-specific categories have different meanings and stable identifiers, even when their visible labels coincide.
5. The app refreshes the history but opens the updated source details first. Back restores the initiating tab's filters and current matches.
