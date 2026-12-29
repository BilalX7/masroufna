# Ticket 01 — Record and view a Debt

## 1. What this ticket delivers

Workspace members can open **Debts** and switch between **We owe** and **Owed to us**. Owners and Editors can record a Loan or an agreed reimbursement in USD or LBP, with an optional due date. An existing Debt starts with the outstanding amount and an empty repayment history. Viewers can review the same balances, due dates, and history.

The implementation is `4804f07`, with review fixes in `420cd1d` and `55fed14`, based on `15ae186`. [Ticket 01](../../../.scratch/debts-and-loans/issues/01-record-and-view-a-debt.md) · [Debts and Loans specification](../../../.scratch/debts-and-loans/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Database | `db/migrations/0032-debts.sql` | Stores Debts under a Workspace with an exact agreed amount, currency, direction, and optional due date. |
| Worker | `server/workspace-debts.ts`, `server/http.ts`, `server/index.ts`, `server/local.ts` | Lists and records Debts through the hosted and local entry points. The submission lookup checks whether an uncertain save landed. |
| Shared contract | `shared/debts.ts`, `shared/request-errors.ts`, `server/submission-record-ids.ts` | Defines validation and the response shape. A submission key identifies one attempt for one member in one Workspace. |
| UI | `src/DebtsScreen.tsx`, `src/App.tsx`, `src/components/AppNavigation.tsx`, `src/api.ts`, `src/copy.ts`, `src/styles.css` | Adds the bilingual list, entry dialog, and shared feedback. Desktop shows Debts in the sidebar and mobile puts it under **More**, following the approved reference. |
| Tests | `test/household-expenses.test.ts` | Exercises the Worker against local D1, including roles, Workspace isolation, duplicate delivery, submission review, and financial reporting. |

## 3. How the pieces connect

1. The Worker resolves the authenticated identity to an active Membership. The D1 read and write statements recheck that Membership in the same statement that reads or inserts the Debt. Writes require the Owner or Editor role.
2. The browser and Worker use the same validation for the other party, amount, currency, direction, and calendar date. The agreed amount is stored as a decimal string. With an empty repayment history, it is also the Remaining Debt Balance. [ADR 0001](../../adr/0001-preserve-payment-amounts-and-rate.md)
3. Creating a Debt writes to the Debt table. The Wallet and Transaction read models continue to use their existing sources. Recording an obligation by itself carries no Wallet movement or cash-flow entry. [ADR 0009](../../adr/0009-distinguish-wallet-movements-from-cash-flow.md) · [ADR 0014](../../adr/0014-separate-scheduled-occurrences-from-actual-transactions.md)
4. A confirmed save selects the Debt's direction and shows shared success feedback. If the save response is uncertain, **Review records** checks the same submission key while retaining the draft. A recorded Debt opens in its direction. A missing Debt can be retried using the same key. [Design handoff](../../design/DESIGN_HANDOFF.md)

## 4. Review and verification

- The standards and spec reviews identified missing recovery guidance, shared page styling, and bidirectional date handling. Review also aligned button icons with the approved stroke width and consolidated repeated Debt fields and directions.
- The Worker tests exercised positive USD and LBP amounts, Arabic numerals, optional and invalid dates, role enforcement, isolation, simultaneous delivery, and submission review. Reporting comparisons used saved Income, Expenses, and a Monthly Budget, then repeated Debt creation after Wallet tracking was activated.
- The browser walkthrough covered both languages at desktop and mobile widths, including Viewers and both uncertain-save outcomes. The rendered UI was compared with the Lovable reference's navigation, cards, and dialog patterns. TypeScript and the production build passed.
