# Ticket 09 — Reconcile Wallet Balances

## 1. What this ticket delivers

Owners and Editors can open **Reconcile balance** on an active Wallet, enter the money they counted and give a reason. The form shows the Wallet Balance for today's Beirut date and previews the signed difference. All active members can open the saved Adjustment from Wallet history or All Transactions. Owners and Editors can correct it or confirm permanent deletion.

Implementation commit `8bff531` and review fixes in `0fb01c1`. [Ticket 09](../../../.scratch/wallets-and-balances/issues/09-reconcile-wallet-balances.md) · [Feature spec](../../../.scratch/wallets-and-balances/spec.md)

## 2. How the pieces connect

| File | Responsibility |
| --- | --- |
| `src/AdjustmentForm.tsx` | Displays the count preview and preserves the draft through revalidation. Checks for the original submission if a save response is lost. |
| `server/workspace-adjustments.ts` | Checks active Membership, Wallet eligibility, the reviewed balance and Beirut date before recording. Writes a Correction and its previous values together. |
| `db/migrations/0027-wallet-adjustments.sql` | Adds separate records for Balance Adjustments, Corrections and submission identities. |
| `server/wallet-balances.ts` | Includes the signed Adjustment in the authoritative Wallet Balance and guards concurrent writes. |
| `server/workspace-transactions.ts` | Gives an Adjustment one type-qualified ledger identity and leaves the cash-flow calculation based on Income and active Payments. |

## 3. How a count becomes a movement

A $480 count against a tracked $500 records a fixed −$20 movement. If someone later records an applicable $20 Payment, the Wallet balance becomes $460. The Adjustment still shows $500 tracked, $480 counted and −$20 saved. That keeps the original discrepancy traceable. [ADR 0010 — Fixed Balance Adjustments](../../adr/0010-record-balance-adjustments-as-fixed-movements.md) · [ADR 0012 — Derived Wallet Balances](../../adr/0012-derive-wallet-balances-from-authoritative-movements.md)

A Correction edits the original count or reason against the saved prior balance. The Wallet, count date and Recorder stay attached to the original reconciliation. Keeping the baseline lets a member repair what they recorded about that count (inferred). A new physical count uses the reconciliation action again. A Correction or deletion that would cause or worsen a negative balance requires a fresh confirmation. [ADR 0004 — Correction history](../../adr/0004-preserve-values-on-correction.md)

The Wallet and All Transactions show the same Adjustment. Income, spending, Net Cash Flow and Category reporting use their existing financial sources. [ADR 0009 — Wallet Movements and cash flow](../../adr/0009-distinguish-wallet-movements-from-cash-flow.md)

## 4. Review and verification

Review found that a count matching an old preview could be rejected before the Worker checked the current balance. The Worker now handles the final zero-difference decision so even a zero preview can refresh and surface a revised difference. The review also aligned route matching between the Worker and client, applied the shared card surface to the detail view, and added coverage for Corrections to earlier Payments.

Worker/D1 tests covered stale previews, retries, Workspace scope, role access, Beirut midnight, signed native amounts, excluded cash flow, Corrections and confirmed deletion. Chromium walkthroughs covered English desktop and Arabic mobile, including draft preservation, recovery after a lost response and Viewer access to both histories. The rendered form and ledger were compared with the approved Lovable references.

All 119 tests passed on the full-suite rerun. The focused reconciliation and mixed-ledger tests also passed after the review fixes. Type checking and the production build passed. Migration 0027 was applied to the existing local D1 database.

## 5. Quiz

1. What does the server check if the entered count matches the preview?
2. What happens to the Adjustment after someone corrects an earlier Payment?
3. What does the original submission key do if the Adjustment has since been deleted?

### Answers

1. It checks the current Wallet Balance, currency and Beirut date. A still-current count that matches the tracked balance is rejected as already reconciled.
2. The Wallet Balance reflects the corrected Payment. The saved Adjustment keeps its fixed signed difference.
3. The stored submission identity prevents a late retry from recreating the deleted Adjustment.
