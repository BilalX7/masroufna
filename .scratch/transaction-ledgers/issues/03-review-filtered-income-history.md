# 03: Review and filter the full Income history

[Feature spec](../spec.md)

**What to build:** The Income ledger matches the existing Expenses search, filters, layout, actions, and converted summary patterns using the shared Transaction read model.

**Blocked by:** 01 — Categorize Income and show its USD equivalent. 02 — Share the Transaction history and calculation contract.

**Status:** ready-for-agent

Implementation requires separate product owner approval.

## Acceptance Criteria

- [ ] Income opens across all months, newest first, with case-insensitive Note search and Category, month, and Recorder filters. Clear filters restores full history. Fit the existing desktop and mobile ledger styles, including loading, error/retry, empty and no-matching-results states.
- [ ] Load more appends older matching rows. Filter changes restart paging. Show the complete matching count, converted USD received total, and original received USD and LBP totals, including matches still to load.
- [ ] Rows display the Category, original amount, any LBP USD equivalent, date, Note, and Recorder. All active Workspace members can open the saved details and Correction history. Owners and Editors have working correction and confirmed deletion actions. Viewers have read-only access.
- [ ] Corrections and deletions refresh matches and totals. Saving allows review of the updated entry even if it falls outside the active filters, and returning preserves those filters.
- [ ] Local Worker and browser checks cover mixed categories and currencies, filter combinations, legacy Uncategorized entries, permissions, and responsive English and Arabic layouts against the approved Expenses reference.
