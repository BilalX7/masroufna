# Custom Categories Ticket 03 — Create and use custom Income Categories

## 1. What this ticket delivers

The Owner can open Settings → Categories → Income and create a Category with English or Arabic names, an icon and a color. Owners and Editors can search the current Income catalog when recording or correcting Income in USD or LBP. All members can review the current Category appearance and label in Income and All Transactions history, details and Correction history. The Settings catalog reflects current associations, and older Uncategorized Income remains readable until a member assigns it an active Income Category.

The reviewed diff runs from `aa36868` to `7b9e4a0`. It contains the implementation in `bc25ca3` and the review fixes in `7b9e4a0`. [Ticket 03](../../../.scratch/custom-categories/issues/03-create-and-use-custom-income-categories.md) · [Feature spec](../../../.scratch/custom-categories/spec.md) · [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md)

## 2. Files changed

| Role | File | What changed |
| --- | --- | --- |
| Database | `db/migrations/0016-custom-income-categories.sql` | Rebuilds the Income and Income Correction tables to remove the fixed list of Category identifiers while preserving the existing constraints, identities and historical data. |
| Shared model | `shared/income.ts`, `shared/transactions.ts` | Income Category IDs can be custom strings. The reserved Uncategorized Income identifier and known fallback labels remain available to historical readers. |
| Catalog rules | `server/workspace-categories.ts` | Accepts both permanent Category types, shares active-category validation, and resolves a Category's type in the authenticated Workspace. The uniqueness and association-count logic from ticket 02 already supports both types. |
| Income operations | `server/workspace-income.ts` | Checks Category eligibility before recording or correcting Income and again in the atomic write. The original Recorder, previous values, revision and exact amount/rate rules remain intact. |
| Expense and access rules | `server/household-expenses.ts`, `server/workspace-memberships.ts` | Reuses typed Category eligibility and a shared guard to confirm the same Membership after a rejected write. |
| Shared history | `server/workspace-transactions.ts` | Resolves Category type from the catalog, retaining the reserved historical Income classification and source-specific filters. |
| Settings | `src/CategoryCatalog.tsx`, `src/CategoryCreateForm.tsx` | Opens the shared create dialog from either tab with the Category type established. Color swatches now occupy their intended width. |
| Entry and search | `src/IncomeForm.tsx`, `src/ExpenseForm.tsx`, `src/components/CategoryPicker.tsx`, `src/HistoryFilters.tsx` | Shares a searchable picker, loads active Categories for entry, includes historical Categories in Income/All filters and groups All choices by type. Preserves the draft on a Category validation error. |
| Financial presentation | `src/components/CategoryMark.tsx`, `src/HistoryLedger.tsx`, `src/IncomeScreen.tsx`, `src/CorrectionHistory.tsx`, `src/DeleteIncomeAction.tsx` | Resolves current catalog labels and appearance, including Income glyphs in desktop row chips, details, previous Category values and the delete confirmation. |
| Tests | `test/household-expenses.test.ts` | Extends the local Worker and migrated D1 coverage with custom Income creation, migration, assignment, permission, historical reference, pagination and total checks. |

## 3. How the pieces connect

Suppose the Owner creates **Consulting** with only an English name and chooses a laptop icon and violet color. The Arabic display also reads Consulting because the English name is the supplied fallback.

```text
Owner saves an Income Category in Settings
  -> POST /api/categories with type = income and the name and appearance
  -> Workspace Category Catalog checks Owner Membership
  -> D1 inserts a stable Category ID with type-scoped unique names
  -> Shared catalog refresh exposes the new active choice

Editor selects Consulting while recording 900,000 LBP Income
  -> POST /api/income sends Category ID, amount, currency, date and rate
  -> Worker validates the active Membership and the Workspace's Income Category
  -> D1 checks both again in the INSERT
  -> Income stores the original 900,000 LBP and confirmed 90,000 rate
  -> Income and All Transactions show 10.00 USD with the current Category mark
```

If an Owner subsequently corrects the record to another active Category, `workspaceIncome.correct` appends a Correction with the Consulting ID in `previousValues.category` and updates the original Income in one D1 batch. The earlier assignment remains visible in the Correction history. The association count follows the current assignment and the total continues to use the saved rate. [Income operations](../../../server/workspace-income.ts) · [ADR 0004](../../adr/0004-preserve-values-on-correction.md)

The All Transactions ledger looks up a selected Category's type in the Workspace catalog. Selecting the Income Category Consulting matches Income, even when an Expense Category has exactly the same label. The read model calculates the summary from the complete matching set before taking a 25-row page. [Transaction read model](../../../server/workspace-transactions.ts) · [ADR 0006](../../adr/0006-share-transaction-read-model.md)

## 4. Decisions made

