# Custom Categories Ticket 07 — Permanently delete unused Categories

## 1. What this ticket delivers

Owners can permanently delete unused Expense and Income Categories, including starter and archived Categories, from Settings after reviewing the Category and confirming. A Category remains protected while any current Transaction or retained Correction references its identity. The settings list explains when deletion is blocked, including when a Category has zero current records but still appears in Correction history. At least one active Category of each type must remain.

The implementation and independently reviewed diff are in `562d8b8` (from `091318f`). [Ticket 07](../../../.scratch/custom-categories/issues/07-permanently-delete-unused-categories.md) · [Feature spec](../../../.scratch/custom-categories/spec.md) · [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md)

## 2. Files changed

| Role | File | What changed |
| --- | --- | --- |
| Eligibility and deletion | `server/workspace-categories.ts` | Computes the deletion blocker from current associations, prior Category assignments in Corrections and the minimum active count. Uses the same rule in the catalog projection and atomic deletion statement. |
| Worker and API | `server/http.ts`, `src/api.ts` | Adds `DELETE /api/categories/:id` through the existing same-origin and authenticated request paths. |
| Catalog contract and localization | `shared/categories.ts`, `shared/request-errors.ts`, `src/copy.ts` | Exposes the localized deletion blocker and confirmation labels. |
| Category Settings | `src/CategoryCatalog.tsx` | Displays reasons beside the count, disables ineligible actions, and opens a confirmation identifying the Category. Reflows row actions at phone widths. |
| Shared confirmation | `src/DeleteRecordAction.tsx` | Reuses the existing confirmation dialog with an optional disabled state and accessible Category-specific trigger label. |
| Catalog refresh | `src/WorkspaceCategories.tsx` | Removes the deleted Category from the client catalog and refreshes authoritative data. |
| Historical filters | `src/useHistory.ts` | Clears a selected Category filter when a refreshed catalog shows its identity has been deleted. Retains the reserved Uncategorized Income classification. |
| Tests | `test/household-expenses.test.ts`, `test/expense-suggestions.test.ts` | Adds four integration scenarios for eligibility and races. Updates existing catalog response assertions and recognition fixtures for the new field. |

## 3. How the pieces connect

Imagine that an Editor records a 900,000 LBP Expense under Groceries at the saved rate of 90,000 LBP per USD. The Editor then corrects its Category to Health. Settings shows Groceries with zero current associated records, but its previous Category identity is still present in the Expense's retained Correction.

```text
Category Catalog read
  -> Count current Transactions for this Workspace and Category
  -> Check prior Category assignments in retained Corrections
  -> Check that another active Category of this type would remain
  -> Calculate deletionBlock for Settings
  -> Owner opens confirmation for an eligible Category
  -> DELETE /api/categories/:id
  -> D1 checks the same rule and active Owner Membership during deletion
  -> On success remove the Category and refresh the catalog
```

Groceries cannot be deleted while the corrected Expense and its history remain. Health still contributes the same 10.00 USD to financial totals. After the Expense and its Corrections are permanently deleted through the existing Expense operation, Groceries can be removed if the active count rule permits it. [Deletion operation](../../../server/workspace-categories.ts) · [Expense deletion](../../../server/household-expenses.ts) · [Income deletion](../../../server/workspace-income.ts)

## 4. Decisions made

| Choice | Alternative considered | Reason and evidence |
| --- | --- | --- |
| Compute deletion eligibility from current Workspace records during deletion. | Trust the count or an earlier eligibility response (inferred). | A new financial assignment or Correction could arrive between opening confirmation and confirming. The conditional DELETE statement evaluates the latest references atomically. [Ticket 07](../../../.scratch/custom-categories/issues/07-permanently-delete-unused-categories.md) |
| Check the previous Category identity in retained Correction JSON using the owning Transaction's Workspace. | Search notes or compare Category names (inferred). | ADR 0007 preserves stable identities. The owning Transaction scopes historical references to the correct Workspace even when starter IDs match between Workspaces. |
| Share the deletion blocker between catalog projection and deletion. | Implement separate display and mutation rules (inferred). | The displayed reason and the server's decision use the same eligibility conditions. |
| Reuse the shared deletion confirmation. | Implement another standalone dialog (inferred). | Expense and Income deletion already use the approved destructive action and confirmation pattern. |
| Clear unavailable selected historical filter IDs after catalog refresh. | Continue sending the deleted identity (inferred). | The server rejects nonexistent Category filters. The refreshed picker and selected filter remain consistent. Other search and filter values are retained. |

