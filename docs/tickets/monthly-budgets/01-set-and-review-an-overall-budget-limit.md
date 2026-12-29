# Ticket 01 — Set and review an Overall Budget Limit

## 1. What this ticket delivers

The Owner can set, change, or clear the Overall Budget Limit for the month selected on Home. All active Workspace members can see spending, the limit, and the amount remaining or over budget. At equality, the spending card shows **At limit**. The limit is advisory and Expense permissions still apply.

The reviewed changes are `9916d6a` (implementation) and `3f9f8aa` (review fixes), based on `992fe90`. The local tracker contained the Monthly Budgets spec and design notes. The title supplied with the implementation request defined the slice, and the decision to treat Category Budget Limits and previous-month copying as later slices was inferred from that title. [Monthly Budgets spec](../../../.scratch/monthly-budgets/spec.md) · [Design notes](../../../.scratch/monthly-budgets/design-notes.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Home and editor | [MonthlyDashboard.tsx](../../../src/MonthlyDashboard.tsx), [OverallBudget.tsx](../../../src/OverallBudget.tsx) | The spending card uses its existing monthly total and loads the budget independently. The editor scopes the draft to the selected month. |
| Shared presentation | [Amount.tsx](../../../src/components/Amount.tsx), [copy.ts](../../../src/copy.ts) | The budget uses the shared amount component with localized USD currency formatting and isolated left-to-right numerals. |
| Contract and calculation | [monthly-budgets.ts](../../../shared/monthly-budgets.ts), [money.ts](../../../shared/money.ts) | The browser and Worker share the input parser. Progress compares the already rounded spending total with the limit in integer cents. |
| Requests and access | [api.ts](../../../src/api.ts), [http.ts](../../../server/http.ts), [index.ts](../../../server/index.ts), [local.ts](../../../server/local.ts), [monthly-budgets.ts](../../../server/monthly-budgets.ts) | Hosted and local requests use the same handler. Membership determines the Workspace, and the write checks the Owner role and reviewed revision in D1. |
| Storage and checks | [0030-monthly-budgets.sql](../../../db/migrations/0030-monthly-budgets.sql), [household-expenses.test.ts](../../../test/household-expenses.test.ts) | The migration adds storage by Workspace and month. The API test covers read and write roles, validation, clearing, stale saves, racing saves, and isolation. |

## 3. How the pieces connect

1. Home selects a month and reads its authoritative spending aggregate through the shared Transaction read model. The budget request uses the same month and has its own loading and retry state. [Transaction read model ADR](../../adr/0006-share-transaction-read-model.md)
2. Home compares the displayed USD cents with the saved limit. For example, a USD Payment of $99.99 and an LBP Payment of 1,000 at a confirmed rate of 60,000 LBP per USD total about $100.0067 before display rounding. The card compares $100.01 with the limit, so a $100.00 limit shows $0.01 over budget and a full bar. A later change to the Workspace Exchange Rate leaves the confirmed Payment Rate in place. [Confirmed Payment Rates ADR](../../adr/0001-preserve-payment-amounts-and-rate.md)
3. The editor sends the draft and the revision it originally loaded. D1 checks the revision and Owner role in the same statement as the write. Clearing stores a null limit with a new revision, so a draft created before a prior save and clear remains detectably stale.
4. The editor retains a failed draft. After a stale or unconfirmed save, the Owner can fetch and review the saved value while keeping the draft. If the session still has Workspace access but loses the Owner role during the save, the draft stays visible as read-only until dismissed.

## 4. Review and verification

- Standards review led to shared input parsing and currency formatting, plus left-to-right isolation for the editor and feedback month label. The spec review exposed draft loss during a role change. The fix preserves the draft and removes the save action when the role refresh arrives. [Design handoff](../../design/DESIGN_HANDOFF.md)
- The local browser checks covered English and Arabic at desktop and mobile widths, an invalid amount, confirmation before discarding, all three progress states, long amounts, stale-save recovery, Viewer access, read failure and retry, month switching, and a role change during a failed save. Moving an LBP Payment to an earlier month through a Correction updated progress in both months. Deleting it removed its spending from the earlier month.
- Typechecking, the production build, and the targeted tests passed after the review fixes. The full suite before those fixes passed 126 of 127 tests. The existing Wallet creation test failed because its response comparison included the newly populated Wallet list. The same failure reproduced on `992fe90`.
