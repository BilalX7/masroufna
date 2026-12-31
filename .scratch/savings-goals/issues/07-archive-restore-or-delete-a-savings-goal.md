# 07: Archive, restore, or delete a Savings Goal

[Feature spec](../spec.md)

**What to build:** Owners and Editors can retire a Savings Goal once its earmarks have been released and its Emergency Reserve designation has been cleared or moved. Members can still review archived goals.

**Blocked by:** 05 — Correct or delete savings activity, 06 — Designate the Emergency Reserve

**Status:** ready-for-agent

- [ ] Allow archive and restore through Goals. Archiving requires zero outstanding earmarks and no Emergency Reserve designation. Retain activity and Correction history on archive. Keep archived goals readable and prevent new contributions until restored.
- [ ] Allow permanent deletion of a goal with zero earmarks and no Emergency Reserve designation. Name the goal and identify the activity history the confirmation will remove. Cancellation preserves the goal and history.
- [ ] Delete the goal, its activity, and all associated Corrections together. Reject stale confirmations when the reviewed goal or history changes. Failure leaves records intact.
- [ ] Explain when earmarks or the reserve designation prevent retirement and how to resolve the conflict. Revalidate prerequisites at the write boundary, including when a contribution or designation races the operation.
- [ ] Enforce Owner and Editor write access, Viewer reads, active Membership, and Workspace isolation. Verify archive, restore, deletion, history retention or removal, and competing writes through the authenticated Worker API. Review the flows in English and Arabic on desktop and mobile.
