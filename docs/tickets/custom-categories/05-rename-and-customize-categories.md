# Custom Categories Ticket 05 — Rename and customize Categories

## 1. What this ticket delivers

Owners can open an existing Expense or Income Category from Settings, change its English and Arabic names, icon and color, and save. This applies to starter and custom Categories. Every member sees the updated appearance on the existing financial records and their Correction history. The Category's stable ID continues to identify the same grouping of Transactions.

The implementation is in `4a2bbfb`. The review refinements are in `d1e8df2` and `1496866`, covering catalog refresh on financial reads and Expense detail retry. The reviewed diff runs from `3fa9875` to `1496866`. [Ticket 05](../../../.scratch/custom-categories/issues/05-rename-and-customize-categories.md) · [Feature spec](../../../.scratch/custom-categories/spec.md) · [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md)

## 2. Files changed

| Role | File | What changed |
| --- | --- | --- |
| Management UI | `src/CategoryCatalog.tsx` | Adds a pencil action to each Category row and opens the shared form with the selected Category. |
| Shared form | `src/CategoryForm.tsx` | Renamed the creation form and added editing with the saved names, icon and color prefilled. Uses the same validation, preview and responsive dialog for both operations. |
| Shared catalog | `src/WorkspaceCategories.tsx` | Applies saved Category metadata immediately and refreshes the catalog. Review made the refresh callback stable so read effects can depend on it. |
| Read screens | `src/MonthlyDashboard.tsx`, `src/useHistory.ts`, `src/App.tsx` | Refresh the catalog with financial reads, including another member's month change, ledger filters, pagination and Expense detail refresh after a stale Delete conflict. |
| API and Worker routes | `src/api.ts`, `server/http.ts`, `server/index.ts`, `server/local.ts`, `shared/categories.ts` | Adds the shared presentation input and `PATCH /api/categories/:id` through both local and hosted entry points. The shared path predicate keeps Category requests within the existing access-refresh behavior. |
| Domain operation | `server/workspace-categories.ts` | Reuses presentation validation and normalized name keys across create and update. Updates the metadata atomically within the authenticated Workspace and returns the current association count. |
| Localization | `shared/request-errors.ts`, `src/copy.ts` | Adds the localized Edit category action and an unavailable-Category error. |
| Integration tests | `test/household-expenses.test.ts` | Covers changes to starter and custom Categories, financial references, recognition, permissions, invalid fields and concurrent duplicate names through the Worker and D1. |

## 3. How the pieces connect

Suppose Mom renames Groceries to **Pets**, adds the Arabic name **الحيوانات الأليفة**, chooses a paw-print icon and selects Coral. An existing 900,000 LBP Expense with a saved rate of 90,000 LBP per USD was classified as Groceries. Its Category ID is still `groceries`, and its converted total is still 10.00 USD. It now appears under Pets.

```text
Settings Category row -> Edit category
  -> CategoryForm preloads current metadata
  -> PATCH /api/categories/groceries with names, icon and color
  -> Worker checks origin, active Owner Membership and presentation values
  -> D1 updates the Workspace's existing Category row
  -> Unique indexes enforce both effective names
  -> Saved Category (same ID, updated metadata and count)
  -> WorkspaceCategories updates and refreshes the catalog
  -> CategoryMark, picker, ledger and Home resolve the current metadata
```

The Expense and Payment keep their IDs, original amount, confirmed rate, date and attribution. A Correction that previously changed the Category away from Groceries still holds that previous ID, which now resolves to Pets. Typed or speech-derived suggestions consume the refreshed catalog. The words `supermarket` and `groceries` cease to match the renamed starter, while `pets` matches its existing ID. [Server operation](../../../server/workspace-categories.ts) · [Category presentation](../../../src/components/CategoryMark.tsx) · [Recognition](../../../src/expense-suggestions.ts)

## 4. Decisions made

| Choice | Alternative considered | Reason and evidence |
| --- | --- | --- |
| Update a Category's name and appearance in place, without changing its type or ID. | Create a replacement Category and rewrite references. | Stable identities preserve grouping, Correction history and original financial data. [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md) |
| Use separate create and update request shapes, sharing presentation validation. | Accept Category type and Workspace identity as editable fields. | Category type is permanent and Workspace identity comes from the authenticated Membership. [Feature spec](../../../.scratch/custom-categories/spec.md) |
| Use a scoped D1 update and existing unique indexes. | Check duplicate names in application code before writing (inferred). | The statement enforces the active Owner guard and uniqueness during the write, including against concurrent creation or editing. [Server operation](../../../server/workspace-categories.ts) · [Uniqueness migration](../../../db/migrations/0015-category-name-uniqueness.sql) |
| Extend the shared Category form. | Build a separate edit form (inferred). | Both actions need the same bilingual fields, preview and approved palette. The form uses the existing Lovable-style dialog with the edit fields prefilled. [Form](../../../src/CategoryForm.tsx) · [Design handoff](../../design/DESIGN_HANDOFF.md) |
| Refresh catalog metadata on financial reads. | Rely only on navigation and browser focus. | Spec review found that a member staying on Home or a ledger could otherwise load new financial results with old names. The same issue applied to reloading Expense details after a stale Delete conflict. [Review commits](../../../.scratch/custom-categories/issues/05-rename-and-customize-categories.md) |

