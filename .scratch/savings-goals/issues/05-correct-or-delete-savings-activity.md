# 05: Correct or delete savings activity

[Feature spec](../spec.md)

**What to build:** Owners and Editors can fix a mistaken Savings Contribution or Savings Release. Members can review a correction and understand when an earlier release prevents a change.

**Blocked by:** 03 — Release earmarked savings

**Status:** ready-for-agent

- [ ] Correct a contribution or release with the established Correction behavior. Preserve its Recorder, recorded position, previous values, correcting member, and correction time. Show the updated values and history.
- [ ] Confirm permanent deletion of a mistaken entry. Show which entry and Corrections will be removed. Cancellation leaves the record and history intact. Recalculate progress and earmarks after success.
- [ ] Validate running earmarks in recorded order for every affected goal and Wallet. With a $100 contribution, an $80 release, and another $100 contribution, reject changing the first contribution to $50 and identify the conflicting $80 release.
- [ ] Reject edits or deletions that create or increase an earmark beyond current Wallet coverage or create a new or larger earmark against an archived or deleted Wallet. Keep accepted activity separate from Wallet Movements and existing reporting.
- [ ] Check active Membership, role, Workspace, and reviewed state at save time. Save corrections and history together, and make competing requests and retries safe.
- [ ] Verify allowed changes, order-dependent rejection, rejected unfunded increases, cancellation, deletion, and previous values through the authenticated Worker API and the Goals history interface. Viewers can read the record and history.
