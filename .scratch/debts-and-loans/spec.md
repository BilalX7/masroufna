# Debts and Loans

Status: ready-for-agent

## Problem Statement

Household members need one place to see what they owe and what others owe them. When money is borrowed, lent, or advanced for a shared purchase, the amount still owed becomes hard to track after several repayments. A due date can be helpful when the parties agreed on one, and many informal debts have none.

## Solution

Add a **Debts** view with **We owe** and **Owed to us**. Enter the other party, the amount owed in USD or LBP, and an optional due date. A **Loan** and an agreed reimbursement use the same entry and repayment flow. Members can enter a new obligation or the amount still owed on an existing one. Each dated **Debt Repayment** reduces the **Remaining Debt Balance**. The balance and repayment history stay available after the debt settles.

## User Stories

1. As an Owner or Editor, I want to record money we borrowed under **We owe**, so that I can see what we still owe the lender.
2. As an Owner or Editor, I want to record money we lent under **Owed to us**, so that I can see what the borrower still owes us.
3. As an Owner or Editor, I want to record an agreed reimbursement in either direction, so that money advanced for a shared purchase is easy to track.
4. As an Owner or Editor, I want to enter the other party by name, so that I can tell debts apart.
5. As an Owner or Editor, I want to enter the current outstanding amount of an existing Debt, so that I can start tracking it without entering old repayments.
6. As an Owner or Editor, I want to enter an agreed amount in USD or LBP, so that the balance reflects the currency the parties agreed on.
7. As an Owner or Editor, I want to enter the agreed total for a Loan, so that I can track the full amount due even when it includes a fixed borrowing cost.
8. As an Owner or Editor, I want to add a due date when we agreed on one, so that I can see when repayment is due.
9. As an Owner or Editor, I want to save a Debt with no due date, so that I can track informal agreements.
10. As an Owner or Editor, I want to record a dated partial Debt Repayment, so that I can see how much remains.
11. As an Owner or Editor, I want to record another repayment against the same Debt, so that I can track payments made at different times.
12. As an Owner or Editor, I want to record the final repayment, so that I can see that the Debt is settled.
13. As a Workspace member, I want to review the repayment history of an open or settled Debt, so that I can check what was paid and when.
14. As an Owner or Editor, I want to correct a Debt's recorded details, so that entry mistakes do not misstate the obligation.
15. As an Owner or Editor, I want to correct a repayment, so that the displayed balance reflects the amount actually paid or received.
16. As a Viewer, I want to see the same Debts, balances, and history as other members, so that I can understand the household's obligations with read-only access.
17. As a Workspace member, I want Debts to belong to my Workspace, so that other Workspaces cannot see our records.
18. As an Owner or Editor, I want to use Debts before setting up Wallets, so that I can start tracking obligations whenever I need to.
19. As a Workspace member, I want debt entries and repayments to stay independent of Wallet balances and financial reports, so that the debt tracker records what is owed without changing my other records.
20. As an Arabic- or English-speaking member, I want to use Debts on my usual device, so that I can check balances and record repayments on mobile or desktop.
21. As an Owner or Editor, I want to delete a mistaken Debt or repayment so that the shared tracker reflects the actual obligation.
22. As a Workspace member, I want to see the number of open Debts in navigation so that I remember the household has outstanding obligations.

## Implementation Decisions

