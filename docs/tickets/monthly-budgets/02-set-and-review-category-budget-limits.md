# Ticket 02 — Set and review Category Budget Limits

## 1. What this ticket delivers

The Owner can set, change, or clear a Category Budget Limit for each eligible Expense Category in the selected month. The Owner saves the Overall Budget Limit and all Category Budget Limits together. Members see Category spending and budget progress on Home, including a $0.00 spending total for a budgeted Category with no Payments.

The reviewed changes are `8222c26` and `fd08ecf`, based on `b8720bb`. [Ticket 02](../../../.scratch/monthly-budgets/issues/02-set-and-review-category-budget-limits.md) · [Monthly Budgets specification](../../../.scratch/monthly-budgets/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Storage | [0031-category-budget-limits.sql](../../../db/migrations/0031-category-budget-limits.sql) | Stores USD limit strings by Expense Category ID on the Monthly Budget row. Existing plans start with an empty Category limit map. |
| Save and review | [monthly-budgets.ts](../../../server/monthly-budgets.ts), [http.ts](../../../server/http.ts), [api.ts](../../../src/api.ts) | Validates the full plan in the Owner's Workspace. Returns affected Category IDs for field errors. One revision guards the entire save. |
| Category lifecycle | [workspace-categories.ts](../../../server/workspace-categories.ts), [CategoryActionFeedback.tsx](../../../src/CategoryActionFeedback.tsx), [copy.ts](../../../src/copy.ts) | Checks all months before permanent deletion and explains a budget reference in Category management. |
| Home and editor | [MonthlyDashboard.tsx](../../../src/MonthlyDashboard.tsx), [OverallBudget.tsx](../../../src/OverallBudget.tsx) | Shares one monthly plan between the spending card and Spending by Category. Adds Category fields, archived-limit actions, and draft recovery. |
| Calculation and verification | [money.ts](../../../shared/money.ts), [monthly-budgets.ts](../../../shared/monthly-budgets.ts), [household-expenses.test.ts](../../../test/household-expenses.test.ts) | Reuses exact-cent progress and shared USD input rules. Tests permissions, validation, isolation, and competing saves and lifecycle actions. |

## 3. How the pieces connect

1. The save carries the Overall Budget Limit, all Category limit edits, and the reviewed budget revision. The Worker normalizes USD inputs, then checks Owner access, the revision, and Category eligibility in the same D1 statement that saves the plan. Storing the limits on the same row lets one statement apply the complete plan. The choice of a JSON map as the representation is implementation rationale inferred from the diff.
2. The saved plan refers to each Expense Category by ID. A rename changes its display name. Archiving keeps its saved limit visible and permits the Owner to remove it. A permanent Delete checks for saved limits in every month in the Workspace as part of the delete statement. If a competing budget save reaches D1 first, deletion is blocked. If deletion reaches D1 first, the budget save rejects the Category. [ADR 0013](../../adr/0013-preserve-category-references-in-budgets.md)
3. Home adds limit-only Categories to the existing spending breakdown at $0.00 and leaves rows with spending and no limit in their regular format. The budget uses the complete rounded aggregate for that Category. For example, $99.99 plus 1,000 LBP at a confirmed Payment Rate of 60,000 LBP per USD rounds to $100.01. A $100.00 Category Budget Limit shows $0.01 over budget. [Confirmed Payment Rates ADR](../../adr/0001-preserve-payment-amounts-and-rate.md)
4. When the Owner reviews a newer plan, the editor keeps edits that differ from the original plan. Fields the Owner reverted take their latest saved values. If the Category catalog fails to reload after a rejection, the field keeps its draft value, and the Owner can retry the catalog or use the available Remove or Keep action.

## 4. Review and verification

- Standards review led to one shared parser name for both kinds of limit. Spec review led to fixes for reverted edits during conflict recovery, recovery controls with stale catalog data, and Arabic formatting for spent amounts in budgeted rows.
- Local browser checks covered English and Arabic at desktop and mobile widths, a Category-only plan, zero spending, field validation, conflicts, catalog retry, archived-limit removal, the Settings deletion explanation, and Viewer access. A Correction moved an LBP Payment to an unbudgeted Category, and a later Delete removed that spending from Home.
- TypeScript, the production build, and four focused API tests passed after the review fixes. The full suite before those fixes passed 128 of 129 tests. The existing Wallet creation test still fails when its response comparison sees the new Wallet list, as previously reproduced on the baseline.
