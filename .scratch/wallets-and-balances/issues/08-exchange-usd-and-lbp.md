# 08: Exchange USD and LBP

[Feature spec](../spec.md)

**What to build:** Owners and Editors can record Currency Exchanges between USD and LBP Wallets using the actual amounts given and received, then review, correct or delete the exchange with accurate balances in both currencies.

**Blocked by:** 07 — Transfer money between Wallets.
**Status:** ready-for-agent

Complete and reviewed.

## Acceptance Criteria

- [x] Provide a Currency Exchange action from Wallets. Select distinct active Wallets of different currencies in the same Workspace, enter the positive actual sent and received amounts, date and optional Note, and display the effective LBP-per-USD exchange rate derived from those amounts.
- [x] Support both USD-to-LBP and LBP-to-USD directions. Enforce the same opening-count date eligibility and today-or-earlier rule as Transfers. Reject same-currency pairs, invalid amounts and unavailable Wallets.
- [x] Preserve one stable Currency Exchange identity, both original amounts and currencies, source and destination Wallets, date, Recorder and Note. Deduct the sent amount and add the received amount together. For example, USD 100 sent and LBP 8,950,000 received produces the corresponding native balance changes and an effective rate of 89,500.
- [x] Use actual exchanged amounts for both Wallet effects and display the effective rate in details. Changing the Workspace Exchange Rate updates the combined Estimated Wallet Value while preserving recorded exchange amounts and rates.
- [x] Display the Currency Exchange once in All Transactions with both amounts, Wallets and effective rate, and as the corresponding signed native amount in each Wallet history. Exclude exchanges from Income, spending, Net Cash Flow and Category totals. Allow a separate fee Expense with its actual amount, currency, Category and confirmed rate.
- [x] Allow authorized Corrections and confirmed deletion, updating both affected Wallets together and retaining previous changed values and original Recorder. Reuse revision, role, Workspace, retry and negative-balance confirmation safeguards and shared feedback.
- [x] Verify both exchange directions, original amounts and effective-rate calculation, balance impacts, separate fees, opening-date and currency validation, corrections, deletion, stale selections, permissions and preserved historical cash flow at the integration-test boundary. Exercise desktop/mobile English and Arabic forms and histories, then run tests, type checking and build.

## Comments

Implemented in `b6b6a5d`, with review fixes in `68c5f12`. Four focused Worker/D1 checks, type checking, the build, and English desktop and Arabic mobile walkthroughs passed. Migration 0026 was applied to the existing local database, and the running app was verified. The full suite was skipped at the user's request. [Learning note](../../../docs/tickets/wallets-and-balances/08-exchange-usd-and-lbp.md)
