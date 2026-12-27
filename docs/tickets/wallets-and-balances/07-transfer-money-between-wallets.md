# Ticket 07 — Transfer money between Wallets

## 1. What this ticket delivers

Owners and Editors can move money between two Wallets in the same currency, review both projected balances, and confirm a change that causes or worsens a negative balance. The same Transfer appears once in All Transactions and in both Wallet histories with opposite signs. Members can review the details, and Owners and Editors can correct or permanently delete the Transfer.

The implementation is in `fd0f63d`, with review fixes in `d7574ba`. [Ticket 07](../../../.scratch/wallets-and-balances/issues/07-transfer-money-between-wallets.md) · [Feature spec](../../../.scratch/wallets-and-balances/spec.md)

## 2. Files changed

| Area | What changed |
| --- | --- |
| Database | `0025-wallet-transfers.sql` stores one Transfer, its Corrections, and an opaque submission ID that prevents a delayed retry after deletion. |
| Worker | `workspace-transfers.ts` checks both Wallets, workspaces, dates, roles, and revisions. `wallet-balances.ts` calculates signed effects from the current records and guards the reviewed balances at write time. |
| History | `workspace-transactions.ts` adds one Transfer row to the shared ledger. `workspace-wallets.ts` exposes the record in both Wallets and keeps previous Wallet references available to the currency-change check. |
| Browser | `TransferForm.tsx` previews balances and handles save recovery. `TransferScreen.tsx` shows details, Correction history, and permanent Delete. |

## 3. How the pieces connect

A $20.25 Transfer from Bank to Cash lowers Bank by $20.25 and raises Cash by $20.25. Neither native totals nor Net Cash Flow change. A $2 fee paid from Bank is a separate Expense and lowers both Bank and recorded Net Cash Flow by $2. If a correction changes the destination, the Worker releases the old effects and applies the new ones in the same operation. [ADR 0009](../../adr/0009-distinguish-wallet-movements-from-cash-flow.md) · [ADR 0012](../../adr/0012-derive-wallet-balances-from-authoritative-movements.md)

## 4. Decisions made

- A Transfer dated on the later of the two Opening Dates requires confirmation that the money moved after both opening counts.
- Corrections retain the prior association, amount, date, Note, editor, and time. Current Wallet names are resolved from their stable IDs.
- The Transfer and its submission ID are written together. The ID alone survives deletion and prevents a retry from recreating a deleted financial record.
- The report counts Transfers as ledger entries and calculates Income, spending, and Net Cash Flow from their established source records.

## 5. Verification

Six focused Worker/D1 checks passed. They covered both currencies, exact signed impacts, date and pair validation, Workspace and role restrictions, duplicate and late submissions, fee Expenses, Correction history, and renewed negative-balance warnings. Type checking and the production build passed, with the existing client chunk-size warning. The full suite was skipped at the user’s request.

The browser walkthrough covered entry, Correction, both Wallet histories, All Transactions, negative-balance cancellation and confirmation, deletion, and Viewer access. It recovered a saved Transfer after losing the response and verified that a stale amount Correction kept the other member’s updated destination. Rendered forms and ledgers were compared with the approved Lovable reference at 1440 px in English and 360 px in Arabic.

## 6. Review

The reviews found that a delayed retry could recreate a deleted Transfer and that a stale Correction could restore Wallet selections another member had changed. A consumed submission ID now blocks late replay. Correction review shows the current record, merges untouched fields, and asks for amount review when the denomination changes. A month with only Transfers explicitly shows that no Income or spending was recorded.

## 7. Quiz

1. Why is a Transfer stored once even though it shows in two Wallets?
2. What happens to the source Wallet and Net Cash Flow when a fee is recorded?
3. Why is a submission ID retained after the Transfer is deleted?

### Answers

1. One record supplies both opposite signed effects and can be corrected or deleted atomically.
2. The paying Wallet and Net Cash Flow are reduced by the separate Expense Payment.
3. A delayed duplicate submission cannot recreate the Transfer or reapply its balance effects.
