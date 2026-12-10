# 03: Correct an Expense and preserve its history

**What to build:** Let either parent fix a saved Expense from its details while retaining enough history to trace what changed.

**Blocked by:** 01: Open Masroufna and record an Expense.

**Status:** ready-for-agent

- [ ] From Expense details, either approved parent can open the same form with the current values and save a Correction for an Expense recorded by either parent. The one-amount, one-currency rule and applicable LBP rate validation still apply.
- [ ] Each saved Correction updates the Expense and Payment as needed and records the changed fields' previous values, the correcting parent, and the time. Save the update and history atomically. Preserve who originally recorded the Expense.
- [ ] The details and the relevant month's spending data reflect the latest Payment and Category. A Correction to the Payment Date moves spending to the corrected month.
- [ ] Through the Household Expenses interface, verify a correction by the other parent, the current and previous values, correct attribution, rejection of unauthorized corrections, and consistency when a correction fails.
