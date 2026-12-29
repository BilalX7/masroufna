# 01: Set and review an Overall Budget Limit

[Feature spec](../spec.md)

**What to build:** The Owner sets, changes, or clears the selected month's Overall Budget Limit. Workspace members see actual USD spending and progress on Home.

**Blocked by:** None.
**Status:** ready-for-agent

Complete and reviewed.

- [x] Save a positive USD limit for the selected Workspace and month, or clear the limit with a blank value.
- [x] Show the limit, remaining amount, at-limit status, or amount over budget beside the existing monthly spending total.
- [x] Enforce active Membership, Owner-only writes, and revision checks. Preserve the draft after a failed save and confirm before discarding changes.
- [x] Verify API access and concurrent saves, and check the English and Arabic Home and editor at mobile and desktop sizes.

## Comments

Implemented in `9916d6a`, reviewed and updated in `3f9f8aa`. [Learning note](../../../docs/tickets/monthly-budgets/01-set-and-review-an-overall-budget-limit.md)