- Add **Debts** to the existing responsive navigation. Use **We owe** and **Owed to us** to organize the list. Display the other party, the Remaining Debt Balance in its original currency, and the due date when entered. Make the Debt details and repayment history accessible for settled Debts.
- Store each Debt within one Workspace with a named other party, direction, exact positive amount in USD or LBP, and at most one due date. Use the same record and forms for Loans and agreed reimbursements. Use the outstanding amount as the starting amount for an existing Debt.
- Record each Debt Repayment separately against one Debt. Use the Debt's currency and record the actual calendar date of the repayment. Follow the existing Beirut calendar convention. Use the existing exact money representation for calculations.
- Derive the Remaining Debt Balance from the current Debt amount less the recorded repayments. A zero balance is settled. A Correction can reopen a settled Debt if the remaining amount becomes positive. As a validation default for this release, reject a repayment or Correction that would make the balance negative.
- Reuse the existing financial Correction pattern. Preserve previous values with the correcting member and time, and apply the change and history together. Reject changes that would reinterpret a saved repayment in a different currency or reverse its direction. Enforce the balance rule at save time so concurrent write requests cannot overpay the same Debt.
- Enforce active Membership, Workspace scope, and role on the server for every Debt and Debt Repayment operation. Owners and Editors can record, correct, and delete. Viewers can read.
- Keep debt records and debt repayments independent of Wallet Movements, All Transactions, Income, Expenses, Monthly Budgets, and Monthly Net Cash Flow. The flow is available with or without Wallet tracking.
- Apply the production design handoff and shared action feedback. Use the bilingual Lovable Debts labels and the approved shared visual patterns for the screen, forms, empty states, and feedback. The Lovable Debts route supplies a placeholder.
- Permanently delete Debts and repayments after confirmation. A Debt confirmation identifies the other party and reports how many repayments will be removed. Deleting the Debt removes its repayments and all related Correction history together. Deleting one repayment removes only that repayment and its Correction history and may reopen the Debt.
- Show a red navigation badge for the current Workspace count of Debts with a positive Remaining Debt Balance across both directions. Hide the badge at zero. On mobile, show it beside Debts inside **More** and on **More** while the menu is closed.

## Testing Decisions

- Use the existing authenticated Worker API integration harness with local D1 as the primary automated seam. Verify visible responses, history, calculated balances, permissions, and effects on other public views through the same entry points a client uses. The existing Wallet and Monthly Budget API tests provide precedents for exact amounts, role enforcement, Corrections, and conflicting writes.
- Record a $300 borrowing under **We owe**. Log $100 twice and verify $100 remains. Log the final $100 and verify the Debt is settled. Correct the last repayment to $80 and verify $20 remains and the history reflects the Correction.
- Record an LBP Loan under **Owed to us** and an agreed reimbursement. Verify both repayment directions, native amounts, and Debt entries with and without a due date. Verify that an existing outstanding amount starts with an empty repayment history.
- Verify that Owners and Editors can record and correct, Viewers can read, and another Workspace cannot read or change the Debt or its repayments. Exercise invalid amounts, excess repayments, and concurrent repayments that would together exceed the balance.
- Compare Wallet Balances, All Transactions, and financial totals before and after debt activity. Repeat the debt flow in a Workspace without Wallet tracking.
- Walk through navigation, creation, repayment, Correction, settled history, role restrictions, and shared feedback in the browser. Check English and Arabic on desktop and mobile against the design handoff and reference.
- Verify that deleting the final repayment reopens a settled Debt, and that deleting a whole Debt removes its related records together. Exercise cancellation, stale confirmation, role enforcement, and unchanged Wallet and reporting views.
- Verify that the navigation count includes both directions, excludes settled Debts, and updates when a Debt settles, reopens, or is deleted. Check desktop and mobile placement in both languages.

## Out of Scope

- Dated installment schedules and applying a repayment across installments.
- Cross-currency repayments and exchange-rate conversion.
- Separate principal, interest, and fee breakdowns, accrual, or automatic fee calculations.
- Wallet integration and linking to existing Transactions.
- Recurring bills, Financial Calendar integration, and repayment reminders.

## Further Notes

The agreed first-release scope uses one optional due date per Debt. Implementation requires separate approval. The next roadmap features can build on the tracker once the corresponding requirements are approved.

[Roadmap](../../docs/ROADMAP.md) · [Glossary](../../GLOSSARY.md) · [Design handoff](../../docs/design/DESIGN_HANDOFF.md) · [Correction precedent](../../docs/adr/0004-preserve-values-on-correction.md)
