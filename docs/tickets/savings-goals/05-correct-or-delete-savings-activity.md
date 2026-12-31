# Ticket 05 — Correct or delete savings activity

## What this ticket delivers

Owners and Editors can correct the amount or Wallet on a Savings Contribution or Savings Release. A Correction keeps the original Recorder and recorded position and shows the previous values, who made the Correction, and when. Deletion requires confirmation that identifies the entry and the number of Corrections that will be removed. Viewers can read the same history.

The reviewed implementation spans `b5ddb84..384b969`. The feature is in `9c7ca5d`, with review and browser fixes in `62efec6` and `384b969`. [Ticket 05](../../../.scratch/savings-goals/issues/05-correct-or-delete-savings-activity.md) · [Savings Goals spec](../../../.scratch/savings-goals/spec.md)

## How the pieces connect

| Role | Files | What to look for |
| --- | --- | --- |
| History and confirmations | `src/SavingsGoalActivity.tsx`, `src/SavingsActivityHistoryActions.tsx` | The history shows previous values through the shared Correction panel. A blocking release can be located in the history while the correction draft stays available. Permanent deletion uses the shared warning and confirmation. |
| Write validation | `server/workspace-savings-corrections.ts`, `server/workspace-savings-coverage.ts` | The Worker replays the affected Goal and Wallet earmarks in recorded order and checks any increase against current Wallet coverage. A write checks the entry revision, the Goal activity version, Wallet snapshots, and the active Membership. |
| Storage and recovery | `db/migrations/0041-savings-activity-corrections.sql` through `0044-track-deleted-savings-activity.sql`, `server/workspace-savings-activity.ts` | A Correction and its record update commit together. Deleting an entry removes its Corrections. A small deletion receipt prevents a retried create from restoring the entry, and a Correction receipt lets an Editor recover an uncertain response after a later change. |
| Verification | `test/household-expenses.test.ts` | Authenticated tests cover history, stale revisions, retry recovery, Workspace and role restrictions, competing deletes, Wallet coverage, and retirement. |

## Decisions and review

- The running earmark matters at every position in the history. A USD 100 contribution, a USD 80 release, and another USD 100 contribution leave USD 120 earmarked. Changing the first contribution to USD 50 would leave a deficit of USD 30 at the release, even though the final earmark would be positive. The Worker rejects the change and identifies that release.
- A change that increases the final earmark for a Wallet requires current coverage. Changes can reduce existing shortfalls. The first recorded contribution still fixes the Goal currency if its entry is subsequently deleted. Corrections and deletions recalculate Goals without creating Wallet Movements. [ADR 0004](../../adr/0004-preserve-values-on-correction.md) · [ADR 0005](../../adr/0005-permanently-delete-expenses.md) · [ADR 0015](../../adr/0015-earmark-wallet-funds-for-savings-goals.md)
- Review added receipts for uncertain writes and preserved untouched fields when refreshing a stale draft. The desktop browser check covered the blocking release, draft recovery, previous values, cancellation, and confirmed deletion. The mobile Arabic check verified right-to-left history and read-only Viewer access. TypeScript and the focused Savings tests passed. The full test suite was stopped at the user's request. [Design handoff](../../design/DESIGN_HANDOFF.md)
