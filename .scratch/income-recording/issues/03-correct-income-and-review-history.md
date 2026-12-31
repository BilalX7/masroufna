# 03: Correct Income and review history

[Feature spec](../spec.md)

**What to build:** An Owner or Editor can correct a shared Income entry. Members can read what changed and who made the Correction.

**Blocked by:** 02 — Record and find LBP Income.

**Status:** ready-for-agent

Implementation requires separate product owner approval.

## Acceptance Criteria

- [ ] An Owner or Editor can open a prefilled Correction form and edit the amount, currency, Income Date, Note, or applicable Income Rate. An LBP entry keeps its saved rate unless the member changes it.
- [ ] Switching currency requires re-entering the amount. Switching to LBP requires confirming an Income Rate. Switching to USD clears the current rate. The Correction preserves the previous amount, currency, and rate when those values change.
- [ ] A successful Correction and its history are saved together. An active member can see the previous values of changed fields, the correcting member, and when the change was made. The Recorder stays on the entry. A save with identical values leaves the history intact.
- [ ] Correcting the Income Date from November 30 to December 1 shows the entry in December after saving. November excludes the entry, and Correction history shows November 30.
- [ ] If the entry changed while the form was open, the save is rejected and the member must refresh before trying again. Local Worker tests against D1 cover stale saves, history and attribution after Membership changes, and server enforcement of Viewer and Workspace boundaries.
- [ ] On phone and desktop in English LTR and Arabic RTL, verify the prefilled form, a currency change, a date correction across months, and history for both a writer and a Viewer.
