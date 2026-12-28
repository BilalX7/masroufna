# 10: Archive, restore and delete Wallets

[Feature spec](../spec.md)

**What to build:** The Owner can archive zero-balance Wallets, restore them when needed, and permanently delete unused Wallets while existing movement references and historical Corrections remain understandable and balances stay consistent.

**Blocked by:** 05 — Manage Wallet details and defaults; 08 — Exchange USD and LBP; 09 — Reconcile Wallet Balances.
**Status:** ready-for-agent

Complete and reviewed.

## Acceptance Criteria

- [x] An Owner can archive a Wallet only when its computed current balance is zero, with shared warning confirmation. Display archived Wallets in a distinct section and preserve their identities, current names, historical links, Opening Balance and Correction history. Exclude them from all new assignments.
- [x] If the archived Wallet is a Default Wallet, prompt the Owner to select a replacement when another active Wallet in that currency exists. Clear the archived default assignment when appropriate and preserve consistent default selection under concurrent changes.
- [x] An Owner can restore an archived Wallet, making it eligible for new assignments. Reports, names, Wallet details and historical references remain accurate before and after archiving or restoration.
- [x] An authorized Correction may retain its existing archived Wallet reference. If a Correction or deletion of any linked movement changes an archived Wallet's balance to a nonzero amount, restore it automatically and notify the member in the same successful operation, preserving an already assigned active default.
- [x] Allow confirmed permanent deletion when no current or retained historical financial movement reference exists, including references from Historical Transactions, legacy Voided Payments and Correction history. An unused Wallet with a nonzero Opening Balance is eligible; removing it removes that amount from current totals. Explain why referenced Wallets cannot be deleted and present eligible lifecycle actions.
- [x] Enforce archive zero-balance eligibility, default uniqueness, reference-based deletion and active assignment rules atomically against current data, including concurrent record writes and retry. Restrict lifecycle management to the Owner, with the approved automatic restoration consequence for eligible Editors' financial Corrections or deletions.
- [x] Refresh Wallet lists, totals, eligible choices, defaults and history after each successful action. Preserve tracking activation and existing draft handling when a currency has no remaining eligible Wallet.
- [x] Verify archive and restoration across all movement types, automatic restoration after historical Corrections or deletions, default replacement, deletion reference cases, negative and nonzero balances, role restrictions, concurrent writes and failure recovery. Review the localized desktop/mobile lifecycle and history experience; run automated tests, type checking and build.

## Comments

Implemented in `e49d827`, with review fixes in `efda199`. Seven focused Worker/D1 tests, type checking, the production build, and English desktop and Arabic mobile walkthroughs passed. Migration 0028 was applied to local D1. [Learning note](../../../docs/tickets/wallets-and-balances/10-archive-restore-and-delete-wallets.md)
