# Ticket 04 — Delete a Debt or repayment

## 1. What this ticket delivers

Owners and Editors can permanently delete a Debt or one of its repayments after confirmation. The Debt confirmation names the other party and shows how many repayments will be removed. Deleting a Debt also removes those repayments and all related Correction history. Deleting one repayment preserves the others and reopens a settled Debt if money remains owed. Viewers can still review records.

The implementation is `88a2d1b`, with review fixes in `b6d99d4`, based on `5b79d9b`. [Ticket 04](../../../.scratch/debts-and-loans/issues/04-delete-a-debt-or-repayment.md) · [Debts and Loans specification](../../../.scratch/debts-and-loans/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Database | `db/migrations/0035-deleted-debt-record-ids.sql`, `0036-delete-repayment-history.sql`, `0037-delete-debt-history.sql` under `db/migrations/` | Deletes related records in the guarded deletion statement. Records only the deleted record IDs so delayed submissions cannot recreate them. |
| Worker | `server/workspace-debts.ts`, `server/http.ts` | Adds scoped DELETE endpoints and returns the updated Debt after deleting a repayment. Submission review distinguishes permanently deleted records. |
| Shared contract | `shared/debts.ts`, `shared/request-errors.ts` | Defines which revisions the user confirmed for each deletion and identifies submissions that were saved and later deleted. |
| UI | `src/DebtDeleteActions.tsx`, `src/DebtsScreen.tsx`, `src/DeleteRecordAction.tsx`, `src/DebtSaveFeedback.tsx`, `src/api.ts`, `src/copy.ts` | Adds localized confirmation, success, and recovery. The existing Expense, Income, Transfer, and Balance Adjustment delete callers continue to review their record revisions through the shared dialog. |
| Tests | `test/household-expenses.test.ts` | Checks protected access, reopened balances, later replays, stale reviews, transaction rollback, and unchanged financial views. |

## 3. How the pieces connect

1. Deletion requires an active Owner or Editor in the Debt’s Workspace. A whole-Debt confirmation sends the Debt revision and the reviewed repayment IDs and revisions. If another member adds or corrects a repayment before the DELETE runs, the guard rejects the stale confirmation. [ADR 0005](../../adr/0005-permanently-delete-expenses.md)
2. The database removes all dependent records in the deletion operation. A repayment DELETE and its updated Debt read share one D1 batch, so a failed read rolls back the deletion. The returned Remaining Debt Balance comes from the surviving repayments. [ADR 0004](../../adr/0004-preserve-values-on-correction.md)
3. A late retry of a create request uses the same record ID and cannot bring the deleted record back. If the client reviews an uncertain save after someone else deleted that record, the dialog sends the member back to the current Debts. [Design handoff](../../design/DESIGN_HANDOFF.md)
4. Both operations stay within the Debt records. Wallet Balances and financial reports continue to read their existing sources. [ADR 0009](../../adr/0009-distinguish-wallet-movements-from-cash-flow.md)

## 4. Review and verification

- The standards review clarified the naming of the reviewed value in the shared confirmation. The spec review led to putting the repayment deletion and updated read in one batch, handling deleted submission recovery, and checking financial views after each deletion path.
- Worker tests covered deletion of a settled Debt’s final repayment, preservation of the remaining history, competing changes, rollback, cross-Workspace access, and late retries.
- English and Arabic browser checks at desktop and mobile widths covered cancellation, success, stale confirmation, uncertain results, and Viewer access. The rendered dialogs were compared with the approved shared patterns.
