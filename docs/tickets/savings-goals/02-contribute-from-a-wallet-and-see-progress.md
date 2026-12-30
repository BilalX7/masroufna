# Ticket 02 — Contribute from a Wallet and see progress

## What this ticket delivers

Owners and Editors can open a goal’s **Savings activity**, choose a Wallet in its currency, and earmark an exact amount. The Wallet picker shows what each Wallet can contribute after existing earmarks. All Workspace members can review the total saved, the Wallet breakdown, and the contribution history. History keeps the Wallet ID and name recorded with the contribution, the Recorder, and the save time displayed in Beirut time.

The reviewed implementation spans `a84ce1f..02f2402`, with the feature in `7a50021` and review fixes in `02f2402`. [Ticket 02](../../../.scratch/savings-goals/issues/02-contribute-from-a-wallet-and-see-progress.md) · [Savings Goals spec](../../../.scratch/savings-goals/spec.md) · [ADR 0015](../../adr/0015-earmark-wallet-funds-for-savings-goals.md)

## How the pieces connect

| Role | Files | What to look for |
| --- | --- | --- |
| Screen and form | `src/SavingsGoalsScreen.tsx`, `src/SavingsGoalActivity.tsx` | Goal cards show the actual saved amount, a progress bar, and **Reached** when the target is met. The activity dialog shows Wallet capacity and history. |
| API and persistence | `shared/savings-goals.ts`, `server/savings-goals-http.ts`, `server/workspace-savings-contributions.ts`, `db/migrations/0039-savings-contributions.sql` | The Worker computes capacity using exact amounts and checks the reviewed currency, current Membership, Wallet state, Wallet Balance inputs, and existing earmarks in the write guard. |
| Wallet management | `server/savings-earmarks.ts`, `server/workspace-wallets.ts`, `server/workspace-wallet-deletion.ts` | Outstanding earmarks prevent archiving and deletion, including when a contribution arrives after the Owner first reviews the operation. |
| Verification | `test/household-expenses.test.ts` | Authenticated Worker requests exercise USD and LBP funding, multiple Wallets, competing contributions, retried saves, Wallet retirement races, Workspace isolation, and reporting. |

If a Wallet contains USD 500 and two goals already earmark USD 350 from it, it can contribute another USD 150. The existing balance projection provides the USD 500. The contribution write checks that the balance inputs and the existing earmarks still match what it reviewed. If a concurrent change invalidates the snapshot, the Worker reads the latest state before attempting the write again. The Wallet still holds USD 500 after the earmark. [ADR 0012](../../adr/0012-derive-wallet-balances-from-authoritative-movements.md)

## Decisions and review

- The first recorded contribution fixes the goal’s currency. A higher target can remove **Reached** while keeping all saved amounts.
- Review found that another member could change an unfunded goal’s currency while a contribution draft was open. The form now gets the current currency with Wallet capacity and sends it back with the contribution. The Worker rejects a stale currency and the user can review the updated Wallet choices with the draft amount intact.
- A contribution key survives a lost response and a reload of the browser tab. Reviewing the receipt can recover a saved contribution without recording it again.
- The earmark breakdown uses the active Wallet name so renamed Wallets stay identifiable. Each history entry retains the name recorded when it was saved.

Typechecking, the production build, and eight focused Worker integration tests passed. Browser checks covered desktop English and mobile Arabic, Wallet capacity, progress, read-only history, and recovery after a lost response. The full suite is deferred until the feature is complete. [Design handoff](../../design/DESIGN_HANDOFF.md)
