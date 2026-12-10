# 01: Open Masroufna and record an Expense

**What to build:** Open the branded landing screen, enter the app as a parent using a local test identity, and record and find a paid household Expense. Use the same amount-first form for a USD grocery purchase and an LBP electricity bill.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] The dark green landing screen shows the supplied Masroufna logo, an English/Arabic switch, and a sign-in button. Use the approved typography and design system for the landing screen, form, and expense views.
- [x] Both local parent identities can record and find Expenses in the same household. Signed-out visitors, unapproved identities, and child-role test identities cannot read household Expenses or spending views or create records. Keep the local identity mechanism out of the hosted environment.
- [x] The form shows one amount and a USD/LBP selector, one Category from the agreed starter list, Payer, Payment Date, and optional Billing Months. A grocery purchase can be saved in one step without a Receipt or Billing Months.
- [x] For an LBP Payment the form suggests 90,000 LBP per USD, allows the parent to confirm or edit that rate, and previews the USD equivalent. A USD Payment uses its original amount directly. Invalid amounts, missing required fields, and invalid LBP rates get clear feedback.
- [x] Saving creates separate linked Expense and Payment records atomically. Looking up the record returns the original amount and currency, applicable rate, Category, Payer, Recorder, Payment Date, and any Billing Months. The Recorder is the signed-in parent even when the other parent is the Payer.
- [x] A parent can find the saved Expense in its Payment month, with the current month shown first by default and newest Expenses first. An LBP bill can keep January–March as its Billing Months and appear in November when paid in November.
- [x] Cover recording, lookup, validation, and denied operations through the Household Expenses interface with local storage. Demo the landing-to-expense path in English LTR and Arabic RTL at phone width.

## Comments

Verified with five local D1 and session tests, TypeScript, and a production build. A 360 px Chrome walkthrough covered the USD grocery purchase and LBP EDL bill across both demo parents in English LTR and Arabic RTL. The production bundle excludes the local sign-in handler.
