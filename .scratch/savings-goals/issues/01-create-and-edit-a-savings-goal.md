# 01: Create and edit a Savings Goal

[Feature spec](../spec.md)

**What to build:** Owners and Editors can create and edit shared Savings Goals from desktop and mobile. Workspace members can review goals even before Wallet tracking is active.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Add Goals to desktop navigation and the approved mobile tab. On mobile, place Wallets in **More**. Keep Wallets available from Home and desktop navigation.
- [ ] Create a goal with a name, an exact positive USD or LBP target, and an optional calendar deadline. Display its currency, target, deadline when present, and zero progress before its first contribution. A passed deadline leaves the goal open.
- [ ] Allow authorized members to edit the name, target, deadline, and currency before any contribution. Ticket 02 adds the first-contribution currency lock.
- [ ] Allow creation when tracking is inactive or no eligible Wallet exists. Explain that funding needs an active Wallet in the goal currency and give Owners a route to Wallet setup or management.
- [ ] Enforce active Membership and Workspace isolation on reads and writes. Owners and Editors can create and edit. Viewers can read.
- [ ] Verify creation, edits, invalid amounts, optional deadlines, permissions, and Workspace isolation through the authenticated Worker API harness. Check navigation, forms, empty states, and shared feedback in English and Arabic on desktop and mobile.
