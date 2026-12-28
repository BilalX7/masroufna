# 09: Reconcile Wallet Balances

[Feature spec](../spec.md)

**What to build:** Owners and Editors can count the money they hold in a Wallet today and record a reasoned Balance Adjustment that reconciles the tracked balance with the count, with a traceable history of the difference.

**Blocked by:** 07 — Transfer money between Wallets.
**Status:** ready-for-agent

Complete and reviewed.

## Acceptance Criteria

- [x] Provide a Balance Adjustment action for an eligible active Wallet. Show today's computed Wallet Balance, accept the actual amount counted and a required reason, and preview the resulting signed difference in the Wallet's original currency.
- [x] Record the Adjustment on today's Beirut date with stable identity, original Recorder, prior tracked balance, counted amount, signed fixed difference and reason. For example, $480 counted against $500 tracked saves a −$20 Adjustment. Reject a zero-difference Adjustment and explain that the count already reconciles.
- [x] If the Wallet Balance changes between the preview and save, refresh the current balance and require review of the revised difference. Preserve the draft and apply the shared warning, error, revalidation and retry behavior.
- [x] A saved Adjustment contributes its fixed signed amount to the current Wallet Balance. Later Corrections or newly discovered earlier Income and Payments do not recalculate the saved difference. For example, later recording a missing $20 Expense also deducts $20 until the member explicitly corrects or deletes the earlier Adjustment.
- [x] Show the Adjustment once in All Transactions and in its Wallet history, with its signed amount, reason, counted amount and date available in details. Exclude its impact from Income, spending, Net Cash Flow and Category reporting.
- [x] Allow Owners and Editors to correct and permanently delete an Adjustment with the established history, revision, confirmation and negative-balance safeguards. Enforce current Membership, Workspace scope and Wallet validity; all active members can review the history.
- [x] Verify positive and negative adjustments, zero difference, mandatory reason, current-date behavior, stale previews, later historical changes, corrections, confirmed deletion, role access, retry and cash-flow exclusion through integration tests and localized desktop/mobile walkthroughs. Run tests, type checking and build.

## Comments

Implemented in `8bff531` and reviewed in `0fb01c1`. All 119 tests, type checking, the production build, and English desktop and Arabic mobile walkthroughs passed. Migration 0027 was applied to local D1. [Learning note](../../../docs/tickets/wallets-and-balances/09-reconcile-wallet-balances.md)
