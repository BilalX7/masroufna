# Ticket 03 — Release earmarked savings

## What this ticket delivers

Owners and Editors can release part or all of the amount a Savings Goal has earmarked in one Wallet. Workspace members see the release alongside contributions, with its amount, recorded Wallet name, Recorder, and Beirut recording time. The goal’s progress and the Wallet’s contribution capacity reflect the release as soon as it is saved.

The reviewed implementation spans `25f531a..09c26e5`, with the feature in `175f6ab` and review fixes in `09c26e5`. [Ticket 03](../../../.scratch/savings-goals/issues/03-release-earmarked-savings.md) · [Savings Goals spec](../../../.scratch/savings-goals/spec.md) · [ADR 0015](../../adr/0015-earmark-wallet-funds-for-savings-goals.md)

## How the pieces connect

| Role | Files | What to look for |
| --- | --- | --- |
| Activity dialog and feedback | `src/SavingsGoalActivity.tsx`, `src/SavingsGoalsScreen.tsx`, `src/copy.ts` | The release form offers only Wallets with an earmark for the open goal. The list distinguishes contributions from releases in both languages. |
| API and migration | `server/savings-goals-http.ts`, `server/workspace-savings-activity.ts`, `db/migrations/0040-savings-releases.sql` | The existing contribution records keep their identity and recording details in the expanded activity table. The Worker checks the selected goal and Wallet together and can review an uncertain release by its submission key. |
| Progress and Wallet management | `server/savings-earmarks.ts`, `server/workspace-savings-goals.ts`, `server/workspace-wallets.ts`, `server/workspace-wallet-deletion.ts` | Contributions add to earmarks and releases subtract from them. Retirement checks the outstanding amount, while a Wallet’s currency still follows the existing history rule. |
| Verification | `test/household-expenses.test.ts` | Authenticated tests cover exact partial and full releases, competing saves, retries, permission checks, migration of earlier contributions, Transfers, and Wallet retirement. |

For example, a goal with USD 125 earmarked in Cash still has USD 125 earmarked there after a Transfer to Bank. To move those earmarks, release USD 125 from Cash, record the intended Transfer, then contribute USD 125 from Bank. The release only changes how much money is set aside. The Transfer changes the two Wallet Balances. [ADR 0009](../../adr/0009-distinguish-wallet-movements-from-cash-flow.md) · [ADR 0015](../../adr/0015-earmark-wallet-funds-for-savings-goals.md)

## Decisions and review

- The release write checks the exact activity snapshot for the selected goal and Wallet. If another release saves first, the Worker recalculates the available earmark before retrying.
- Review caught that a fully released Wallet could regain a currency edit even though it had savings history. Currency eligibility and retirement now use their respective history and outstanding balance checks.
- A retired Wallet’s records keep its stored ID and name. Earlier contribution records keep their ordering and continue to count toward the same goal after migration.
- The browser walkthrough covered an English desktop release and Transfer, Arabic mobile recontribution and release recovery, and read-only history. The forms and shared feedback follow the Lovable handoff. [Design handoff](../../design/DESIGN_HANDOFF.md)
