# 03: Correct a Debt or repayment

[Feature spec](../spec.md)

**What to build:** Owners and Editors can correct mistakes in recorded Debts and Debt Repayments. Members can review the Correction history and see the updated Remaining Debt Balance.

**Blocked by:** 02 — Record repayments and see what's left.

**Status:** ready-for-agent

- [ ] Let an Owner or Editor correct a Debt's recorded details or a repayment's amount or date. Keep previous values, the correcting member, and the time visible in Correction history. Save the change and its history together.
- [ ] Recalculate the displayed Remaining Debt Balance from the corrected amounts. Correcting a settled Debt's final $100 repayment to $80 reopens it with $20 remaining.
- [ ] Reject a Correction that would make a balance negative or reinterpret a saved repayment in another currency or direction. Recheck these rules when saving so concurrent changes cannot leave an invalid balance.
- [ ] Allow Viewers to review Correction history. Enforce active Membership, write permissions, and Workspace isolation for Corrections.
- [ ] Verify through the existing Worker API harness that Corrections preserve prior values and update the balance together, rejected Corrections leave the record intact, and Wallet Balances and financial reports retain their existing values.
- [ ] Walk through Debt and repayment Corrections, history, and shared action feedback in English and Arabic on desktop and mobile.
