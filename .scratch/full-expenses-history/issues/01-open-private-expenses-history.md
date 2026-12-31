# 01: Open the private Expenses history

[Feature spec](../spec.md)

**What to build:** An approved parent can open Expenses from the signed-in app, browse Paid and Voided Expenses across all months, and open any saved Expense for review.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Home and Expenses are reachable from the Lovable-style desktop sidebar and phone bottom bar. Home opens the existing monthly view. Parents can still switch languages and sign out from the signed-in app.
- [x] Expenses opens across all payment months and includes Paid and Voided records. Sort by newest Payment Date, with stable creation-time and ID tie-breakers for Expenses paid on the same day.
- [x] Load more appends older Expenses in order. Every record remains reachable. A parent can tell when they have reached the end.
- [x] The history shows a desktop table and a compact phone list in English LTR and Arabic RTL. Align table headings and cells for Payment Date, Note, Category, amount, and Recorder. Show English digits and the USD equivalent for LBP Payments. When a Note is blank, use Category as the main label on the phone. Distinguish Voided records visually.
- [x] A parent can open Paid and Voided Expenses in the existing details view and return to the history. Loading, failed-request with retry, and empty-history states are clear.
- [x] History uses the existing private app and household authorization boundary. The Household Expenses interface tests cover multiple months, same-day order, loading all records, and denial to signed-out visitors, unapproved identities, and children. A parent authorized for one household cannot read records from another household.

## Comments

Implemented in `8b1b60d` and reviewed against `1f6dadd`. Review fixes matched the Lovable amount order, typography, brand mark, and empty and retry states. Going Back from details preserves the loaded pages. After a saved Correction or Void, returning refreshes the history.

Verified with 24 automated tests, type checking, the production build, and English and Arabic Chromium walkthroughs at desktop and phone widths. The walkthroughs used fixture responses. The real local History API returned 401 before sign-in and a history page after demo-parent sign-in. [Learning note](../../../docs/tickets/full-expenses-history/01-open-private-expenses-history.md)

The UI follow-up aligned table cells and headings, switched displayed numbers to English digits, removed the Payment Rate and Status columns, and removed the Payment Rate row from Expense details. The **Remove expense** action uses the current Void operation. Permanent deletion was deferred.