| Choice | Alternative considered | Reason and evidence |
| --- | --- | --- |
| Reuse the creation operation for Income and Expense Categories. | Separate endpoints and forms for each type. **Inferred.** | Both catalogs have the same naming, icon, color, uniqueness and Owner authorization rules. The Category type stays permanent. [Feature spec](../../../.scratch/custom-categories/spec.md) |
| Rebuild the Income and Correction tables together. | Change the existing fixed Category CHECK constraint in place. **Inferred.** | The existing fixed identifier constraint prevents custom assignments. Copying the child history first preserves its foreign key relationship and cascade during replacement. [Migration 0016](../../../db/migrations/0016-custom-income-categories.sql) |
| Store the stable Category ID in Income and previous Correction values. | Store a Category label with every entry. **Inferred.** | A later change to appearance or names must preserve Category grouping and make the current metadata visible on historical records. [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md) |
| Keep Uncategorized Income as a reserved historical identifier. | Treat it as an assignable catalog Category. | Older entries keep their existing classification and previous values. A Correction requires a valid active Income Category. [Feature spec](../../../.scratch/custom-categories/spec.md) |
| Reuse the searchable picker for Income and All Transactions filters, with groups in All and separate active-only choices in entry forms. | Continue using a native static Income select. **Inferred.** | The personalized catalog can grow, labels can coincide across types, and archived or legacy classifications must remain discoverable in historical filters. [Ticket 03](../../../.scratch/custom-categories/issues/03-create-and-use-custom-income-categories.md) |
| Use the same tinted chip treatment with the selected Income glyph in desktop ledger and detail views. | Use the existing colored dot in all desktop chips. **Inferred.** | The ticket explicitly requests the current icon and color on Income rows and details. The existing reference chip shape, palette, fonts and spacing provided the visual pattern. [Design handoff](../../design/DESIGN_HANDOFF.md) |

## 5. Tests and their limits

| Test or check | Rule it demonstrates |
| --- | --- |
| Income Category creation | Equal effective labels work across types. Concurrent creation of duplicate names within the Income catalog yields one success and one conflict. Editors and Viewers cannot create Categories. |
| Custom Income migration | Preserves the LBP entry, confirmed rate, original Recorder, revision and earlier Category assignment, including legacy Uncategorized Income. Financial reads and catalog counts match before and after migration. |
| Custom Income lifecycle | Owners and Editors record both currencies, correct to different Categories with previous assignments recorded, and delete an entry with counts updated. Foreign, inactive, wrong-type and unknown IDs are rejected. |
| Combined filters and pagination | A matching set of 27 Income entries totals 16.50 USD across both currencies, with the same summary on both pages. Equal Expense and Income labels remain distinguishable and net cash flow uses the recorded conversions. |
| Legacy categorization | Uncategorized Income remains in historical results and previous values. Recording or saving a Correction using its reserved classification is rejected. |
| Browser walkthrough | Chromium with an isolated migrated D1 database, 1440px desktop and 390px phone viewports in English and Arabic, Owner creation, recording, Correction, Settings counts, Income and All filtering, Editor and Viewer permissions, and a 320px Arabic legacy Correction. The screenshots were compared with the Lovable Expense popup and ledger reference. |

All 78 tests, TypeScript and the production build passed. Both independent reviews passed after three fixes. Standards review prompted the shared Membership assertion and clearer fallback-label naming. Spec review prompted the picker accessible name, which now communicates the selected localized Category and its type in All. Migration 0016 was also applied successfully to the local demo database. The disposable browser test database and runner were removed after verification.

## 6. What this changes for later work

- Ticket 04 extends Expense recognition to personalized Category names. The Expense form continues to use the active catalog and the shared picker.
- Tickets 05 and 06 can resolve renamed or archived metadata through the same catalog. The future archive flow will also implement retaining an existing archived assignment during Correction, as the feature spec describes.
- Ticket 07 can use Income and Income Correction references to determine Category deletion eligibility. The migrated schema retains the existing cascade from Income to its Correction history.
- Ticket 08 can reuse the Category creation dialog with the Income or Expense type established by the enclosing Transaction form.

## 7. Risks, shortcuts and uncertainties

- The migration rebuilds tables, so applying it to a hosted database requires the project's normal release workflow. The local D1 migration and legacy-record preservation test passed.
- Known starter and legacy metadata remain as display fallbacks while catalog data loads. Why each individual starter icon and color was chosen is `reason not recorded`.
- Browser verification used synthetic local records and the actual application request paths. The hosted release and real devices were outside the local walkthrough.

## 8. Concepts to know before changing the code

| Concept | What to look for |
| --- | --- |
| Category identity | The stable ID in `income.category` identifies a Category within its Workspace. [Catalog schema](../../../db/migrations/0012-category-catalog.sql) |
| Effective name | A supplied name is trimmed and falls back to the other language when necessary. Unique indexes compare effective names by Workspace and type. [Name uniqueness migration](../../../db/migrations/0015-category-name-uniqueness.sql) |
| Assignment eligibility | The server verifies the assigned ID with the Workspace, Income type and active status. The write repeats the check so a concurrently unavailable Category cannot be newly assigned. [Income operations](../../../server/workspace-income.ts) |
| Correction revision | A new Correction and updated Income belong to one batch, guarded by the reviewed revision and writer access. [ADR 0004](../../adr/0004-preserve-values-on-correction.md) |
| Historical filter | A Category has a stable identity and source type. Historical reads include the reserved Uncategorized Income classification and calculate summaries across the full set. [Transaction read model](../../../server/workspace-transactions.ts) |

## 9. Quiz

1. The Workspace already has an Expense Category called Consulting. Can the Owner create an Income Category with the same name?
2. An Editor corrects the Category of a 900,000 LBP Income entry from Consulting to Salary. What remains in Correction history and what happens to the USD equivalent at the saved rate of 90,000?
3. An older Income entry is Uncategorized. Can a Viewer read it, and can an Editor save a Correction without selecting an active Income Category?

### Answers

1. Yes. Name uniqueness is scoped to a Workspace and Category type. The two IDs and financial groups are distinct.
2. The previous Consulting ID, correcting member and timestamp remain in history. At the saved rate, the USD equivalent remains 10.00 USD.
3. A Viewer can read the entry and its historical classification. An Editor must choose an active Income Category before saving the Correction.
