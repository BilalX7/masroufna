# 06: Designate the Emergency Reserve

[Feature spec](../spec.md)

**What to build:** Owners and Editors can designate one active goal as the Workspace’s Emergency Reserve. Members can see its target, earmarked amount, and backing Wallet shortfalls.

**Blocked by:** 04 — See when a Wallet cannot cover its earmarks

**Status:** ready-for-agent

- [ ] Allow Owners and Editors to designate an active USD or LBP goal, move the designation to another active goal, or clear it. Switching or clearing leaves each goal's contribution and release history intact.
- [ ] Show the designated goal and its target, recorded earmarked amount, and any backing Wallet shortfalls. A $1,000 target with $400 earmarked shows $400 in recorded progress. Display a shortfall separately when relevant.
- [ ] Enforce one designation per Workspace at save time, including competing requests. Reject ineligible goal references and changes from Viewers or other Workspaces. Viewers can read the same designation and progress.
- [ ] Verify setting, switching, clearing, concurrent assignments, and shared shortfall display through the authenticated Worker API. Review reserve labeling and shared feedback in English and Arabic.
