# 01: Open the private Expenses history

[Feature spec](../spec.md)

**What to build:** An approved parent can open Expenses from the signed-in app, browse Paid and Voided Expenses across all months, and open any saved Expense for review.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Home and Expenses are reachable from the Lovable-style desktop sidebar and phone bottom bar. Home opens the existing monthly view. Parents can still switch languages and sign out from the signed-in app.
- [ ] Expenses opens across all payment months and includes Paid and Voided records. Sort by newest Payment Date, with stable creation-time and ID tie-breakers for Expenses paid on the same day.
- [ ] Load more appends older Expenses in order. Every record remains reachable. A parent can tell when they have reached the end.
- [ ] The history shows a desktop table and a compact phone list in English LTR and Arabic RTL. Show Note, Category, Payment Date, original amount and currency, Recorder, and status. Show the USD equivalent and saved Payment Rate for LBP Payments where the layout calls for them. When a Note is blank, use the Category as the main label on the phone. Distinguish Voided records visually.
- [ ] A parent can open Paid and Voided Expenses in the existing details view and return to the history. Loading, failed-request with retry, and empty-history states are clear.
- [ ] History uses the existing private app and household authorization boundary. The Household Expenses interface tests cover multiple months, same-day order, loading all records, and denial to signed-out visitors, unapproved identities, and children. A parent authorized for one household cannot read records from another household.
