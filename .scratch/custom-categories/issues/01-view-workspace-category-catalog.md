# 01: View the Workspace Category Catalog

[Feature spec](../spec.md)

**What to build:** An Owner can open Settings → Categories and review the Income and Expense Categories belonging to their Workspace. Existing and new Workspaces start with the current catalog, and existing financial history carries forward intact.

**Blocked by:** None (can start immediately).
**Status:** ready-for-agent

Product owner approved implementation. Complete and reviewed.

## Acceptance Criteria

- [x] Existing Workspaces receive their own 17 Expense Categories and seven Income Categories, preserving the established starter identities, English and Arabic labels, icons and colors. Catalog initialization is repeatable without duplicating Categories. Persist the stable Category identity, Workspace, type, names, icon, color and active or archived status so subsequent management tickets can use the same catalog.
- [x] A new Workspace opened through a Pilot Invitation receives the same starter catalog once and its Owner can immediately record both Expense and Income entries through the existing flows.
- [x] Migrate existing Expense and Income records with USD and LBP amounts, confirmed rates, Billing Months, attribution, a Category Correction and a legacy Void. Verify saved records, previous category values, identifiers, Category groupings, and financial totals remain accurate. Legacy Uncategorized Income stays readable as a reserved historical classification outside the manageable catalog.
- [x] Provide a Workspace-scoped catalog read operation protected by active Membership. All members can read Category data needed for financial presentation and filtering. Keep the Settings management destination Owner-only, respect subsequent role or Membership changes, and prevent cross-Workspace catalog access.
- [x] Owners can navigate to Settings → Categories from the desktop and mobile shell. Show Expense and Income tabs with searchable active Category lists, current-language labels with fallback, approved icons and colors, and counts of associated current Expenses or Income entries. Include legacy Voided Expenses in association counts. Provide localized loading, empty, error and retry states.
- [x] Verify migration, new Workspace initialization, association counts, role checks, and catalog isolation through existing local Worker and D1 integration tests. Compare the rendered English LTR and Arabic RTL management screen and navigation on desktop and mobile with the approved Lovable form, Category mark, settings navigation and surface patterns. Run the established tests, type checking and production build.

## Comments

Implemented in `5db40b1`, with review fixes in `926f541`. Spec review detected a Workspace creation gap between migration backfill and trigger installation. Standards review identified missing `money` typography, oversized medium Category glyphs, missing coral retry presentation and Settings action transitions. The catch-up migration and visual refinements resolved all reported findings on both independent re-reviews. All 73 tests, type checking, production build, and local Chromium desktop and mobile English/Arabic walkthroughs passed. Applied all three additive migrations to the local demo database. [Learning note](../../../docs/tickets/custom-categories/01-view-workspace-category-catalog.md)