## 5. Tests and their limits

| Check | What it demonstrates |
| --- | --- |
| Starter Expense Category rename | Current and previous Category references, saved Expense data and monthly and ledger results survive the edit. The record count stays tied to the same identity. |
| Custom Income Category update | Current and previous assignments remain readable with the same IDs. An identical Expense Category name is allowed, locale fallback works, and financial results are preserved. |
| Permissions and validation | Signed-out users, Editors, Viewers and foreign-Workspace IDs fail as specified. Invalid fields, duplicate names and changes to immutable fields fail. A no-op save succeeds. |
| Competing writes | Two renames, and a concurrent create and rename, cannot take the same effective name. An archived Category still reserves its name. |
| Recognition | Visual customization keeps unchanged starter keywords active. Rename removes obsolete keywords and recognizes the new English and Arabic names from the actual saved catalog. |
| Browser | The dialog works in English LTR and Arabic RTL at 1440 px and 360 px. Checks covered prefilled values, icon and color, duplicate validation, cancellation, request failure and retry, Home, history, Correction history, type-qualified filters, pickers, typed and simulated speech entry, Editor and Viewer access, and a second member's catalog refresh after another Owner operation. |

The final suite passed 88 tests, TypeScript and the production build. Browser checks used the built client, actual local Worker requests and disposable in-memory D1 sample records. Speech used simulated browser recognition events. No hosted rollout or real microphone transcription was exercised. The responsive layout, dialog, icons and palette were compared with the supplied Lovable screenshots and handoff. [Integration tests](../../../test/household-expenses.test.ts) · [Recognition tests](../../../test/expense-suggestions.test.ts)

## 6. What this changes for later work

- **Ticket 06.** Archive and restore can use the same catalog read and refresh path. The stable ID remains the basis for retaining an archived assignment in a Correction.
- **Ticket 07.** Deletion eligibility will build on the distinction between current association counts and previous assignments in Correction records. The association count alone cannot determine whether deletion is allowed.
- **Ticket 08.** The existing shared Category form and saved-Category callback provide the creation experience from Transaction forms. The originating draft must remain intact during that future interaction.
- **Budgets and reports.** Inferred from ADR 0007, references to stable, Workspace-scoped Category identities can remain meaningful after names and appearances change.

## 7. Risks, shortcuts and uncertainties

- A rename is a catalog change and does not create an individual Transaction Correction. The current appearance is shown even when reviewing a previous assignment. This is the approved historical presentation rule.
- Concurrent changes to different Categories with the same name are guarded by the unique indexes. Inferred from the request contract, two allowed edits to the same Category apply in write order, with the later successful edit setting its presentation. The spec does not define a Category revision or edit history.
- Financial views refresh on their next read or focus. There is no live broadcast of Category mutations to a member who remains idle. This follows the approved next-read requirement.

## 8. Concepts to know before changing the code

| Concept | Where to look |
| --- | --- |
| Stable Category identity | `CatalogCategory.id` and the Workspace-scoped catalog table distinguish identity from presentation. [Types](../../../shared/categories.ts) |
| Effective name | The localized label falls back to the other supplied language. Normalized name keys enforce uniqueness even when a language is missing. [Server validation](../../../server/workspace-categories.ts) |
| Atomic update | The active Owner guard, Workspace and identity predicate, and unique indexes apply to one SQL statement. [Update operation](../../../server/workspace-categories.ts) |
| Category resolution | Catalog data supplies the label and mark for saved IDs across financial screens. [CategoryMark](../../../src/components/CategoryMark.tsx) |
| Refresh | A stable callback reloads catalog metadata and the effect aborts superseded requests. [Provider](../../../src/WorkspaceCategories.tsx) |

## 9. Quiz

1. If Groceries becomes Pets, what ID does an already-recorded Expense keep?
2. Why should a catalog rename preserve a Transaction's revision and Correction history?
3. What prevents a simultaneous create and rename from assigning the same effective name to two Categories?

### Answers

1. The Expense retains `groceries`. Its displayed metadata is resolved from the current Workspace catalog.
2. The operation changes the Category's presentation. Its associated financial facts and assignments remain the same as before the rename.
3. D1 enforces the per-Workspace, per-type unique indexes during each mutation. Only one competing operation succeeds.
