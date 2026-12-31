# 02: Contribute from a Wallet and see progress

[Feature spec](../spec.md)

**What to build:** Owners and Editors can earmark funds from one or more Wallets for a goal. Members see the saved amount, contribution history, and which Wallets hold the earmarks.

**Blocked by:** 01 — Create and edit a Savings Goal

**Status:** ready-for-agent

- [ ] Let a member choose an active Wallet in the same Workspace and currency as the active goal. Show how much each Wallet can contribute after subtracting earmarks for all goals. Use exact positive amounts.
- [ ] With $500 in a Wallet and $350 already earmarked across goals, accept up to $150 in contributions. Reject amounts above capacity and recheck eligibility and capacity at save time. Test concurrent contributions that would jointly exceed capacity, plus a retry after an uncertain save.
- [ ] Use the save time as the recording time and show contribution amount, historical Wallet identity and name, Recorder, and time using the Beirut calendar convention. Derive progress from recorded amounts, allow contributions above target, and display **Reached** when progress meets or exceeds target. Reflect edits to the target in that status.
- [ ] Lock the goal currency after its first recorded contribution. Enforce Owner and Editor write access and allow Viewers to read progress and history.
- [ ] Keep Wallet Balances, All Transactions, Income, Expenses, Monthly Budgets, and Net Cash Flow unchanged by contributions. Savings Category expenses retain their usual reporting behavior.
- [ ] Block Wallet archive and permanent deletion while it has outstanding earmarks, explain the conflict in Wallet management, and retain existing Wallet eligibility rules. Revalidate at the write boundary so Wallet retirement cannot race a contribution into a retired or deleted Wallet.
- [ ] Verify exact USD and LBP funding, multiple Wallets, capacity, mismatched currency, role and Workspace restrictions, and Wallet retirement races through the authenticated Worker API harness. Walk through contribution, progress, and localized feedback on desktop and mobile.
