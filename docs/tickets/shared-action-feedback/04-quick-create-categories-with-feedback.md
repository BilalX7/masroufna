# Ticket 04 — Quick-create Categories with feedback inside Transaction forms

## 1. What this ticket delivers

An Owner can create a Category from any of the four Expense and Income recording and Correction forms. Successful creation automatically selects the new Category and presents a dismissible success message above the originating form. Failed creation keeps the authorized draft available, and the Owner can review an uncertain result before retrying.

The implementation is in `608062a`, with review fixes in `e97802c` and `d453b68`. [Ticket 04](../../../.scratch/shared-action-feedback/issues/04-quick-create-categories-with-feedback.md) · [Feature spec](../../../.scratch/shared-action-feedback/spec.md) · [Ticket 03](03-manage-category-catalog-with-feedback.md)

## 2. Files changed

| Area | Files | What changed |
| --- | --- | --- |
| Category creation | `src/CategoryForm.tsx`, `src/CategoryActionFeedback.tsx` | Uses one save and error experience for Settings and nested quick creation. Verifies the returned Category, preserves draft inputs and supports explicit recovery. |
| Catalog | `src/WorkspaceCategories.tsx` | Keeps pending uncertainty tied to the Workspace session so closing and reopening a form still requires review before another save. |
| Shared feedback | `src/components/ActionFeedback.tsx`, `src/components/action-feedback.css`, `src/copy.ts` | Places the success notice in the active native modal using a manual popover and returns it to the page when the modal closes. Errors and warnings take priority. |

## 3. How the pieces connect

1. The existing `useQuickCategoryCreation` hook renders the same Category form used in Settings. Its save callback updates the shared catalog, selects the new stable identity and closes only the Category form. The hook restores focus to the originating Category picker. [Custom Categories Ticket 08](../custom-categories/08-quick-create-categories-from-transaction-forms.md)
2. Native modal dialogs occupy the browser's top layer. The shared feedback provider places the success notice within the active modal and opens a manual popover there. This keeps its close control reachable while the Transaction form remains interactive. The same 2.2-second success lifecycle applies.
3. A rejected save retains Category fields. An uncertain write opens an authoritative review and offers explicit selection when the reviewed Category matches the requested presentation. Pressing Escape closes the active error or creation dialog, leaving the underlying Transaction open. If the Owner becomes an Editor, Category changes are denied and focus returns to an enabled Cancel control.

## 4. Review

The standards and spec reviews identified message placement after modal closure, field validation, accurate recovery wording, cancellation and reopening of uncertain saves, and focus after role changes. The fixes are documented in [Ticket 03](03-manage-category-catalog-with-feedback.md). Both reviews were repeated, and the remaining feedback-priority edge was corrected.

## 5. Verification

The disposable D1 browser walkthrough covered all four originating form paths with USD and LBP and confirmed subsequent saved Transactions through catalog association counts. It also covered duplicate names, committed creation with a lost response, reopening after cancellation, manual and timed message dismissal, and single-Escape behavior in nested dialogs. In an Owner-to-Editor access-change check the Category write was rejected, the Cancel control regained focus, and the existing Expense draft remained editable. English LTR and Arabic RTL feedback was checked at desktop and narrow phone widths, including the active Expense form against the reference screenshot. All 99 application tests, TypeScript and the production build passed.
