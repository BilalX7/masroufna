# 02: Create and use custom Expense Categories

[Feature spec](../spec.md)

**What to build:** An Owner can create a custom Expense Category in Settings, and Owners and Editors can record or correct Expenses under it. Members can then find and review the categorized spending in the existing financial views.

**Blocked by:** 01 — View the Workspace Category Catalog.
**Status:** ready-for-agent

Product owner approved implementation. Complete and reviewed.

## Acceptance Criteria

- [x] Create an Expense Category from the Expense tab using a form with the type established, English and Arabic name fields, and a choice of supported icons and colors. At least one name is required. Trim names, use the current-language label with fallback, reject blank or invalid choices, and reject duplicate effective names within the same Workspace and Category type using case-insensitive English comparison. Enforce the rules on the server, including concurrent creation and retries.
- [x] Only the active Workspace Owner can create Categories. Reject Editor, Viewer, removed-member and cross-Workspace catalog mutations and use the current role on subsequent requests. The successful Category is visible in the catalog with its appearance and an accurate association count.
- [x] Use the current Workspace's active Expense Categories in searchable create and Correction pickers. Owners and Editors can assign a custom Expense Category in USD or LBP, save and reread the Expense, and correct its Category to another active Expense Category. Invalid, wrong-type and foreign-Workspace Category assignments are rejected. Preserve saved rates, amount, note, dates, attribution, Billing Months, atomic Correction history and stale revision checks.
- [x] Render the current name, icon and color for custom and starter Expense Categories in saved details, Correction history, recent Expenses, the Expenses and All Transactions ledgers, and Home's monthly spending Category breakdown. Resolve references through the existing authoritative Expense and Payment records and the shared Transaction read model. Groups and filters use the stable type-qualified Category identity.
- [x] Filter Expenses and All Transactions by a custom Expense Category alongside the existing filters and pagination. Matching counts and exact financial summaries cover all matching records. A Correction updates the previous and new Category groupings using the existing exact saved-rate calculations. Legacy Voided Expenses remain discoverable with zero contribution to financial totals.
- [x] Preserve existing Income, starter Expense and typed/spoken Expense entry behavior as the custom Expense catalog is introduced. Reuse the Category creation, validation and presentation patterns for the subsequent Income slice.
- [x] Extend local Worker and D1 coverage for Category creation, duplicate input, permission changes, isolation, custom assignments and Corrections, filter counts, historical references, legacy Voids and exact USD/LBP totals. Walk through the Settings creation and Expense entry, detail and review surfaces on desktop and mobile in English and Arabic, including fallback names and picker search. Run the established tests, type checking and production build.

## Comments

Implemented in `af2a808`, with review fixes in `329a5a1`. Spec review identified picker freshness in an open draft and source-type qualification at the shared ledger filter boundary. Standards review suggested centralizing active Category search and label logic, avoiding repeated Category existence queries and distinguishing active assignment eligibility from catalog existence. All findings were resolved and both independent re-reviews passed. The final suite passed all 75 tests, TypeScript, the production build and Chromium English/Arabic desktop and mobile checks. The build reports a 502 kB initial chunk warning despite loading Settings on demand. The mutation walkthrough used an isolated disposable D1 database that was removed, and the final picker freshness, starter recognition and 320px form checks cancelled all drafts. Applied migration 0015 to the local demo database. [Learning note](../../../docs/tickets/custom-categories/02-create-and-use-custom-expense-categories.md)
