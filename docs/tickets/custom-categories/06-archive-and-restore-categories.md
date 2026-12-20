# Custom Categories Ticket 06 — Archive and restore Categories

## 1. What this ticket delivers

Owners can move a starter or custom Expense or Income Category into the Archived section in Settings. The archived Category retains its stable identity, names, mark and association count. Owners can restore it to make it available again. Search covers both lists.

Every Workspace must retain at least one active Category of each type. Archived Categories remain readable and filterable wherever they have historical financial references. An Owner or Editor correcting an existing Transaction can retain its archived assignment or choose an active Category.

The implementation is in `4bfa2cf`, with the standards review refinement in `b40fb30`. The reviewed diff runs from `95606f3` to `b40fb30`. [Ticket 06](../../../.scratch/custom-categories/issues/06-archive-and-restore-categories.md) · [Feature spec](../../../.scratch/custom-categories/spec.md) · [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md)

## 2. Files changed

| Role | File | What changed |
| --- | --- | --- |
| Lifecycle operation | `server/workspace-categories.ts` | Adds the atomic archive and restore operation, with an active Owner check, Workspace scope and minimum active count. Provides a shared Correction assignment predicate. |
| Request boundary | `server/http.ts`, `src/api.ts` | Adds `PATCH /api/categories/:id/archive` with an explicit archived boolean. |
| Transaction writes | `server/household-expenses.ts`, `server/workspace-income.ts` | Permits retaining the reviewed assignment, and checks changed assignments against active Categories within atomic Correction writes. Existing new record guards remain active. |
| Catalog rules | `shared/categories.ts` | Shares assignable Category selection logic between forms and the picker, accepting an optional retained identity. |
| Settings | `src/CategoryCatalog.tsx` | Adds separate searchable Active and Archived sections and archive/restore row actions. Refreshes on success and handles failed requests. |
| Entry forms | `src/ExpenseForm.tsx`, `src/IncomeForm.tsx`, `src/components/CategoryPicker.tsx` | Retain the original archived choice in a Correction and identify it as archived. Refresh choices after rejected assignments while preserving the draft. |
| Localization | `src/copy.ts`, `shared/request-errors.ts` | Adds the actions, section names, empty state and localized minimum active count and availability messages. |
| Tests | `test/household-expenses.test.ts` | Adds Worker/D1 coverage for lifecycle operations, historical references, recognition, authorization, competing archive requests and delayed financial writes. Shares the delayed-batch fixture with the existing Membership race test. |

## 3. How the pieces connect

Suppose a Workspace records a 900,000 LBP grocery Expense at a confirmed rate of 90,000 LBP per USD. The Owner archives Groceries.

```text
Settings -> Archive category
  -> PATCH /api/categories/groceries/archive { archived: true }
  -> Worker checks active Owner Membership and Workspace
  -> D1 updates the Category if another active Expense Category exists
  -> Saved Category still has ID groceries, now archived
  -> Category Catalog refreshes
  -> New entry choices and recognition exclude Groceries
  -> Existing records and reports continue resolving groceries
```

The previous Expense still contributes 10.00 USD to the selected month's spending breakdown. Its Category remains available in the historical filters. If an Editor corrects the Note, the atomic Correction checks whether the submitted Category matches the reviewed Expense row or is currently active. Keeping Groceries is valid. Moving away from Groceries requires an active choice, and a later Correction that changes the Category back requires restoration first. [Lifecycle and assignment rules](../../../server/workspace-categories.ts) · [Expense Correction](../../../server/household-expenses.ts) · [Income Correction](../../../server/workspace-income.ts)

## 4. Decisions made

| Choice | Alternative considered | Reason and evidence |
| --- | --- | --- |
| Archive a Category by storing its archived status on the existing identity. | Remove it from the catalog and reconstruct historical labels (inferred). | ADR 0007 preserves identities and presentation for historical references, and restoration makes the same ID available again. |
| Express minimum active count in the archive SQL statement. | Count active Categories in a separate request before updating (inferred). | Two competing archive requests must leave one active Category. Checking for another active row during the update enforces the invariant atomically. |
| Share the retained-or-active Correction predicate. | Duplicate the rule in each transaction module. | Review identified the repeated retention condition. Both sources now use the same predicate while keeping revision and role checks in their existing write paths. |
| Reuse the form's picker and add an optional retained identity. | Include all archived Categories in transaction entry. | An archived Category is only eligible for the existing assignment. The same selector supplies valid choices and client validation. |
| Use separate Active and Archived sections with a shared search field. | A single mixed-status list (inferred). | The approved feature spec calls for a distinct Archived section. The established list, mark, search, action and responsive shell patterns come from the Lovable design handoff. |

