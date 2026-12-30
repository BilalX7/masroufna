# Ticket 02 — Record repayments and see what’s left

## 1. What this ticket delivers

Owners and Editors can record a Debt Repayment against either **We owe** or **Owed to us**. A repayment uses the Debt’s currency and defaults to the current Beirut date. Each repayment reduces the Remaining Debt Balance. A zero balance is marked **Settled**, with the full dated history available to every Workspace member.

The implementation is `f7a1cff`, with review fixes in `1e09ac1`, based on `25bacdb`. [Ticket 02](../../../.scratch/debts-and-loans/issues/02-record-repayments-and-see-what-is-left.md) · [Debts and Loans specification](../../../.scratch/debts-and-loans/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Database | `db/migrations/0033-debt-repayments.sql` | Stores each repayment under its Debt with exact minor units, the repayment date, and its original Recorder. |
| Worker | `server/workspace-debts.ts`, `server/http.ts`, `server/submission-record-ids.ts` | Adds recording and submission review. The Debt response includes its repayment history and derived balance. |
| Shared contract | `shared/debts.ts`, `shared/money.ts`, `shared/request-errors.ts` | Validates positive amounts and Beirut calendar dates, and shares exact conversion to and from minor units. |
| UI | `src/DebtsScreen.tsx`, `src/DebtRepaymentForm.tsx`, `src/DebtSaveFeedback.tsx`, `src/api.ts`, `src/copy.ts` | Shows repayment history and settlement in both languages. The shared save feedback can confirm an uncertain submission before another attempt. |
| Tests | `test/household-expenses.test.ts` | Exercises settlement, exact USD and LBP amounts, roles, simultaneous writes, and unchanged Wallet and reporting views through the Worker. |

## 3. How the pieces connect

1. The Worker derives the currency and direction from the Debt, validates the amount and date, and checks active Membership and write permission. Debt and history reads are restricted to the member’s Workspace.
2. The insert checks the sum of saved repayment amounts in the same D1 statement as the write. Two concurrent requests can both succeed if both fit. If their amounts together exceed the Remaining Debt Balance, a rejected request adds no history. The read response derives the balance from the agreed amount and the exact saved repayments. [ADR 0001](../../adr/0001-preserve-payment-amounts-and-rate.md)
3. The repayment record represents settlement of an obligation. The Wallet, Transaction, and reporting views continue to read their existing sources. [ADR 0009](../../adr/0009-distinguish-wallet-movements-from-cash-flow.md) · [ADR 0014](../../adr/0014-separate-scheduled-occurrences-from-actual-transactions.md)
4. After a confirmed final repayment, focus moves to the opened repayment history. If the save response is uncertain, the form keeps the draft and checks its submission key. When another repayment takes the balance first, the form shows the current balance if it can be fetched and refreshes Debts on close. [Design handoff](../../design/DESIGN_HANDOFF.md)

## 4. Review and verification

- The standards review led to inline server field validation, motion-safe button feedback, a named read access mode, and consolidated recovery copy. The spec review identified a stale balance when the recovery read also failed. The reviewed form refreshes Debts on close in that case.
- The Worker checks included the `300 → 200 → 100 → 0` sequence, repayments in both directions, a one-minor-unit LBP balance near the amount limit, and a race between two repayments that would together exceed the balance.
- English and Arabic browser checks at desktop and mobile widths covered partial repayment, settlement, Viewer history, uncertain save outcomes, current-balance recovery, and keyboard focus. The rendered form and cards were compared with the Lovable reference's shared patterns.
