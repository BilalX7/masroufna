# 01: Record and find USD Income

[Feature spec](../spec.md)

**What to build:** An Owner or Editor can record USD Income and find it in the month it was received. A Viewer can read the same Workspace's entries and details.

**Blocked by:** None.

**Status:** ready-for-agent

Implementation requires separate product owner approval.

## Acceptance Criteria

- [ ] Income is reachable from desktop and mobile Workspace navigation. Its monthly list opens on the current month in Beirut and has a month selector, an empty state, and entries ordered by newest Income Date first.
- [ ] An Owner or Editor can use Add income on the Income screen to save a positive USD amount, an Income Date, and an optional Note. The form defaults the date to today in Beirut. Earlier dates are valid. Invalid calendar dates, future dates, and invalid amounts are rejected.
- [ ] Recording a November 30 receipt while viewing December opens November with the saved entry visible. December excludes it. The saved entry is still available after reopening that month.
- [ ] The list shows the original USD amount and currency, Income Date, and any Note. Entry details show the same saved values and the Recorder identified from the session. Returning from details preserves the selected month. A USD entry has no Income Rate.
- [ ] Local Worker tests against D1 verify recording by Owners and Editors, read-only list and detail access for Viewers, and server rejection of Viewer writes and access by people outside the Workspace. Subsequent requests reflect Membership changes, and existing entries retain their Recorder attribution.
- [ ] On phone and desktop in English LTR and Arabic RTL, verify navigation, empty and populated months, recording, and entry details against the relevant Lovable ledger, month selector, and form patterns.
