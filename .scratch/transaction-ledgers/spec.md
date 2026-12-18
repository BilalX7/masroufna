# Transaction Ledgers and Income Parity

Status: ready-for-agent

Product scope and implementation ticket breakdown approved. Implement one ticket at a time, in dependency order.

## Problem Statement

Workspace members need the same tools for recording and finding Income that they already use for Expenses. They also need a combined chronological history of money received and spent. The global add action should open the relevant form when the member is already reviewing one transaction type and offer a choice elsewhere.

## Approved Solution

Introduce categorized Income, live and historical USD equivalents for LBP Income, a full Income history with matching totals, and a context-aware add action. Build a shared Transaction read model that can supply the Income and Expenses ledgers and a new All Transactions view. Keep the existing Income, Expense, and Payment records as the authoritative sources. The Transactions destination has All, Expenses, and Income tabs.

## User Stories

1. As an Owner or Editor, I want the global plus on Expenses to open Add Expense directly and on Income to open Add Income directly.
2. As an Owner or Editor on Home, Members, All Transactions, or another shared destination, I want the plus to offer Income and Expense choices, with recognizable emojis and clear labels.
3. As an Owner or Editor, I want to assign an Income Category when recording or correcting an Income entry.
4. As a member with older Income records, I want to find them as Uncategorized and categorize them when correcting them.
5. As a member recording LBP Income, I want to see its live USD equivalent at the displayed Income Rate and find that equivalent later at the saved rate.
6. As a Workspace member, I want to search and filter Income across all months and see its matching count, Converted Total, and original USD and LBP totals.
7. As a Workspace member, I want one Transactions destination with All, Expenses, and Income views so I can review money received and spent chronologically.
8. As a Workspace member, I want the All view to show total received, total spent, and Net Cash Flow for the complete filtered results.
9. As a Workspace member, I want to open a specific entry from each ledger and inspect its saved details and Correction history. Owners and Editors can also correct and delete it.
10. As a member recording or correcting a transaction, I want to review the saved entry immediately and return to my originating view with its filters preserved.
11. As a Workspace member, I want the same privacy, role permissions, and English and Arabic experience in all views.

## Implementation Decisions

### Income Categories and currency conversion

- Add one required Income Category to new Income entries, using stable bilingual category identifiers. The starter list is Salary, Freelance, Business, Rental Income, Gifts & Family Support, Investment Income, and Other. Present the picker using the existing Expense category design. The Income and Expense category catalogs have distinct meanings and identifiers.
- Preserve existing Income with Uncategorized as its legacy category. Include Uncategorized in the relevant history filter and show it on old rows and details. When correcting an older uncategorized entry, require the member to select one of the starter categories before saving. Preserve the old value in Correction history. Record category changes atomically alongside other corrected values and the existing revision checks.
- Keep the original USD or LBP amount and confirmed Income Rate. For valid LBP amounts and rates, display the live USD equivalent in the add and correction forms using the existing money conversion helper. A suggested Income Rate remains editable and defaults to 90,000 LBP per USD. Show the original LBP amount and equivalent USD amount in ledger rows and saved details. USD entries use their original amount directly. Derive conversions from the saved rate when reading the entry.

### Shared Transaction domain and history read

- Follow [ADR 0006](../../docs/adr/0006-share-transaction-read-model.md). Each Income entry supplies one incoming Transaction. Each Payment associated with an Expense supplies one outgoing Transaction. Include the related Expense details for the outgoing Transaction without counting the Expense as a separate movement.
- Expose stable type-qualified source identifiers, effective date (Income Date or Payment Date), creation order, original amount, currency, saved rate when applicable, USD equivalent, Category, Note, Recorder, and legacy Void information. Keep Expense and Payment identities available for existing detail actions and future Wallet linkage.
- Use one Workspace-scoped read and calculation contract for all ledgers. Apply the existing active Membership checks and preserve Owner, Editor, and Viewer permissions. Project current source records directly so a Correction or Delete is reflected on the next read. Preserve existing Expense and Income detail and mutation operations, including revision checks and Correction history.
- Filter by a case-insensitive substring of the saved Note, effective-date month, the original Recorder, and a type-qualified Category. Combine active filters. An Income entry or an active paid Expense contributes its recorded movement to totals. Legacy Voided Expenses stay discoverable and count as matches, with their amount excluded from financial totals.
- Sort newest effective date first, then creation time and a stable type-qualified identifier as tie-breakers. Page through the filtered results using Load more. Calculate the count and summaries across all matching records, including those yet to load. Support historical Recorders whose Membership has since changed.
- Use exact money calculations and each LBP entry's confirmed rate. Round Converted Totals once at the aggregate level, preserving the existing Expense rules. For Net Cash Flow, sum the exact signed amounts and round once to the nearest USD cent. The independently rounded received and spent displays can differ from the displayed net by one cent because each aggregate is rounded separately.

