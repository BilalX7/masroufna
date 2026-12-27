# Ticket 04 — Record and correct Wallet-linked Expenses

## 1. What this ticket delivers

An Owner can activate tracking with the Wallets and counted Opening Balances prepared in the setup draft. Owners and Editors can then record Income and Expense Payments in currency-matching Wallets and review their native balance effects. Earlier and already-counted Payments remain in spending reports. Owners, Editors and Viewers can review Wallet-linked Payments from Wallet details or the existing ledgers.

The ticket starts at `7642f88`, with implementation in `2213b3e` and review fixes in `4730433`. [Ticket 04](../../../.scratch/wallets-and-balances/issues/04-record-and-correct-wallet-linked-expenses.md) · [Feature spec](../../../.scratch/wallets-and-balances/spec.md)

## 2. Files changed

| Area | What changed |
| --- | --- |
| Database | `0022-wallet-activation.sql` records the accepted setup submission. `0023-payment-wallets.sql` adds a nullable Wallet link and Opening Balance inclusion flag to Payment. |
| Worker | `workspace-wallets.ts` writes activation and Opening Balances in one D1 batch. `household-expenses.ts` uses the shared Wallet review in record, Correction and Delete. `wallet-balances.ts` derives exact balances from Income and applicable Payments. |
| Browser | `WalletsScreen.tsx` confirms setup and shows Payment history. `ExpenseForm.tsx` reuses Wallet selection and projected-balance warnings while preserving quick entry, Payer and Category controls. `HistoryLedger.tsx` shows signed Wallet effects beside existing financial amounts. |
| Tests | `household-expenses.test.ts` checks activation replay, preserved legacy data, native currency deductions, cross-currency Corrections and refreshed negative-balance confirmation. |

## 3. How the pieces connect

An Owner activates a USD Wallet with $100. A $120 Payment after the opening count projects a balance of −$20. The Worker returns the projected balance and waits for explicit confirmation. If $5 of spending lands first, the reviewed result becomes −$25. The original confirmation cannot approve that changed result.

The successful save keeps the Expense ID and the Payment ID distinct. A Correction to 89,500 LBP in an LBP Wallet releases the USD deduction and applies the LBP deduction together, preserving the prior values in Correction history. The confirmed Payment Rate still determines the spending equivalent. [Expense operations](../../../server/household-expenses.ts) · [Balance review](../../../server/wallet-balances.ts) · [ADR 0003](../../adr/0003-store-expenses-and-payments-separately.md) · [ADR 0012](../../adr/0012-derive-wallet-balances-from-authoritative-movements.md)

## 4. Decisions made

- **Atomic setup.** The Worker accepts one validated draft per Workspace and records the identity of the accepted submission. **Inferred:** this lets a repeated delivery return the activated Wallets while protecting against concurrent setup requests and changed payloads.
- **Historical cutoff.** The Opening Date and same-day inclusion choice determine the Wallet effect. Earlier unlinked Payments retain their original IDs, amounts and financial history. An unchanged future-dated legacy Payment can be corrected without assigning it to a Wallet. New or changed dates are validated against Beirut today. [ADR 0008](../../adr/0008-start-wallet-tracking-with-opening-balances.md)
- **Derived balances.** The shared projection applies signed native amounts and excludes Historical and Voided Payments. Expense spending still uses the confirmed rate and original reporting rules. [ADR 0011](../../adr/0011-separate-wallet-valuation-from-confirmed-transaction-rates.md)

## 5. Tests and their limits

The focused Worker/D1 tests passed for activation and replay, role restrictions, legacy migration, cross-currency Correction, negative review, deletion, and concurrent balance changes. The former Income negative-balance fixture now uses an actual linked Expense Payment. TypeScript and the production build passed, with the existing client chunk-size warning. The user requested focused testing, so verification covered the main affected tests.

The local browser walkthrough activated a prepared setup and exercised USD and LBP entry, the real negative-balance warning, Correction, Wallet history and Income in English and Arabic on desktop and mobile. The disposable Workspace used the normal activation path. Rendered dialogs and ledger controls were compared with the Lovable reference.

## 6. Review

**Standards.** The review found that an activation conflict could discard a prepared draft, and that the form and Worker duplicated the legacy Payment-date rule. The fixes retain the draft, show the activation outcome, and share the validation predicate.

**Spec.** The review found the draft issue and missing signed effects in the Expenses and All Transactions ledgers. The ledgers now show a deduction for applicable Payments and zero for historical or voided effects.

## 7. What this changes for later work

Wallet lifecycle checks need to account for Payment Wallet references and previous assignments in Correction history. Transfers, Currency Exchanges and Balance Adjustments can extend the authoritative balance calculation and reuse the signed projection and negative-balance warning.

## 8. Quiz

1. Which record owns a Wallet link when recording an Expense?
2. Does an earlier linked Payment affect Wallet Balance or spending?
3. What happens if the reviewed Wallet Balance changes before a negative Payment is committed?

### Answers

1. The Payment owns the Wallet link. The Expense retains its independent identity.
2. It contributes to spending in its Payment month and has zero Wallet impact.
3. The Worker recalculates from current movements. A changed negative projection requires fresh confirmation, and a write racing the reviewed state fails its guard.
