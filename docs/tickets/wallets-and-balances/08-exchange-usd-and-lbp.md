# Ticket 08 — Exchange USD and LBP

## What this ticket delivers

Owners and Editors can record USD-to-LBP and LBP-to-USD exchanges from Wallets. The form captures the actual amount sent and the actual amount received, previews the effect on both Wallets, and shows the effective rate in LBP per USD. Members can review the exchange from All Transactions or either Wallet. Owners and Editors can correct or delete it.

The implementation is in `b6b6a5d`, with review fixes in `68c5f12`. [Ticket 08](../../../.scratch/wallets-and-balances/issues/08-exchange-usd-and-lbp.md) · [Feature spec](../../../.scratch/wallets-and-balances/spec.md)

## How the pieces connect

Sending 100 USD and receiving 8,950,000 LBP reduces the USD Wallet by 100 and increases the LBP Wallet by 8,950,000. The exchange rate is 89,500 LBP per USD. The reverse direction uses the same rule of dividing the LBP amount by the USD amount.

The Worker derives the effective rate from the saved amounts. It uses the Workspace Exchange Rate separately to compute the current Estimated Wallet Value. A fee entered as its own Expense contributes to spending at its confirmed Payment Rate. [ADR 0009](../../adr/0009-distinguish-wallet-movements-from-cash-flow.md) · [ADR 0011](../../adr/0011-separate-wallet-valuation-from-confirmed-transaction-rates.md) · [ADR 0012](../../adr/0012-derive-wallet-balances-from-authoritative-movements.md)

## Implementation decisions

- Migration `0026-wallet-exchanges.sql` extends the existing storage for movements between two Wallets. Currency Exchanges have a separate API path and a distinct ledger identity. Existing Transfer rows keep their original amount on both sides.
- Exchange creation, Correction, and deletion reuse the revision and Wallet balance checks. The originating revision and the previously reviewed balances are checked again before the write.
- The request includes both currencies displayed in the form. The Worker verifies them so stale Wallet choices cannot silently reinterpret either submitted amount.
- **Inferred:** keeping the effective rate derived avoids storing a second value that could diverge after a Correction. Formatting retains precision for very small positive ratios, while balances use the exact native amounts.

## Verification

Four focused Worker/D1 tests passed, covering both exchange directions, effective rates, valuation, fee Expenses, role restrictions, stale Wallets, duplicate submissions, Correction history, negative-balance deletion, and Transfer and Payment regressions. Type checking and the production build passed. The full suite was skipped at the user's request.

Chromium walkthroughs exercised the exchange form, Correction, both Wallet histories, and All Transactions at 1440 px in English and 360 px in Arabic. The form was compared with the approved Lovable reference. The migration was applied to the existing local D1 database, and the running app loaded Arabic Home, Wallets, and the exchange ledger.

## Review

The review found that a stale currency could leave the form showing outdated Wallet choices, and that a concurrent reversal could combine amounts from opposite directions. The Worker now checks both currencies before saving. When the direction changes during a Correction, the form asks the member to choose between the complete draft and saved Wallet-and-amount pairs. The browser walkthrough covered this conflict. The amount controls also expose the selected currencies to assistive technology.

## Quiz

1. What records the amount that reaches the destination Wallet?
2. What changes when the Owner edits the Workspace Exchange Rate?
3. Where does an exchange fee appear?

### Answers

1. The exchange stores the actual amount received in that Wallet's currency.
2. The estimated value of today's Wallet Balances can change. The recorded exchange still uses its original amounts and effective rate.
3. It is a separate Expense Payment from the Wallet that paid it.
