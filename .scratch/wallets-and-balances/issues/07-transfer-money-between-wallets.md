# 07: Transfer money between Wallets

[Feature spec](../spec.md)

**What to build:** Owners and Editors can move money between two Wallets of the same currency, review the Transfer in financial history, and correct or delete it while both Wallet Balances reflect the current record.

**Blocked by:** 04 — Record and correct Wallet-linked Expenses.
**Status:** ready-for-agent

Complete and reviewed.

## Acceptance Criteria

- [x] Provide a Transfer entry action from Wallets for Owners and Editors. Select two distinct active Wallets in the same currency and Workspace, enter a positive original amount, date and optional Note, and show the outgoing and incoming effects before saving.
- [x] A Transfer occurs after both Wallets begin tracking and today or earlier. For an event on either Opening Date, ensure that the movement occurred after the applicable opening counts. Reject invalid pairs, currencies, dates and amounts at the server boundary.
- [x] Preserve one stable Transfer identity, its source and destination, amount, effective date, original Recorder and Note. Deduct the original amount from the source and add the same amount to the destination in the same operation. The native currency totals and cash-flow figures remain consistent.
- [x] Display one Transfer entry in All Transactions with both Wallets, and show the same record in both Wallet histories with their respective signed amounts. Extend the shared Transaction contract incrementally for the internal movement; preserve Income, spending, monthly Net Cash Flow and Category calculations, including for a month containing only Transfers.
- [x] Allow Owners and Editors to correct the Transfer using the current source record, with prior source, destination, amount, date and other changed values in Correction history. Confirm permanent deletion and reverse both current impacts. Apply existing revision, retry and shared negative-balance confirmation safeguards.
- [x] Make clear how to record a service fee as a separate Expense from its paying Wallet. The fee affects spending while the same-currency Transfer amount moves between Wallets.
- [x] Restrict creation, Correction and deletion to eligible members of the owning Workspace. All active members, including Viewers, can review Transfer details and histories. Handle stale selections, cancelled warnings, uncertain writes and concurrent operations consistently.
- [x] Verify both currencies, same-currency transfer invariants, dated eligibility, fee Expense, history identity, exact balance impacts, corrections, deletions, warnings, permissions and cash-flow exclusion through integration tests and normal localized desktop/mobile UI flows. Run tests, type checking and build.

## Comments

Implemented in `fd0f63d` with review fixes in `d7574ba`. Six focused Worker/D1 checks, type checking, the production build, and English desktop and Arabic mobile walkthroughs passed. The full suite was skipped at the user's request. [Learning note](../../../docs/tickets/wallets-and-balances/07-transfer-money-between-wallets.md)
