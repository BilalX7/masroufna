# Ticket 06 — Review current balances on Home

## 1. What this ticket delivers

Home shows the Workspace’s current USD and LBP Wallet Balances and its Estimated Wallet Value at the displayed Workspace Exchange Rate. Members can open Wallets from the card and return to the same reporting month. Before activation, Owners can open setup, and Editors and Viewers see who can activate tracking.

The implementation is in `f5710ef`, with review fixes in `75e423b`. [Ticket 06](../../../.scratch/wallets-and-balances/issues/06-review-current-balances-on-home.md) · [Feature spec](../../../.scratch/wallets-and-balances/spec.md)

## 2. Files changed

| Area | What changed |
| --- | --- |
| Home | `HomeWalletBalances.tsx` reads the Wallet overview and displays the totals, rate, role-specific setup state, and retry. |
| Dashboard | `MonthlyDashboard.tsx` updates the cash-flow and Expense sections on month changes while keeping the Wallet summary mounted. |
| App and API | `App.tsx` retains the reporting month during navigation and remounts Home for a changed membership. The Wallet and Transaction forms signal confirmed changes to the mounted Home summary. |

## 3. How the pieces connect

Suppose the Workspace has −20 USD and two Wallets holding 300 LBP each. At 90,000 LBP per USD, Home and Wallets both show an Estimated Wallet Value of −19.99 USD. The server adds the native amounts before rounding the USD estimate. When the Owner changes the reference rate to 200,000, the estimate becomes −20.00 USD while the native balances and historical reports keep their original values. [ADR 0011](../../adr/0011-separate-wallet-valuation-from-confirmed-transaction-rates.md) · [ADR 0012](../../adr/0012-derive-wallet-balances-from-authoritative-movements.md)

## 4. Decisions made

- The Wallet summary uses the same Worker response as Wallets. Home does no independent conversion.
- An in-flight Wallet request is canceled when Home leaves the screen or starts a replacement read. Monthly sections have their own requests and progress states.
- The summary sits between the monthly cash-flow cards and the Expense breakdown. **Inferred:** that keeps the spending hero first and puts the current-money figure near the other financial summaries.

## 5. Verification

Four focused Worker/D1 checks passed for Wallet creation totals, linked Payments, Opening Balance Corrections, and Workspace Exchange Rate changes. Type checking and the production build passed. The build reported the existing client chunk-size warning. The full suite was skipped at the user’s request.

The browser walkthrough checked Owner setup, Viewer and Editor access, zero and mixed-currency balances, a negative estimate, the Wallets page comparison, rate changes, and return to a previously selected month. It also checked a Wallet request failure and retry while monthly cash flow remained visible, inline Wallet creation, and the recovery of committed Wallet and Expense saves after losing their responses. Rendered cards were compared with the approved Lovable dashboard references at 1440 px in English and 360 px in Arabic.

## 6. Review

The standards review found a prototype color token that production did not define and an exchange-rate label that could hide the rate from assistive technology. The summary now uses the production sage token and exposes the localized rate label alongside the value. The spec review found that the save-recovery dialog could confirm a record while Home stayed mounted with its old balance. Home now refreshes when either recovery flow finds the record.

## 7. What this changes for later work

As Wallets gain new movement types, the Home card receives their balance effects through the same Wallet overview.

## 8. Quiz

1. Which figure changes when you switch the reporting month?
2. Where is the Estimated Wallet Value calculated?
3. What revalidates the Home card when you add a Wallet inside an Expense draft?

### Answers

1. The monthly Income, spending, and Net Cash Flow reflect the selected period. The current Wallet figures stay tied to today’s data.
2. The Worker calculates it for the Wallet overview and exposes the rate it used.
3. Successful Wallet creation signals Home to reload the overview independently.
