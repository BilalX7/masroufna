# 04: Delete mistaken Income

[Feature spec](../spec.md)

**What to build:** An Owner or Editor can confirm permanent deletion of a mistaken or duplicate Income entry and its Correction history from live records.

**Blocked by:** 03 — Correct Income and review history.

**Status:** ready-for-agent

Implementation requires separate product owner approval.

## Acceptance Criteria

- [x] An Owner or Editor can open a confirmation showing the entry's original amount, currency, and Income Date. Cancel preserves the entry and its Correction history.
- [x] Confirm removes the entry and its Correction history together. The selected month's list refreshes, and opening the deleted entry shows that it is unavailable.
- [x] If someone corrects the entry while the confirmation is open, the pending Delete is rejected. The member must refresh and confirm the current entry before deleting it. If someone has already deleted the entry, refreshing shows that it is unavailable.
- [x] Local Worker tests against D1 verify permanent removal of a corrected entry and its history, rejection of a stale Delete, and denial of direct Delete requests from Viewers or members of another Workspace.
- [x] On phone and desktop in English LTR and Arabic RTL, verify the dialog, cancel, successful confirmation, refreshed list, and read-only access for Viewers.

## Comments

Implemented in `b400313` and reviewed against `b550800`. Review fixes are in `0677a46`. All 59 tests, TypeScript, and the production build passed. The isolated local D1 browser walkthrough verified cancellation, permanent confirmation, refreshed November results, and read-only Viewer details at phone and desktop widths in English LTR and Arabic RTL. It also verified stale and already-deleted confirmation recovery and the existing Expense delete flow. [Learning note](../../../docs/tickets/income-recording/04-delete-mistaken-income.md)
