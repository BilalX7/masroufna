# Ticket 03 — Correct a Debt or repayment

## 1. What this ticket delivers

Owners and Editors can correct a Debt’s other party, amount, and due date. They can correct its direction and currency before the first repayment, and correct the amount or date of an existing repayment. The Remaining Debt Balance updates with each Correction. Changing the final repayment on a settled $300 Debt from $100 to $80 reopens it with $20 remaining. Members can expand Correction history to see the previous values, correcting member, and time.

The implementation is `e6dc0a2`, with review fixes in `c92fe30`, based on `c5fd962`. [Ticket 03](../../../.scratch/debts-and-loans/issues/03-correct-a-debt-or-repayment.md) · [Debts and Loans specification](../../../.scratch/debts-and-loans/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Database | `db/migrations/0034-debt-corrections.sql` | Gives existing Debts and repayments a starting revision and stores their audited Corrections. |
| Worker | `server/workspace-debts.ts`, `server/http.ts`, `server/submission-record-ids.ts` | Adds scoped Debt detail, Correction, and save review endpoints. Each write checks the reviewed revision and current repayment totals. |
| Shared contract | `shared/debts.ts`, `shared/request-errors.ts` | Defines Correction history fields and shares the exact repayment limit with the browser. |
| UI | `src/DebtsScreen.tsx`, `src/DebtRepaymentForm.tsx`, `src/DebtCorrectionHistory.tsx`, `src/DebtSaveFeedback.tsx`, `src/api.ts`, `src/copy.ts` | Prefills the existing forms for Corrections and uses the shared history panel and action feedback. |
| Tests | `test/household-expenses.test.ts` | Checks reopening, previous values, rollback, membership, race ordering, and unchanged financial views through the Worker. |

## 3. How the pieces connect

1. The form submits the revision it opened. The Worker uses that revision to capture the changed fields’ previous values, then rechecks write permission, compatible terms, and the repayment total while saving. A D1 batch appends history and updates the value together. [ADR 0004](../../adr/0004-preserve-values-on-correction.md)
2. Debt reads calculate Remaining Debt Balance from the agreed amount and the current repayment amounts. Correction history comes from the same read. Wallets and financial reports continue to use their own records. [ADR 0009](../../adr/0009-distinguish-wallet-movements-from-cash-flow.md)
3. After an uncertain save, the review action reads the submission receipt and current Debt in one database snapshot. If another member saved a competing Correction, the original draft remains available until the member chooses to discard it and see the latest Debt. [Design handoff](../../design/DESIGN_HANDOFF.md)

## 4. Review and verification

- The spec review found that two reads could misclassify a save that landed during review. The fix reads the receipt with the Debt, and the Worker regression test reproduces that ordering.
- The standards review led to inline repayment amount errors after a concurrent change, clearer naming for the current and reviewed repayment, and reuse of the exact repayment limit in the form and Worker.
- English and Arabic browser checks at desktop and mobile widths covered both Correction forms, history, settled Debts reopening, save review, and Viewer permissions. The rendered forms and history were compared with the Lovable reference’s shared patterns.
