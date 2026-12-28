# Ticket 11 — Review and filter all financial movements

## 1. What this ticket delivers

All Transactions shows Income, Expense Payments, Transfers, Currency Exchanges and Balance Adjustments in one ledger. Members can combine movement type and Wallet with the existing filters. A Wallet choice includes either side of Transfers and Currency Exchanges. Archived Wallets have labeled choices, and **No linked Wallet** finds older Income and Payments.

Implementation commit `ecbc661` and review fixes in `05c79de`. [Ticket 11](../../../.scratch/wallets-and-balances/issues/11-review-and-filter-all-financial-movements.md) · [Feature spec](../../../.scratch/wallets-and-balances/spec.md)

## 2. How the pieces connect

| File | Responsibility |
| --- | --- |
| `server/workspace-transactions.ts` | Applies Workspace and Wallet filtering, verifies Membership in the read snapshot, orders the matching records and returns one page with totals for the complete match set. |
| `src/HistoryFilters.tsx` | Adds localized Wallet and movement-type choices to the All Transactions controls. |
| `src/useTransactionHistory.ts` | Adapts the shared ledger response for both All Transactions and a Wallet's own history. |
| `src/HistoryLedger.tsx` | Renders the same source records in the desktop ledger and compact Wallet history. The Wallet view shows the signed leg in its original currency. |
| `src/WalletsScreen.tsx` | Loads Opening Balance information and its Corrections independently of the paginated movement list. |

## 3. Why the two totals can differ

An exchange of 20 USD for 1,790,000 LBP appears once in All Transactions. The USD Wallet shows −20 USD and the LBP Wallet shows +1,790,000 LBP. Filtering by either Wallet finds the same exchange identity.

A separate USD 2 fee entered as an Expense increases recorded spending by USD 2. An Income entry included in a Wallet's Opening Balance still counts in Income for its effective month, with zero Wallet impact. The ledger orders by effective date, creation time and type-qualified identity. Summary calculations cover every matching record, including pages the member has yet to load. [ADR 0006 — Shared Transaction read model](../../adr/0006-share-transaction-read-model.md) · [ADR 0009 — Wallet Movements and cash flow](../../adr/0009-distinguish-wallet-movements-from-cash-flow.md)

## 4. Review and verification

Review found that returning from a movement could reopen a Wallet history at page one, and Escape from a nested delete confirmation could dismiss the Wallet details. The Wallet history stays mounted during source navigation, and the parent dialog handles its own cancel events. The Wallet exchange amounts reuse the same leg calculations as the balances.

Focused Worker/D1 checks covered mixed movement types, date ordering, filtering, original amounts, pagination, archived and historical associations, Workspace isolation, stale access and updated totals after Corrections and deletion.

Type checking and the production build passed.

English desktop and Arabic mobile walkthroughs covered Wallet setup and archiving, the five movement types, filter combinations, returning from a detail on page two, canceling a nested deletion, signed Currency Exchange legs and Viewer access. The rendered filter bar, ledger and compact Wallet history were checked against the Lovable reference surfaces.

In the follow-up, the ledger's Status filter was removed and the desktop table columns were aligned in English and Arabic. The Expense form dropped the speech and text suggestion panel. Both entry forms treat new movements on the Opening Date as occurring after the opening count. Corrections keep saved historical inclusion when the Wallet, currency and date stay the same.

## 5. Quiz

1. Why can a Wallet-filtered ledger show a Currency Exchange with no change to Net Cash Flow?
2. If a filter matches 29 transactions and the first page loads 25, how many records does the summary use?
3. What happens to Wallet history when you open a movement on page two and return?

### Answers

1. The exchange changes the two Wallet Balances. Its amounts are excluded from Income and spending.
2. All 29 matching records are considered. The financial totals include only eligible Income and Payments from that set.
3. The dialog reopens with the loaded page still available. A successful Correction or deletion refreshes the history.
