# 01: Record and view a Debt

[Feature spec](../spec.md)

**What to build:** Workspace members can open **Debts** and see what the household owes and what others owe it. Owners and Editors can record a new Loan or agreed reimbursement, or enter the outstanding amount of an existing Debt.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Add **Debts** to the responsive Workspace navigation. Show **We owe** and **Owed to us**, including an empty state when the selected view has no Debts.
- [ ] Let an Owner or Editor enter the other party's name, direction, positive agreed amount in USD or LBP, and one optional due date. Accept the agreed total for a Loan and the current outstanding amount for an existing Debt. Use the same form for Loans and agreed reimbursements.
- [ ] After saving, show the Debt in the correct view with the other party, Remaining Debt Balance in the agreed currency, and due date when entered. An existing Debt entered for the first time has an empty repayment history.
- [ ] Let Viewers review the same records. Enforce active Membership, write permissions, and Workspace isolation when reading or creating a Debt.
- [ ] Support creation with and without Wallet tracking. Verify through the existing Worker API harness that creation preserves Wallet Balances, All Transactions, Income, Expenses, Monthly Budgets, and Monthly Net Cash Flow.
- [ ] Verify that the API saves valid USD and LBP amounts, handles an omitted due date, and rejects invalid input and unauthorized access. Walk through the English and Arabic navigation, empty state, entry, saved view, and shared action feedback on desktop and mobile.
