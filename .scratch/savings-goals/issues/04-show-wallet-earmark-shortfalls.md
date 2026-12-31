# 04: See when a Wallet cannot cover its earmarks

[Feature spec](../spec.md)

**What to build:** Members can keep recording actual Wallet activity and see when a shared Wallet can no longer cover its Savings Goals.

**Blocked by:** 02 — Contribute from a Wallet and see progress

**Status:** ready-for-agent

- [ ] With $500 in a Wallet and $350 earmarked across two goals, record a $200 purchase. The Wallet shows $300, both goals retain their recorded earmarks, and each affected goal shows the same $50 shortfall naming the Wallet.
- [ ] Calculate the warning at the Wallet level. Identify each affected Wallet separately where a goal uses several Wallets. Leave the choice of which earmarks to adjust to the household.
- [ ] Preserve existing Wallet activity rules and negative-balance confirmation where applicable. Real spending, Transfers, Balance Adjustments, and changes to recorded Wallet activity can create a shortfall. An unrelated goal receives no warning.
- [ ] Refresh the warning as Wallet coverage or earmarks change. Verify that replenishing the Wallet removes the warning once it covers the earmarks again.
- [ ] Verify through the authenticated Worker API that activity remains recordable, the goal amounts stay intact, and warnings reflect Workspace-scoped Wallet data. Review the warning with Viewer access and in English and Arabic on desktop and mobile.
