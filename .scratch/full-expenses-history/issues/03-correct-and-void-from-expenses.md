# 03: Edit and Delete from Expenses

[Feature spec](../spec.md)

**What to build** — A parent can correct an Expense or permanently delete it from the Expenses list on desktop and phone.

**Related** — Ticket 02 owns the filter toolbar, match count, and spending summary. The history view refreshes after a successful Correction or Delete so those controls can keep their selected values when implemented.

**Status:** ready-for-agent

- Use a pencil and trash icon directly on the row. The pencil opens the current Expense in the edit form and saving returns to Expenses.
- Keep the original Recorder and preserved Correction values available in a collapsed section of the edit form.
- Show the specific Expense and require confirmation before permanent deletion. Delete the Expense, Payment, Corrections, and any legacy Void record together. Legacy Voided Expenses can still be reviewed and deleted individually.
- Use the existing household and revision checks. Canceling leaves the record intact. Refresh results on save or delete while the history view stays mounted.
- Verify direct edit, confirmation and cancel, refresh, and legacy data behavior. Cover stale revisions, simultaneous Correction and Delete, and a failed transaction in D1. [Permanent deletion decision](../../../docs/adr/0005-permanently-delete-expenses.md)

