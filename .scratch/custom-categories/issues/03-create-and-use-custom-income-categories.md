# 03: Create and use custom Income Categories

[Feature spec](../spec.md)

**What to build:** An Owner can create custom Income Categories in Settings, and Owners and Editors can use them for Income entries and Corrections. Income and All Transactions history display their current Category labels and support accurate type-specific filters.

**Blocked by:** 02 — Create and use custom Expense Categories.
**Status:** ready-for-agent

Product owner approved implementation. Complete and reviewed.

## Acceptance Criteria

- [x] Extend the existing Category creation form and catalog operation to the Income tab, with the same name, bilingual fallback, icon and color, duplicate, Workspace, role and concurrent creation rules. The same effective name is allowed in the Expense and Income catalogs, and each Category's type is permanent.
- [x] Update the persistence constraints that limit Income to predefined Category identifiers. Preserve existing Income identities, original amounts, currencies, rates, dates, attribution, revisions, previous Category references and all Correction history through the migration. Existing Income and Expense views and totals continue to work.
- [x] Owners and Editors can select an active custom Income Category in searchable create and Correction pickers, record USD and LBP Income under it, and correct the Category while preserving the previous assignment in atomic Correction history. Use the authenticated Workspace's catalog and reject inactive, wrong-type, invalid and foreign-Workspace assignments while retaining existing role and revision checks.
- [x] Legacy Uncategorized Income remains visible in historical rows, details, filters and Correction history, and its reserved classification is unavailable in new entries and the Owner-managed catalog. Saving a Correction on an existing Uncategorized Income entry requires selecting an active Income Category.
- [x] The current localized name, icon and color appear on Income and All Transactions rows, details and Correction history. Income Category filters are searchable, type-qualified and work alongside existing search, date, Recorder and status filters. Group Category choices in All by type to distinguish identically named Income and Expense Categories. Preserve count, pagination, exact saved-rate totals and Net Cash Flow behavior across the complete matching set.
- [x] Settings reflects current Income association counts after recording, correcting or deleting Income. Expense catalog behavior, classification and Home spending presentation are preserved.
- [x] Extend local Worker and D1 tests for migration, both catalog types, equal labels across types, locale fallback, Income creation and Correction, legacy Uncategorized Income, isolation and permissions, type validation, combined filters, full matching summaries and exact mixed-currency totals. Verify Income Settings, recording, historical filters and details on desktop and mobile in English LTR and Arabic RTL. Run the established tests, type checking and production build.

## Comments

Implemented in `bc25ca3`, with review fixes in `7b9e4a0`. Standards review identified repeated Membership identity checks and a fallback-label type name that included historical Uncategorized Income. Spec review identified the Category filter trigger's accessible label, which now communicates the selected Category and type. Both independent re-reviews passed. The final suite passed all 78 tests, TypeScript and the production build. Chromium walkthroughs of the Owner, Editor and Viewer flows passed at desktop and phone sizes in English and Arabic. A 320px Arabic legacy Income Correction requires an active Category and preserves the previous Uncategorized Income label in history. The walkthrough used an isolated disposable D1 database, removed after verification. Migration 0016 was applied to the local demo database. [Learning note](../../../docs/tickets/custom-categories/03-create-and-use-custom-income-categories.md)
