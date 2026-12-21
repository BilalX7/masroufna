# Ticket 02 — Correct, record and delete Transactions with shared feedback

## 1. What this ticket delivers

Owners and Editors receive the same top-center animated confirmation when recording Income, correcting either Transaction type, and permanently deleting Expenses or Income. Permanent deletion opens the selected prototype C warning, showing the reviewed record and deletion effects. If a save or deletion fails, the user can review the current record and recover through the shared feedback experience. [Ticket 02](../../../.scratch/shared-action-feedback/issues/02-correct-record-and-delete-transactions.md) · [Feature spec](../../../.scratch/shared-action-feedback/spec.md)

The implementation commit is `63dd0dc`, based on `bb6b4c0`. Review fixes are in `b83a69c`, followed by contextual Income access copy in `1adb64e`. The selected prototype is C on `prototype/shared-action-feedback` at `e64e277`. [Design handoff](../../design/DESIGN_HANDOFF.md#production-design-requirements) · [Ticket 01](01-record-expense-with-shared-feedback.md)

## 2. Files changed

| Area | Files | What changed |
| --- | --- | --- |
| Forms and recovery | `src/ExpenseForm.tsx`, `src/IncomeForm.tsx`, `src/CorrectionSaveFeedback.tsx`, `src/TransactionSaveFeedback.tsx`, `src/components/TransactionReview.tsx`, `src/App.tsx` | Adds action-specific confirmations, local field validation, shared recording recovery for both types, and review of updated Correction revisions while retaining drafts. `TransactionSaveFeedback` generalizes the former Expense-only component. |
| Deletion | `src/DeleteRecordAction.tsx`, `src/DeleteExpenseAction.tsx`, `src/DeleteIncomeAction.tsx`, `src/components/action-feedback.css` | Uses the shared warning and error surfaces for Transactions. Preserves reviewed summaries, explicit confirmation, cancellation and revision checks. An uncertain delete requires current-record review. |
| Request contract | `src/api.ts`, `server/http.ts`, `shared/request-errors.ts`, `src/copy.ts` | Adds scoped Income submission lookup, stable submission keys, bilingual recovery text, and validates the explicit deletion result before displaying success. |
| Domain/storage | `server/transaction-submissions.ts`, `server/household-expenses.ts`, `server/workspace-income.ts`, `db/migrations/0018-income-submission-keys.sql` | Reuses the submission identity derivation for Income in its own namespace, preserving existing Expense identity encoding. Retains Income submission keys atomically to prevent repeated delivery and replay after Delete. |
| Tests | `test/household-expenses.test.ts` | Adds red-to-green verification of Income repeated delivery, scoped recovery, and replay after deletion through the normal local Worker boundary. |

## 3. How the pieces connect

1. An Income record request carries a stable submission key. The Worker derives an Income identity scoped to the Workspace and Recorder and stores the opaque key atomically with the record. Repeated delivery returns a distinct response. If a successful response is lost, the shared Transaction save dialog can locate the corresponding Income or Expense. [Ticket 01 learning note](01-record-expense-with-shared-feedback.md)
2. A Correction uses the revision belonging to the reviewed Expense or Income. When a conflict or uncertain response occurs, the error dialog reads the authoritative current record. If its revision changed, the member can inspect its current values, explicitly retain the draft with that reviewed revision, or discard the draft and open the current record. A new save still performs the usual atomic revision check. [Correction history ADR](../../adr/0004-preserve-values-on-correction.md)
3. The normal detail and ledger deletion actions share `DeleteRecordAction`. A warning identifies the reviewed amount, Category, date and Note, and explains the permanent effect. The server continues to remove the associated records and Correction history according to the existing rules. A returned `deleted: true` is required before the success message appears. When the response is lost or malformed, the member reviews the current record and confirms again only if the reviewed revision remains current. [Permanent deletion ADR](../../adr/0005-permanently-delete-expenses.md)
4. The page-specific callbacks retain navigation and ledger refresh after successful operations. The shared provider replaces earlier success messages, while the centered warning and error dialogs take priority. Keyboard focus is contained by the native dialog and the active form stays available when its member retains access.

## 4. Review

### Standards

The first review identified centered dialogs for field-level validation and an unverified successful deletion response. It also noted repeated form logic and possible draft loss on stale Correction. The follow-up kept individual field validation adjacent to the inputs, added local Payment Date validation, checked `deleted: true`, and introduced explicit retention of the draft across a reviewed revision. The re-review found no blocking standards findings. [Production design requirements](../../design/DESIGN_HANDOFF.md#production-design-requirements)

### Spec

The review identified draft loss after stale Correction, malformed successful HTTP deletion responses, missing local Payment Date validation and gaps in browser verification. The fixes and expanded walkthrough covered those concerns. A minor contextual Income access copy refinement was committed following the re-review, which found no blocking specification defects.

## 5. Verification

All 99 application tests, TypeScript and the production build passed. Headless Edge used the existing local form, detail and ledger entry points against a disposable D1 database. The browser covered USD and LBP Expenses and Income, successful recording and Corrections, deletion warnings and cancellation, duplicate clicks, stale revisions, draft retention across reviewed revisions, local date validation, committed writes with lost responses, a malformed deletion response, and a Member role downgrade while a form was open. Desktop and phone layouts in both languages were visually checked against prototype C, including keyboard focus, Escape, and reduced motion. Migration `0018` was applied to the local database.
