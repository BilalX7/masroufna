# Custom Categories Ticket 02 — Create and use custom Expense Categories

## 1. What this ticket delivers

An Owner can open Settings → Categories → Expenses and add an Expense Category with a name in English, Arabic or both, an icon and a color. Owners and Editors can search the current catalog while recording or correcting an Expense, including using a new Category in USD or LBP. Members can find the classified spending in Home, the Expenses and All Transactions ledgers, saved details and Correction history. Existing Category identities keep their financial groupings, and the catalog shows current association counts.

The reviewed diff runs from `0973737` to `329a5a1`. It contains implementation commit `af2a808` and review refinements in `329a5a1`. [Ticket 02](../../../.scratch/custom-categories/issues/02-create-and-use-custom-expense-categories.md) · [Feature spec](../../../.scratch/custom-categories/spec.md) · [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md)

## 2. Files changed

| Role | File | What changed |
| --- | --- | --- |
| Database | `db/migrations/0015-category-name-uniqueness.sql` | Adds effective name comparison keys and two Workspace/type-scoped unique indexes covering English and Arabic display names with fallback. |
| Shared model | `shared/categories.ts`, `shared/expenses.ts`, `shared/request-errors.ts` | Defines supported appearance choices, Category creation input and shared catalog name/search helpers. Allows stable custom Expense Category identifiers and localized validation codes. |
| Catalog rules | `server/workspace-categories.ts`, `server/http.ts` | Implements Owner-only Category creation, trims the names, validates the palette and creates a stable identifier. Checks active Expense Category eligibility and historical catalog existence. |
| Expense rules | `server/household-expenses.ts` | Checks active, correctly typed Workspace Category assignments when recording and correcting, including the predicates in the atomic writes. |
| Financial reads | `server/workspace-transactions.ts` | Resolves the selected Category's source type at the filter boundary and matches the stable identifier within that source, preserving summaries and pagination. |
| Browser catalog | `src/WorkspaceCategories.tsx`, `src/api.ts`, `src/App.tsx` | Shares the authenticated Workspace catalog across signed-in screens, refreshes it on relevant navigation and focus, and exposes read and creation operations. Loads Settings on demand. |
| Settings | `src/CategoryCatalog.tsx`, `src/CategoryCreateForm.tsx`, `src/copy.ts` | Provides the Owner's Expense Category creation dialog, bilingual names, icon/color preview, validation and refreshed catalog. |
| Expense entry | `src/ExpenseForm.tsx`, `src/components/CategoryPicker.tsx`, `src/expense-suggestions.ts` | Adds a searchable active Expense Category picker that refreshes when opened. Preserves the existing starter recognition and Income picker behavior. |
| Presentation | `src/components/CategoryMark.tsx`, `src/CorrectionHistory.tsx`, `src/DeleteExpenseAction.tsx`, `src/HistoryFilters.tsx`, `src/HistoryLedger.tsx`, `src/MonthlyDashboard.tsx` | Resolves current metadata in Category names, marks, detail fields, previous values, ledger options and monthly expense groupings. |
| Tests | `test/household-expenses.test.ts` | Adds end-to-end creation and use, case-insensitive duplicate and concurrent creation checks, foreign Workspace/type rejection, filtered pagination, Correction and archived-category validation. Legacy fixtures represent the older persisted schema directly before migration. |

## 3. How the pieces connect

For example, an Owner enters `Pet care` in English, leaves Arabic blank, chooses the paw print icon and a coral color, then saves. The Arabic display falls back to `Pet care`.

```text
Owner opens Settings and saves Category
  -> POST /api/categories with type = expense, names, icon, color
  -> Worker verifies active Owner Membership
  -> Validates metadata and inserts Category with a new stable ID
  -> Database indexes enforce uniqueness for effective EN and AR labels
  -> Catalog refresh shows the created Category

Editor opens Expense picker and searches the current catalog
  -> Selects the persisted Category ID and saves the Expense
  -> Server verifies active Workspace membership, type and availability
  -> Expense and Payment are written with existing atomic rules
  -> History filters resolve category type plus identity
  -> Home, ledgers and Correction history resolve current catalog metadata
```

Only the Category identity is assigned to the Expense. An Expense Correction that changes Pet care to Groceries records the former Category identity in the existing Correction history. For a $12 Expense and a 900,000 LBP Expense paid at 90,000 LBP per USD under Pet care, the group has a $22 Converted Total. A legacy Voided Expense contributes to the association count and filtered matching count while contributing zero to financial totals. [Expense rules](../../../server/household-expenses.ts) · [Shared history](../../../server/workspace-transactions.ts) · [Integration tests](../../../test/household-expenses.test.ts)

