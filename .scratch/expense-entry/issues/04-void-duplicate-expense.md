# 04: Void a duplicate Expense

**What to build:** Let either parent Void a mistaken or duplicate Expense so that only valid Payments count and the removed entry can still be traced.

**Blocked by:** 01: Open Masroufna and record an Expense.

**Status:** ready-for-agent

- [ ] From Expense details, either approved parent can review the Void action, enter a reason, and confirm. Cancelling leaves the record active and spending data unchanged.
- [ ] A confirmed Void retains the Expense and Payment and records who voided the entry and why. Its status can be checked when an approved parent opens the record.
- [ ] Monthly spending uses active Payments. If two Expenses were recorded for the same Payment, voiding one leaves the valid Payment counted once.
- [ ] Through the Household Expenses interface, verify the retained entry and void information, the active-spending result, and refusal of unauthorized Void requests.
