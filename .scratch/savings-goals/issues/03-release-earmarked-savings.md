# 03: Release earmarked savings

[Feature spec](../spec.md)

**What to build:** Owners and Editors can free part or all of a goal's earmark in a Wallet. Members can review the release and see the updated progress and Wallet capacity.

**Blocked by:** 02 — Contribute from a Wallet and see progress

**Status:** ready-for-agent

- [ ] Select a goal and a Wallet that holds its earmark. Accept an exact positive release up to that goal's current earmark in the selected Wallet. Reject a release from another goal or above the available earmark.
- [ ] Apply the release when saved. Show the amount, Wallet, Recorder, and Beirut recording time alongside contributions. Progress reflects effective contributions less releases. A release can move a goal below **Reached** and frees capacity for a future contribution.
- [ ] Verify that a Transfer alone leaves the original earmark in place. To move earmarked savings, release the amount in the source Wallet, record the Transfer, and contribute from the destination Wallet.
- [ ] After the earmark reaches zero, allow Wallet archive or deletion when existing Wallet rules permit it. Keep that Wallet's identity and name readable in contribution and release history after archive or eligible deletion.
- [ ] Require active Owner or Editor access for releases and allow Viewers to read them. Reject stale or competing writes that would over-release, make retries safe, and keep Wallet Balances, All Transactions, and financial reports unchanged by releases.
- [ ] Verify partial and full releases, competing writes, changed progress and capacity, later Wallet retirement, and the release, Transfer, and contribution flow through normal entry points. Check shared feedback and the history view in English and Arabic.
