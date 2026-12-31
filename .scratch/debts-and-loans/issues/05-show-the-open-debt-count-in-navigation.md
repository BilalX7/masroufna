# 05: Show the open Debt count in navigation

[Feature spec](../spec.md)

**What to build:** Show a red count beside **Debts** as a reminder of how many open Debts the current Workspace has.

**Blocked by:** 02 — Record repayments and see what's left (implemented).

**Status:** ready-for-agent

- [ ] Count each Debt with a positive Remaining Debt Balance once across **We owe** and **Owed to us**. Include both directions regardless of the selected view. Exclude settled Debts and hide the badge at zero.
- [ ] Show the count beside **Debts** in the desktop sidebar and beside **Debts** inside the mobile **More** menu. Show the count on **More** itself while that menu is closed.
- [ ] Make the badge available to all active Workspace members, including Viewers. Keep the count scoped to the current Workspace and update it when Debt activity changes it, including when a Debt settles or reopens. Include deletion when that action is available.
- [ ] Verify that two open Debts in opposite directions and one settled Debt display a count of two. Check that settling or reopening a Debt updates the count and that removing the last open Debt hides it.
- [ ] Walk through the badge in English and Arabic on desktop and mobile. Use the shared semantic red styling and give assistive technology a localized description of what the count means.
