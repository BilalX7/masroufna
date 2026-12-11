# 03: Correct an Expense and preserve its history

**What to build:** Let either parent fix a saved Expense from its details while retaining enough history to trace what changed.

**Blocked by:** 01: Open Masroufna and record an Expense.

**Status:** resolved

- [x] From Expense details, either approved parent can open the same form with the current values and save a Correction for an Expense recorded by either parent. The one-amount, one-currency rule and applicable LBP rate validation still apply.
- [x] Each saved Correction updates the Expense and Payment as needed and records the changed fields' previous values, the correcting parent, and the time. Save the update and history atomically. Preserve who originally recorded the Expense.
- [x] The details and the relevant month's spending data reflect the latest Payment and Category. A Correction to the Payment Date moves spending to the corrected month.
- [x] Through the Household Expenses interface, verify a correction by the other parent, the current and previous values, correct attribution, rejection of unauthorized corrections, and consistency when a correction fails.

## Comments

Verified with nine local integration tests, TypeScript, and a production build. A 360 px walkthrough in English LTR and Arabic RTL confirmed that the form prefills current values, Cancel leaves the Expense unchanged, and saving updates the relevant months. A second sign-in verified the form reloads a recent Correction and both saved Corrections appear in history. The existing local database remained readable after applying the additive migration.