## 5. Tests and their limits

| Check | What it demonstrates |
| --- | --- |
| Expense references | Current and legacy Voided Expenses block deletion. A prior Category assignment in a retained Correction blocks deletion even with a zero association count. Once the related history is removed, eligible Categories can be deleted. |
| Custom Income references | Archived custom Income Categories remain protected by Corrections. Owner access and Workspace isolation apply even to shared starter IDs. Deleting the related Income removes its retained references. |
| Competing lifecycle requests | Concurrent archive and delete operations preserve at least one active Category of either type. Archived, unused Categories remain eligible even when there is just one active Category. |
| Competing financial writes | Delayed-batch tests let deletion arrive first and verify that new Expense assignments and changed Expense and Income Corrections reject the deleted ID without leaving dangling references. A concurrent Income create and delete permits only a valid serial outcome. |
| Browser walkthrough | Headless Edge exercised confirmation and cancellation for active starters and archived custom Income, current and historical blockers, last active protection, stale confirmation, refreshed filters, stale draft validation preserving amount, and recognition after deletion. The built client used local Worker requests and disposable in-memory D1. Screenshots at 1440 px and 360 px in English and Arabic were compared with the approved patterns. |

All 96 tests, TypeScript and the production build passed. The independent standards and spec reviews found no remaining material issues. Hosted deployment and real microphone recognition were outside these checks. The temporary browser harness and profile were removed. [Worker/D1 tests](../../../test/household-expenses.test.ts) · [Recognition tests](../../../test/expense-suggestions.test.ts)

## 6. What this changes for later work

- **Ticket 08.** Quick creation must use the refreshed active catalog and select the newly created Category's stable ID. Deleted identities are no longer valid in a draft.
- **Financial reporting and budgets.** Inferred from ADR 0007, future references to Category identities must be considered when extending the deletion eligibility rules.
- **Category settings.** Archive remains available for a Category with financial references, allowing the Owner to remove it from new assignments while preserving reviewability.

## 7. Risks, shortcuts and uncertainties

- The catalog provides one blocker at a time, prioritizing current records, then retained Corrections, then the minimum active count. If the first condition clears, a subsequent read can expose another blocker.
- Eligibility is calculated on reads and rechecked on the confirmed write. A stale catalog may temporarily show an eligible action, but the atomic statement rejects deletion if a reference or the minimum active requirement has changed.
- The implementation examines current application-generated Correction JSON through its parent Transaction. Future entities that refer to Categories will need an equivalent dependency check before allowing deletion.

## 8. Concepts to know before changing the code

| Concept | Where to look |
| --- | --- |
| Current association | An Expense or Income row in the corresponding Workspace references the Category ID. [Catalog projection](../../../server/workspace-categories.ts) |
| Historical reference | A retained Correction has its previous Category identity in `previous_values.category`. [Expense Correction schema](../../../db/migrations/0002-expense-corrections.sql) · [Income Correction schema](../../../db/migrations/0010-income-corrections.sql) |
| Atomic mutation | The DELETE predicate includes active Owner access, Workspace, identity, references and active count. Existing assignment guards enforce availability during financial writes. [Category server](../../../server/workspace-categories.ts) |
| Optimistic refresh | The provider removes the successful deletion locally and then reads the catalog again to update counts and eligibility. [Provider](../../../src/WorkspaceCategories.tsx) |

## 9. Quiz

1. Why can a Category showing zero records still have a disabled Delete action?
2. What happens if a valid new Transaction references a Category immediately before the Owner confirms its deletion?
3. Why can an unused archived Category be deleted with only one active Category remaining?

### Answers

1. A previous assignment can still appear in retained Correction history. Its stable identity must remain resolvable.
2. The conditional DELETE sees the current reference and rejects the request. The catalog refreshes to show the blocker.
3. Removing an archived Category does not change the active count, so the one remaining active Category still satisfies the invariant.
