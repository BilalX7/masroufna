# Ticket 05 — Manage Wallet details and defaults

## 1. What this ticket delivers

The Owner can add Wallets after activation, rename them, change their type, and set or clear the Default Wallet for each currency. An unused Wallet can change currency after the Owner reviews the Opening Balance in that currency. Opening Balance Corrections require a reason and record who made the change, when, and the amounts before and after. Editors and Viewers can review the Correction history.

The implementation is in `5b8c8af`, with review fixes in `3a1b59d`. [Ticket 05](../../../.scratch/wallets-and-balances/issues/05-manage-wallet-details-and-defaults.md) · [Feature spec](../../../.scratch/wallets-and-balances/spec.md)

## 2. Files changed

| Area | What changed |
| --- | --- |
| Database | `0024-wallet-edits.sql` adds Wallet revisions, creation receipts, edit history, and indexes for historical Wallet references. |
| Worker | `workspace-wallets.ts` validates and applies each edit in one D1 batch. A default change clears the displaced Wallet’s default and advances its revision. |
| Browser | `WalletForm.tsx` handles currency review and negative-balance confirmation. `WalletsScreen.tsx` refreshes the overview and shows Opening Balance Corrections. |
| Tests | `household-expenses.test.ts` covers Owner permissions, separate currency defaults, creation and edit retries, historical references, and accounting after an Opening Balance Correction. |

## 3. How the pieces connect

After an $80 Payment from a Wallet opened with $100, its balance is $20. Correcting its Opening Balance to $50 projects a balance of −$30. The Owner supplies a reason and reviews the negative balance. If another $5 Payment arrives before confirmation, the Owner must review the new result of −$35. The Opening Balance history shows the original $100, the corrected $50, and the reason. Monthly spending still reflects the Payments at their confirmed rates. [ADR 0008](../../adr/0008-start-wallet-tracking-with-opening-balances.md) · [ADR 0012](../../adr/0012-derive-wallet-balances-from-authoritative-movements.md)

## 4. Decisions made

- Default replacement and the Wallet edit share a D1 batch. The edit checks the reviewed revision and current references before the batch can update either Wallet.
- Historical links retain Wallet IDs. Transaction Correction views resolve those IDs to current names and preserve the original historical inclusion flags.
- Currency changes retain an Opening Balance history entry even when the numeric amount stays the same. **Inferred:** the denomination is part of the value being reviewed.
- Creation retries compare against the accepted input. The Worker returns the Wallet’s current state on a successful replay.

## 5. Verification

Five focused Worker/D1 checks passed, including Wallet creation, details, currency restrictions, Opening Balance Corrections, and Income and Expense linkage. Type checking and the production build passed. The build reported the existing client chunk-size warning. The full suite was skipped at the user’s request.

The browser walkthrough checked the default in both entry forms, explicit Wallet selection, negative-balance confirmation, and Viewer access to Correction history at 1440 px in English and 360 px in Arabic. The desktop walkthrough also checked that a stale USD draft retained its amount and required a new currency review after a concurrent change to LBP. The rendered forms and cards were compared with the approved Lovable screenshots.

## 6. Review

The reviews found that a stale draft could adopt a different currency while keeping the amount, and that changes to a created Wallet could invalidate a legitimate retry. The form now keeps amounts and default choices tied to their draft currency. The Worker replays creation from the accepted input. Historical-reference checks now use indexes in Wallet management, and the overview refreshes from the Worker after a save.

## 7. What this changes for later work

New Wallet movement types will need to participate in the currency-change reference check and balance confirmation. Future lifecycle actions should update the affected Wallet revisions and preserve the opening history for archived Wallets.

## 8. Quiz

1. Why can a Wallet with no current linked Payment still have a fixed currency?
2. Why does replacing a Default Wallet advance two revisions?
3. Where is an Opening Balance Correction reflected?

### Answers

1. A previous assignment in an Income or Expense Correction can still reference it.
2. Both Wallets change. A form opened before the change has stale default information.
3. It changes the current Wallet Balance and retains a Correction entry. Income and spending keep their recorded amounts and rates.
