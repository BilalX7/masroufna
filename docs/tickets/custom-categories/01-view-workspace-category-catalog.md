# Custom Categories Ticket 01 — View the Workspace Category Catalog

## 1. What this ticket delivers

Every existing and newly opened Workspace receives its own 17 Expense Categories and seven Income Categories. An Owner can open Settings → Categories, switch between Expense and Income, search in either language, and see the number of currently associated financial entries beside the established category icons and colors. All active Workspace members can read the catalog. Legacy Categorization and Transaction history remain available through the existing record views.

The reviewed implementation diff runs from `c515c42` to `926f541`. It includes implementation commit `5db40b1` and review fixes in `926f541`. [Ticket 01](../../../.scratch/custom-categories/issues/01-view-workspace-category-catalog.md) · [Feature spec](../../../.scratch/custom-categories/spec.md) · [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md)

## 2. Files changed

| Role | File | What changed |
| --- | --- | --- |
| Database | `db/migrations/0012-category-catalog.sql` | Defines the immutable starter templates and Workspace-scoped Category rows, and backfills existing Workspaces. |
| Database | `db/migrations/0013-seed-new-workspace-catalog.sql` | Adds an insert trigger that seeds the catalog in the same database operation as Workspace creation, including Pilot Invitation acceptance. |
| Database | `db/migrations/0014-recover-unseeded-workspace-catalogs.sql` | Repairs any Workspace created between the original backfill and trigger installation. The catch-up can be repeated without duplicating or resetting an initialized catalog. |
| Module interface | `shared/categories.ts` | Defines the catalog response, Category metadata, archive state and current association count. |
| Rules | `server/workspace-categories.ts` | Resolves the active Membership, reads the relevant Workspace's catalog and counts associated Expense or Income records by stable Category identity. |
| Worker routes | `server/http.ts`, `server/index.ts`, `server/local.ts` | Expose the read operation in the hosted and local request boundaries with existing authentication and error handling. |
| Browser API | `src/api.ts` | Provides the typed catalog read and participates in the existing Workspace access-refresh behavior. |
| Settings | `src/CategoryCatalog.tsx` | Renders the read-only tabs, bilingual search, counts, localized loading, empty and retry states. |
| Navigation | `src/App.tsx`, `src/components/AppNavigation.tsx` | Adds Owner-only Settings navigation in the responsive shell, including role-aware return paths. |
| Presentation | `src/components/CategoryMark.tsx`, `src/styles.css`, `src/copy.ts` | Uses stored Category appearance for the new screen while sharing the existing icon treatment, visual tokens, localization and responsive styling. |
| Tests | `test/household-expenses.test.ts` | Covers seeding, preservation of prior records, association counts, Workspace and Membership isolation, Pilot Invitation initialization and migration rollout recovery. |

## 3. How the pieces connect

An existing Expense or Income keeps the Category identifier it already uses. Each persisted catalog entry has the Workspace and Category identity, type, English and Arabic names, icon, color and archival state. The same identifier, such as `groceries`, can exist in independent Workspace catalogs. The `workspace_id` and Category identifier together identify the row.

```text
Existing Workspace -> migration backfill -> 24 catalog rows
New Workspace      -> database insert trigger -> 24 catalog rows

Owner opens Settings -> CategoryCatalog screen
  -> GET /api/categories
  -> Worker verifies active Workspace Membership
  -> Query Workspace catalog and associated record counts
  -> Browser displays localized labels, icons, colors and counts
```

Suppose Mom records a $12 groceries Expense and Dad records an additional groceries Expense that has an older Void record. Settings displays two associated records for Groceries. The month and Transaction summaries continue excluding the Voided Payment from spending. A previously used Electricity Category in an Expense's Correction history requires separate reference checks when deletion is introduced, so its current association count can be zero. [Catalog read](../../../server/workspace-categories.ts) · [Integration tests](../../../test/household-expenses.test.ts) · [ADR 0006](../../adr/0006-share-transaction-read-model.md)

The review uncovered a deployment timing gap. If a Pilot Invitation created a Workspace after the backfill migration committed but before the trigger migration was installed, its catalog could be empty. The final catch-up migration finds Workspaces without a catalog and fills them after the trigger is present. The regression test creates a Workspace between those migrations, verifies that it gets 24 rows, repeats the catch-up, and compares the unchanged result.

