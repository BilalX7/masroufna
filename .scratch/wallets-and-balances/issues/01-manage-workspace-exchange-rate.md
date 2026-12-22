# 01: Manage the Workspace Exchange Rate

[Feature spec](../spec.md)

**What to build:** An Owner can view and change their Workspace Exchange Rate. The updated rate is suggested when recording new LBP Income and Expense Payments, and existing confirmed rates continue to determine historical reports.

**Blocked by:** None (can start immediately).
**Status:** ready-for-agent

Product owner approved the feature and ticket breakdown. Complete and reviewed.

## Acceptance Criteria

- [x] Existing and newly created Workspaces have a reference rate of 90,000 LBP per USD. Initialization is repeatable, preserves all existing transactions and keeps each Workspace's setting independent.
- [x] An Owner can open the rate setting from the existing Workspace management experience, see the current rate and save a valid positive LBP-per-USD value. Editors and Viewers have read-only access to the reference rate. Server-side authorization enforces active Membership, Owner status, Workspace scope and numeric validation.
- [x] New LBP Income and Expense forms use the current Workspace Exchange Rate as their suggested rate, retain the member's ability to override and confirm it, and preserve unfinished drafts when loading or saving fails. USD entry continues to use its original amount.
- [x] Changing the rate preserves every previously confirmed Income Rate and Payment Rate, original amount and currency. Existing Converted Totals, monthly Net Cash Flow and financial history remain reproducible. A Correction starts with the record's saved rate.
- [x] Reuse the existing localized shared action feedback, loading, validation, error and retry behavior and Lovable-aligned Settings patterns in English LTR and Arabic RTL on desktop and mobile.
- [x] Verify migration, new Workspace initialization, permissions, Workspace isolation, invalid inputs, rate changes, new form suggestions and historical reporting through the existing local Worker and D1 boundary and representative browser flows. Run the established tests, type checking and production build.

## Comments

Implemented in `9290d3b` with review fixes in `5cebeba`. All 104 tests, TypeScript and production build passed. The three targeted integration tests, TypeScript and build passed again after review fixes. The disposable browser walkthrough verified Owner rate validation and save, lost-response review, read-only Editor and Viewer Settings, new LBP suggestions and overrides, previous confirmed rates in Corrections, retry with retained form and Settings drafts, rejected Income save and successful retry, USD entry during rate-load failure, and English LTR and Arabic RTL desktop and mobile layouts. Repeated local migration and seeding retained the saved reference rate. Standards and Spec findings were addressed. [Learning note](../../../docs/tickets/wallets-and-balances/01-manage-workspace-exchange-rate.md)