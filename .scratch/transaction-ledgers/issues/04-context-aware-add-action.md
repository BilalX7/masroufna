# 04: Open the correct transaction form from the global plus

[Feature spec](../spec.md)

**What to build:** The global plus opens the appropriate transaction entry form based on the current destination.

**Blocked by:** 03 — Review and filter the full Income history.

**Status:** ready-for-agent

Product owner approved implementation. Complete and reviewed.

## Acceptance Criteria

- [x] On Expenses, the global plus opens the Expense form directly. On Income, it opens the Income form directly. On Home, Members, and other destinations, it opens a compact chooser offering Income and Expense with recognizable emojis and translated labels.
- [x] Choosing an option replaces the chooser with the matching existing form. Closing either modal returns to the originating destination, selected tab and filters. Dedicated page add actions open their own forms directly.
- [x] After creating either type, the member can review the saved entry regardless of active filters. Back returns to the originating destination and its filter state, with current results.
- [x] Owners and Editors can complete both flows. Viewers have no add action and the existing server restrictions remain effective.
- [x] Verify desktop and mobile with English and Arabic, including modal focus, dismissal, and selection, and compare the UI with the Lovable modal and navigation styles.

## Comments

Implemented in `acd54b7`, with Standards findings and stale Income correction recovery fixed in `c510e45`. Spec review found zero issues and focused Standards rereview confirmed the fixes. All 69 automated tests, type checking and the production build passed. Local Chromium verified the context-aware add action on all current destinations, chooser-to-form replacement, keyboard and modal dismissal, focus restoration, matching and outside-filter save/details/return, Home month and Members draft preservation, Owner/Editor/Viewer access, 320px layouts and desktop/mobile English/Arabic against the approved modal and navigation styling. Existing Income and Expenses ledger browser regression checks passed. Temporary verification records were removed. [Learning note](../../../docs/tickets/transaction-ledgers/04-context-aware-add-action.md)