## 4. Decisions made

| Choice | Alternative considered | Reason and evidence |
| --- | --- | --- |
| Persist a per-Workspace catalog whose rows retain existing Category identities. | **Inferred:** Store catalog customization on the financial records themselves. | Stable Category references keep the household's history grouped and support later renaming, archiving, budgets and reporting. [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md) |
| Store starter definitions separately and copy them into new catalogs using a database trigger. | **Inferred:** Duplicate seeding in the Pilot Invitation flow and local demo bootstrap. | One initialization mechanism covers new Workspaces in both entry paths, atomically with insertion. The existing and new Workspace tests exercise those paths. [Migrations](../../../db/migrations/) |
| Count current record associations directly against Expense and Income records. | **Inferred:** Maintain a separate count that changes on every record mutation. | Counts reflect shared authoritative transactions, including legacy Voided Expenses, without a new synchronization responsibility. [Feature spec](../../../.scratch/custom-categories/spec.md) |
| Permit reads for all active Members while showing Settings to the Owner. | Restrict the full catalog to Owners. | Editors need future picker data and Viewers need historical Category presentation. Existing Workspace permission rules reserve settings management to the Owner. [Workspace and permissions spec](../../../.scratch/workspace-and-permissions/spec.md) |
| Adopt the production Category marks and Lovable page, tab and list patterns. | **Inferred:** Build a separate prototype Settings interface. | The approved Settings route is a placeholder. Existing shared surfaces and the design handoff supply the relevant layout, colors, typography and icon geometry. [Design handoff](../../design/DESIGN_HANDOFF.md) |

## 5. Tests and their limits

| Test or check | Rule it demonstrates |
| --- | --- |
| Workspace catalog request test | All three active roles can read 24 starter Categories. Counts cover current Expense and Income entries including legacy Voids, and a removed or signed-out member loses access. |
| Existing record migration test | Saved USD and LBP values, confirmed rates, Billing Months, identities, attribution, Category Corrections, legacy Uncategorized Income, Voids and exact totals remain equal before and after seeding. |
| Pilot Invitation test | Opening a Workspace and retrying acceptance yields one seeded catalog. Recording Expense and Income in it updates its counts, and another Workspace's catalog remains isolated. |
| Rollout regression test | A Workspace created between backfill and trigger installation receives the complete catalog after catch-up, with the same response on repeat initialization. |
| Local Chromium walkthrough | English LTR and Arabic RTL desktop and mobile, 320px width, both tabs, keyboard navigation, cross-language search, no-match state, retry, and Owner, Editor and Viewer navigation. Checked the 44px medium Category mark with a 20px icon and Inter counts. |

The red test for the catalog initially returned HTTP 404, followed by a passing request test. The rollout regression initially returned zero Categories, then 24 after the repair. Final verification passed all 73 automated tests, TypeScript and the production build. The local demo migrations were applied. Browser checks used existing demo records so the walkthrough required no new financial entries.

The Spec reviewer identified the migration rollout gap. The Standards reviewer identified count typography, medium icon geometry, error styling and action-transition deviations from the design handoff. Both independent re-reviews passed after `926f541`.

## 6. What this changes for later work

- Tickets 02 and 03 will connect the record forms, history filters and Category presentation to the Workspace catalog and add creation of custom Expense and Income Categories. The starter identifiers allow the existing static entry flows to continue while that integration progresses.
- Later rename, archive and delete operations can retain stable references and use the catalog's persisted metadata and archival state. Current association counts will be supplemented by the historical-reference eligibility checks in Ticket 07. [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md)
- Future budgets can refer to the same Workspace Category identities. [Roadmap](../../ROADMAP.md)

## 7. Risks, shortcuts and uncertainties

- The existing starter metadata is temporarily represented both in the migration's snapshot and the existing static entry and display definitions. **Inferred:** This is a deliberate intermediate state supporting the approved vertical slices. Subsequent integration tickets can consolidate the runtime presentation around the catalog.
- The browser checks ran against the local Worker with demo identities. The hosted release was outside this ticket's walkthrough.