## 5. Tests and their limits

| Check | Rule it demonstrates |
| --- | --- |
| Expense archive and restore | Current and legacy Voided records, count, exact saved-rate monthly totals and filtered results remain readable. Recognition and new assignments exclude the archived Category, then restore eligibility. |
| Archived Income Correction | The existing Category can be retained while another field changes. An unrelated archived Category is rejected, and changing to an active Category retains the previous ID in Correction history. |
| Lifecycle concurrency | Two archive requests targeting the remaining active Categories of either type produce one success and one rejection. Repeated archive/restore requests are safe, and foreign Workspace and non-Owner writes are refused. |
| Archive before an assignment write | A controlled delayed D1 batch lets the archive arrive first. New Expense and changed Expense/Income assignments fail without appending Corrections. Retaining the current archived Category succeeds. |
| Browser walkthrough | Headless Edge with actual local Worker requests and disposable in-memory D1 exercised archive, restore, search, Home and ledger views, retained Expense and Income Corrections, stale draft validation with amount retained, typed and simulated speech recognition, and the last-active error. Settings was compared with the approved design at 1440 px and 360 px in both languages. |

The full suite passed 92 tests. After the review refinement, five focused lifecycle and Membership write tests, TypeScript, the production build and the browser walkthrough passed. Browser dictation used simulated speech events. Real microphone recognition and hosted D1 were outside these local checks. The temporary test harness and its known preview profiles were removed. [Integration tests](../../../test/household-expenses.test.ts) · [Recognition tests](../../../test/expense-suggestions.test.ts)

## 6. What this changes for later work

- **Ticket 07.** Permanent Category deletion can build on the lifecycle operation's Workspace scope and minimum active count rule. It must also consider every current and retained historical reference.
- **Ticket 08.** The picker continues to expose active Categories during record creation, including newly created Categories. A Correction can also retain its original archived assignment.
- **Budgets and reports.** Inferred from ADR 0007, archived Categories can still identify historical spending groups while future assignment choices use the active catalog.

## 7. Risks, shortcuts and uncertainties

- A change reaching D1 first determines whether a new assignment is valid at that point. If a financial write completes before archival, the resulting Transaction legitimately retains the now-archived assignment.
- The catalog's current association count includes current financial records, including legacy Voided Expenses. It does not count historical references in Correction records. Ticket 07 must evaluate both kinds of reference for deletion.
- The browser refreshes the catalog on focus, financial reads and picker interaction. The server validates assignment eligibility again when saving, including an open form whose choices have become stale.

## 8. Concepts to know before changing the code

| Concept | Where to look |
| --- | --- |
| Archived Category | The `archived` status on a stable Workspace Category controls future assignments. [Shared type](../../../shared/categories.ts) |
| Minimum active count | The archive SQL checks for another active Category of the same type and Workspace. [Lifecycle operation](../../../server/workspace-categories.ts) |
| Retained or active | A Correction's submitted ID can match the reviewed row's existing ID, or identify an active Category of the correct type in the same Workspace. [Shared predicate](../../../server/workspace-categories.ts) |
| Revision guard | Only the batch that inserts the Correction for the reviewed revision can change its financial record. [Expense](../../../server/household-expenses.ts) · [Income](../../../server/workspace-income.ts) |

## 9. Quiz

1. Does archiving Groceries remove the 10.00 USD converted spending from the earlier month?
2. Can an Editor retain Groceries when correcting a Note on an existing Expense after the Owner archives it?
3. What happens when the Owner attempts to archive the last two active Expense Categories concurrently?

### Answers

1. The spending remains in that month's group because the Expense keeps its stable Category identity and saved rate.
2. Yes. The Correction can retain the assignment already on the reviewed Expense row.
3. One archive succeeds and the other returns a minimum active count error, leaving one active Expense Category.
