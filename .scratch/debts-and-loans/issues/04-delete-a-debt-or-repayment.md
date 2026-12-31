# 04: Delete a Debt or repayment

[Feature spec](../spec.md)

**What to build:** Owners and Editors can permanently delete a mistaken or duplicate Debt or Debt Repayment after confirmation. Viewers can review records and history.

**Blocked by:** 03 — Correct a Debt or repayment (implemented).

**Status:** ready-for-agent

- [ ] Offer **Delete Debt** on open and settled Debts. The confirmation names the other party and shows how many repayments will be removed. Cancel leaves the Debt and its history intact.
- [ ] Delete the Debt, its Corrections, its repayments, and their Corrections together. If any part of the deletion fails, preserve the records.
- [ ] Offer **Delete repayment** on individual repayments, including those on a settled Debt. Confirm the action, then remove only that repayment and its Corrections. Recalculate the Remaining Debt Balance from the surviving repayments and reopen the Debt if money is still owed.
- [ ] Require active Membership, Owner or Editor permission, and Workspace scope on the server. Recheck the reviewed record at deletion time. If a competing save changes the record or changes the repayment count shown in a Debt deletion confirmation, ask the member to review and confirm again.
- [ ] Verify through the existing Worker API harness that authorized deletions update the Debt and its history, failures preserve the records, and Wallet Balances, All Transactions, Income, Expenses, Monthly Budgets, and Monthly Net Cash Flow retain their existing values.
- [ ] Walk through cancellation, success, and failure in English and Arabic on desktop and mobile using shared action feedback. Keep the actions unavailable to Viewers.
