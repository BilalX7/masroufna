# 02: Record repayments and see what's left

[Feature spec](../spec.md)

**What to build:** Owners and Editors can record dated partial and full Debt Repayments. All Workspace members can see what remains and review repayment history after a Debt is settled.

**Blocked by:** 01 — Record and view a Debt.

**Status:** ready-for-agent

- [ ] From a Debt, let an Owner or Editor enter a positive repayment amount in the Debt's currency and the actual repayment date using the Beirut calendar convention. Support repayments received and repayments made.
- [ ] Show each repayment's amount and date and derive the exact Remaining Debt Balance from the recorded amounts. On a $300 Debt, two $100 repayments leave $100. A third $100 repayment settles the Debt and leaves its history accessible.
- [ ] Reject repayments that would exceed the current Remaining Debt Balance, including concurrent submissions that together would exceed it. Keep the saved balance and history consistent when a save fails.
- [ ] Allow Viewers to review Debt details and repayment history. Enforce active Membership, write permissions, and Workspace isolation for repayments.
- [ ] Verify through the existing Worker API harness that repayments work in both directions, preserve native USD and LBP amounts, work before Wallet tracking starts, and preserve Wallet Balances, All Transactions, Income, Expenses, Monthly Budgets, and Monthly Net Cash Flow.
- [ ] Walk through partial and full repayment, settled history, and shared action feedback in English and Arabic on desktop and mobile.
