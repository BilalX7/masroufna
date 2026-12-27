# 05: Manage Wallet details and defaults

[Feature spec](../spec.md)

**What to build:** The Owner can manage Wallet names, types, defaults and Opening Balances, and members see the updated names, Wallet choices and balances across financial history.

**Blocked by:** 04 — Record and correct Wallet-linked Expenses.
**Status:** ready-for-agent

Complete and reviewed.

## Acceptance Criteria

- [x] The Owner can create additional Wallets and rename or change the type of existing Wallets from the Wallets page. Preserve stable identities, Opening Dates, existing associations and financial grouping; show current names consistently in Wallet selection, histories and Corrections.
- [x] Enforce unique trimmed names within the Workspace. Permit currency changes only for Wallets with no current or historical financial movement references, and require the Owner to review the Opening Balance in the corrected currency. Preserve established currency invariants for all linked records.
- [x] The Owner can assign or change the optional Default Wallet separately for USD and LBP. Both Income and Expense entry immediately use the updated default and continue to accept explicit eligible alternatives. A saved Transaction's existing Wallet remains selected when entering its Correction form.
- [x] The Owner can correct an erroneous Opening Balance with a required reason; retain the prior value, editor and time in its Correction history. Updating the Opening Balance recalculates the current Wallet Balance and totals while preserving historical Income and spending. Apply explicit confirmation when the change causes or worsens a negative balance.
- [x] Present Opening Balance Corrections and their reasons in Wallet details. Editors and Viewers can review the information within their read access; only Owners can perform the management actions.
- [x] Enforce role, Workspace, unique-name, currency reference and default constraints at the request boundary, with stale-write protection, retry safety and consistent results under concurrent changes. Preserve form drafts and use approved shared action feedback.
- [x] Verify rename, type, unused currency change, reference constraints, default changes, Opening Balance Corrections, negative confirmation, permissions, retry and reporting through integration tests and localized desktop/mobile walkthroughs. Run the established tests, type checking and build.

## Comments

Implemented in `5b8c8af` and reviewed with fixes in `3a1b59d`. Five focused Worker/D1 tests passed. The desktop English and mobile Arabic walkthroughs, type checking, and the production build passed. The full suite was skipped at the user's request. [Learning note](../../../docs/tickets/wallets-and-balances/05-manage-wallet-details-and-defaults.md)
