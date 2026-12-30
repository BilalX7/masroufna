# Ticket 04 — See when a Wallet cannot cover its earmarks

## What this ticket delivers

The Goals page and Savings activity dialog show which Wallets cannot cover their earmarks and how much each Wallet is short. Every goal with an outstanding earmark in that Wallet shows the same Wallet-level shortfall. Its recorded savings and **Reached** status still reflect contributions less releases.

The reviewed implementation spans `5bf8604..fd45cec`, with the feature in `0081174` and review fixes in `fd45cec`. [Ticket 04](../../../.scratch/savings-goals/issues/04-show-wallet-earmark-shortfalls.md) · [Savings Goals spec](../../../.scratch/savings-goals/spec.md) · [ADR 0015](../../adr/0015-earmark-wallet-funds-for-savings-goals.md)

## How the pieces connect

| Role | Files | What to look for |
| --- | --- | --- |
| Wallet coverage | `server/workspace-savings-coverage.ts`, `server/savings-earmarks.ts` | The Worker uses the existing Wallet Balance calculation and compares it with the sum of effective earmarks in exact native currency. |
| Scoped reads | `server/workspace-savings-goals.ts`, `server/workspace-savings-activity.ts` | Each read uses a batched snapshot and includes warnings only for Wallets that hold a positive earmark for the goal. |
| Bilingual warning | `src/components/SavingsShortfalls.tsx`, `src/savings-refresh.ts` | The same warning renders on cards and in the activity dialog. The views refresh on Wallet changes in the app and when the tab regains focus or becomes visible. |
| Verification | `test/household-expenses.test.ts` | Authenticated tests cover effects of Payments, Transfers, Balance Adjustments, Corrections, releases, and replenishment. They also verify Viewer access, Workspace isolation, and negative-balance confirmation. |

For example, Cash holds USD 500 and backs two goals with USD 350 in combined earmarks. A USD 200 purchase leaves USD 300 in Cash. Both goals still display their original earmarks, and each shows the same USD 50 Cash shortfall. Adding USD 50 to Cash restores coverage. Releasing USD 50 of earmarks would also restore coverage by reducing the amount Cash needs to cover. [ADR 0012](../../adr/0012-derive-wallet-balances-from-authoritative-movements.md) · [ADR 0015](../../adr/0015-earmark-wallet-funds-for-savings-goals.md)

## Decisions and review

- The warning is a read-time calculation from the Wallet Balance and current earmarks. There is no schema migration for this ticket.
- A negative Wallet Balance contributes to the amount needed to restore coverage. For example, USD 75 earmarked in a Wallet with a balance of negative USD 1 requires USD 76 to restore coverage. The write flows continue to use their existing negative-balance confirmation.
- Review aligned the page and dialog on one refresh subscription. As a Viewer, the browser check showed both USD 50 warnings in English on desktop and Arabic on mobile. Replenishing the Wallet cleared the cards and the open dialog on refresh. [Design handoff](../../design/DESIGN_HANDOFF.md)
