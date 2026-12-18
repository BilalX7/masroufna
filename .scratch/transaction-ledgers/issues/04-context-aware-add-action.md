# 04: Open the correct transaction form from the global plus

[Feature spec](../spec.md)

**What to build:** The global plus opens the appropriate transaction entry form based on the current destination.

**Blocked by:** 03 — Review and filter the full Income history.

**Status:** ready-for-agent

Implementation requires separate product owner approval.

## Acceptance Criteria

- [ ] On Expenses, the global plus opens the Expense form directly. On Income, it opens the Income form directly. On Home, Members, and other destinations, it opens a compact chooser offering Income and Expense with recognizable emojis and translated labels.
- [ ] Choosing an option replaces the chooser with the matching existing form. Closing either modal returns to the originating destination, selected tab and filters. Dedicated page add actions open their own forms directly.
- [ ] After creating either type, the member can review the saved entry regardless of active filters. Back returns to the originating destination and its filter state, with current results.
- [ ] Owners and Editors can complete both flows. Viewers have no add action and the existing server restrictions remain effective.
- [ ] Verify desktop and mobile with English and Arabic, including modal focus, dismissal, and selection, and compare the UI with the Lovable modal and navigation styles.