## 4. Decisions made

| Choice | Alternative considered | Reason and evidence |
| --- | --- | --- |
| Require one nonblank name, trim names and compare effective labels in both languages. | Require both translations. | The approved bilingual fallback works for households that supply names in one language. [Feature spec](../../../.scratch/custom-categories/spec.md) |
| Enforce unique effective labels with database indexes and normalized Unicode comparison keys. | **Inferred:** Check duplicates only before inserting in application code. | Simultaneous requests and retries must not create duplicate Categories. Existing seeds use the stored labels as their fallback comparison keys. The concurrent creation test verifies the invariant. [Migration 0015](../../../db/migrations/0015-category-name-uniqueness.sql) |
| Resolve and verify the Expense Category in the active Workspace, including write-time availability checks. | **Inferred:** Continue validating against the former static starter enumeration. | New Categories belong to individual Workspaces, and future archive/delete rules depend on verified assignments and durable identities. [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md) |
| Resolve filter type at the existing shared history boundary. | **Inferred:** Send the unqualified identity to both source queries. | Category filters identify the intended financial group, and a mismatch between an existing Transaction type filter and Category yields no matches. [ADR 0006](../../adr/0006-share-transaction-read-model.md) · [Spec](../../../.scratch/custom-categories/spec.md) |
| Share the catalog read across the authenticated app and refresh on opening the Expense picker. | **Inferred:** Fetch separate catalogs in each form and financial view. | New choices and current metadata are available across screens, and an Editor can find a newly created Category while keeping an unfinished draft. |
| Keep the reference colored-dot Category chips in desktop history and the Category glyph in mobile rows. | **Inferred:** Add a glyph to the desktop chip. | The approved Lovable handoff specifies those responsive treatments. Details, Correction history, Home and the picker display the Category glyph and label. [Design handoff](../../design/DESIGN_HANDOFF.md) |

## 5. Tests and their limits

| Test or check | Rule it demonstrates |
| --- | --- |
| Custom Category end-to-end request test | Owner-created Category, Editor assignment, USD/LBP exact totals, legacy Void treatment, historical Correction, counts, filtered pagination beyond one page and opposite-type empty results. |
| Validation and isolation test | Blank names, invalid appearance/type, duplicate effective names, Unicode case comparison, competing creation, retries, independent Workspace catalogs, foreign Category assignment/filter rejection and removed-member permissions. |
| Migration and existing regression tests | Preserves old Expense and Income data and original behaviors, including the earlier Workspace upgrade and Income Categorization migrations. |
| Disposable local Chromium walkthrough | Real creation, duplicate feedback, searchable Expense entry, saving, Home, both ledgers, Correction history, English/Arabic label fallback, Editor usage and responsive desktop/mobile views. The isolated app and D1 database were removed afterward. |
| Final read-only browser check | A browser-only catalog read containing a newly available Category refreshes the open draft's picker without losing amount or note. Starter typed entry applies Groceries correctly. The 320px create dialog fits. All drafts were cancelled. |

The initial tracer test failed because the catalog endpoint accepted reads only. Final verification passed all 75 automated tests, TypeScript and the production build. An intermediate full run identified the existing mixed-filter empty-result behavior, which was restored and verified in the final suite. The local browser checks compared the new screens with the approved reference shell, Category marks, modal styling, visual tokens and responsive patterns.

Spec review identified picker freshness and source-type qualification. Standards review identified duplicated Category selection/search logic, repeated Category existence checks and ambiguous helper names. Commit `329a5a1` addressed them, and both independent re-reviews found no remaining issues.

## 6. What this changes for later work

- Ticket 03 can reuse the Category creation dialog, normalized name uniqueness, catalog provider and shared presentation while integrating Income assignments and legacy Uncategorized Income.
- Ticket 04 will extend typed and spoken Expense recognition to the personalized catalog using current names. The existing starter matcher remains operational.
- Future rename, archive and delete operations can use current metadata and scoped stable identities, preserving historical records and assessing references. [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md)

## 7. Risks, shortcuts and uncertainties

- Existing starter metadata is retained as a display fallback and for the older Income and recognition paths during the approved incremental migration. Later tickets can consolidate those remaining paths.
- The production build succeeds with an approximately 502 kB initial client bundle and a chunk-size warning. Settings is loaded on demand to reduce the initial bundle.
- Browser verification ran on local D1, including the isolated temporary test environment. The hosted release remains a separate operation.