### Income history

- Default Income to all months, with Note search, Category, month, and Recorder filters. Include Clear filters. Refresh queries when filters change, reset pagination, and provide loading, retry, empty-history, and no-matching-results states.
- Show the matching count, Converted Total received in USD, and original received USD and LBP totals. Use the desktop table and mobile list patterns from Expenses, with distinct Income Category marks, localized amounts, dates, notes, and Recorder. Use Category as the mobile label when Note is blank.
- Give Owners and Editors the existing correction and confirmed deletion actions directly on rows, and allow all active members to open details. Refresh filtered results and totals after successful mutations. Preserve filters when returning from details and actions. Income has no Void status filter.

### Context-aware add action and navigation

- The global plus on the Expenses view opens Add Expense, and on the Income view opens Add Income. On Home, Members, All Transactions, and other destinations, open a compact chooser with two labeled and recognizable emoji options, Income (money received) and Expense (money spent). Use Lovable modal styling and positive and outgoing semantic colors. Desktop and mobile follow the same contextual behavior.
- Choosing a type replaces the chooser with the corresponding form. Dedicated page-specific add actions remain direct shortcuts where present. Show add actions only for Owners and Editors. Closing or cancelling returns to the originating view with its context intact.
- After a successful create or correction, let the member review the saved entry even when its date or category falls outside the originating filters. Back returns to the originating view and filters. Refresh matching rows and totals after corrections and deletions.

### All Transactions

- Group the history destinations under one Transactions navigation item on desktop and mobile. Present All, Expenses, and Income tabs with All as the default view. The type-specific tabs retain their established filters, rows, and summaries. Maintain the active tab and its filter context when opening and returning from details or actions.
- Show a single chronological ledger in All, with visibly distinguishable incoming Income and outgoing Expense rows and type-specific Category labels. Present original amounts, currency, and USD equivalents for LBP. Apply type, Note, month, Recorder, and Category filtering using the tabs and the shared toolbar. Group Category choices by their type to distinguish identical labels. Give All an All, Active, and Voided status filter. Active includes Income and paid Expenses, and Voided matches legacy Voided Expenses. The Expenses tab retains Paid and Voided filtering.
- Report the complete matching count, total received, total spent, and Net Cash Flow in USD. Show the original USD and LBP received and spent breakdowns. Net Cash Flow reflects the filtered matching active Transactions. Keep legacy Voided entries labeled and reviewable with the same deletion and detail behavior as Expense history.

## Testing Decisions

- Use the existing local Worker and migrated D1 integration-test boundary. Cover migration of existing Income, categorized USD and LBP entries, invalid categories, live and saved conversion, category Correction history, and historical attribution. Verify that changing a default rate cannot alter an existing entry's equivalent.
- Cover mixed transaction order and pagination, combined filters, identical category names from different types, counts and totals across unloaded rows, exact conversion and net rounding, legacy Voids, and immediate effect of Correction and Delete. Verify existing Expense history and Income detail operations continue to work.
- Verify workspace-scoped reads for every ledger and all three roles, rejection of unauthorized mutations, and access changes on subsequent requests. Retain existing stale-write protection.
- Walk through the plus button on every destination, chooser selection and cancellation, both forms, the three tabs, filter interactions, and save/details/return flow. Check Owners, Editors, and Viewers on desktop and mobile in English LTR and Arabic RTL. Compare the rendered UI with Lovable's Expense ledger, modal, and navigation patterns.

## Roadmap Relationship

This feature is a follow-up to Income Recording and Full Expenses History. Its transaction history and filtered summaries prepare the shared calculations and read model for the subsequent planned roadmap.

1. **Net Cash Flow** — monthly income, expenses, and surplus or deficit, reusing the Transaction calculation introduced in the ledger.
2. **Dashboard expansion** — the broader financial overview, spending trends, and dashboard presentation.
3. **Custom Categories** — personalized categories and management of category catalogs.
4. **Wallets and balances** — actual USD and LBP cash balances, with opening balances and Wallet-linked movements.

The All Transactions summary provides net cash flow for the current filtered ledger. The next Net Cash Flow feature can use that same calculation for its monthly financial overview. This feature uses predefined Income Categories. Wallet balances, transfers, reserves, financial advice, and AI implementation belong to their respective future features.

## Further Notes

- [Glossary](../../GLOSSARY.md) · [Shared Transaction read model ADR](../../docs/adr/0006-share-transaction-read-model.md) · [Separate Expense and Payment records](../../docs/adr/0003-store-expenses-and-payments-separately.md)
- [Income Recording spec](../income-recording/spec.md) · [Full Expenses History spec](../full-expenses-history/spec.md)
- [Design handoff](../../docs/design/DESIGN_HANDOFF.md) · [Expense ledger reference](../../docs/design/screenshots/expenses_page.png) · [Expense popup reference](../../docs/design/screenshots/expense_popup.png)
