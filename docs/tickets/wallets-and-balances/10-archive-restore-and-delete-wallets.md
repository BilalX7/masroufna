# Ticket 10 — Archive, restore and delete Wallets

## 1. What this ticket delivers

An Owner can archive a zero-balance Wallet, choose a replacement for a Default Wallet when one is available, restore an Archived Wallet, or confirm permanent deletion of an unused Wallet. Members can open an Archived Wallet and review its Opening Balance and movement history. Restored Wallets return to the active catalog.

Implementation commit `e49d827` and review fixes in `efda199`. [Ticket 10](../../../.scratch/wallets-and-balances/issues/10-archive-restore-and-delete-wallets.md) · [Feature spec](../../../.scratch/wallets-and-balances/spec.md)

## 2. How the pieces connect

| File | Responsibility |
| --- | --- |
| `src/WalletLifecycleActions.tsx` | Shows eligible actions, collects a replacement default, and uses the shared warning, success and recovery dialogs. |
| `server/workspace-wallets.ts` | Checks Owner access, the reviewed Wallet revision, exact balance inputs, replacement eligibility and financial references. Writes each lifecycle operation and its receipt in one D1 batch. |
| `server/wallet-balances.ts` | Restores an Archived Wallet in the same operation that corrects or deletes a linked movement and gives that Wallet a nonzero balance. |
| `db/migrations/0028-wallet-lifecycle.sql` | Stores submission receipts so the same reviewed action can be acknowledged again after a lost response. |

## 3. Archive, restore and permanent deletion

A $0 Cash Wallet can be archived even if it has financial history. Its stable ID keeps that history readable. If the Wallet was the USD default and another active USD Wallet exists, the Owner picks its replacement. Both default changes commit together.

If an Editor deletes the Payment that brought an Archived Wallet down to $0, the Wallet returns to the active list with the resulting balance. The Editor sees a restoration message and the existing Default Wallet stays assigned. Revisions also advance on automatic restoration so a previously reviewed management action cannot apply to the restored Wallet. [ADR 0012 — Derived Wallet Balances](../../adr/0012-derive-wallet-balances-from-authoritative-movements.md)

An unused Wallet with a $500 Opening Balance can be deleted after confirmation. Its balance leaves the current totals. A reference from a Historical Transaction, legacy Voided Payment or saved Correction makes the Wallet ineligible for deletion. [ADR 0008 — Opening Balances](../../adr/0008-start-wallet-tracking-with-opening-balances.md)

In the follow-up, the Owner can review and delete a Wallet together with its currently linked transactions. A transaction moved to another Wallet by a Correction stays in the ledger, and the previous value retains the deleted Wallet's name. The confirmation shows the affected transactions by type and the resulting balances of other Wallets.

The lifecycle receipt prevents a delayed retry from reapplying an already completed action. The same receipt also lets creation recognize that the Wallet it once created has since been deleted. Keeping only the operation identifiers and reviewed input makes that check possible (inferred).

Review added a receipt lookup for uncertain saves. If the receipt confirms the requested outcome and the Wallet still reflects it, the app can confirm success. Otherwise the app presents the current Wallet status. An unconfirmed request can be retried with the same submission key after that check if its reviewed revision is still current. Referenced Wallets explain the deletion restriction in both sections.

## 4. Verification

Focused Worker/D1 tests covered default handoff, archive eligibility, legacy and retained references, late retries and concurrent changes. They also covered automatic restoration after changes to Income, Payments, Transfers, Currency Exchanges and Balance Adjustments. English desktop and Arabic mobile walkthroughs exercised warnings, lost-response recovery, permanent deletion, restoration and read-only archived history. The screens were checked against the approved Lovable layout and feedback patterns.

Type checking and the production build passed. Migration 0028 was applied to the existing local D1 database.

## 5. Quiz

1. When does the Owner need to choose a replacement default?
2. Which Wallet can be deleted, one with an unreferenced $500 Opening Balance or one with a $0 balance and an old Payment reference?
3. What happens if a Correction gives an Archived Wallet a nonzero balance?

### Answers

1. When archiving a Default Wallet while another active Wallet in that currency exists.
2. The unused $500 Wallet is eligible. The Payment reference blocks deletion of the $0 Wallet.
3. The Wallet is restored in the same operation and the member is notified.
