# Ticket 03 — Copy the previous month's budget

## 1. What this ticket delivers

An Owner can copy eligible limits from the previous calendar month into a draft for a month with no saved limits. The draft includes the Overall Budget Limit and the Category Budget Limits for currently active Expense Categories. The Owner can edit the draft before saving or discard it. If there is no eligible source, the editor explains why and still accepts manual entry.

The reviewed changes are `b2becf9` and `be93000`, based on `50dbc65`. [Ticket 03](../../../.scratch/monthly-budgets/issues/03-copy-the-previous-months-budget.md) · [Monthly Budgets specification](../../../.scratch/monthly-budgets/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Request boundary | [monthly-budgets.ts](../../../server/monthly-budgets.ts), [http.ts](../../../server/http.ts), [api.ts](../../../src/api.ts) | Reads the source, destination, and current Category Catalog for the Owner's Workspace. Returns eligible limits or the reason copy is unavailable. |
| Shared contract | [monthly-budgets.ts](../../../shared/monthly-budgets.ts), [calendar.ts](../../../shared/calendar.ts), [copy.ts](../../../src/copy.ts) | Defines the copy response and shares the calendar-month calculation with the existing Home selector. |
| Editor | [PreviousBudgetCopy.tsx](../../../src/PreviousBudgetCopy.tsx), [OverallBudget.tsx](../../../src/OverallBudget.tsx) | Adds the localizable copy action, replacement confirmation, and draft feedback. The copy result fills the current editor and uses the existing budget save path. |
| Tests | [household-expenses.test.ts](../../../test/household-expenses.test.ts) | Covers roles, Workspace isolation, year rollover, archived Categories, empty and planned months, and the saved plans before and after copying. |

## 3. How the pieces connect

1. Opening the editor for an empty January plan checks the preceding December. One D1 read checks destination eligibility, source limits, and the current Expense Category status. A Category can remain in December's plan after archiving, but it is no longer eligible for a new assignment in January. [ADR 0013](../../adr/0013-preserve-category-references-in-budgets.md)
2. Selecting **Copy previous month** checks eligibility again. When the Owner already entered amounts, the editor asks before replacing them. An eligible result fills the draft. The normal **Save budget** action performs the write using the destination's reviewed revision.
3. If another session changes the destination, the copy action can direct the Owner to review the saved plan. Reviewing an empty plan refreshes the offer. If a copied Category becomes unavailable before saving, the existing Category validation identifies that field and retains the draft.

## 4. Review and verification

- The standards review aligned the action buttons with the approved pill shape and consolidated the editor's operation state. The spec review led to a separate copying label and a refreshed eligibility check after reviewing an empty plan. [Design handoff](../../design/DESIGN_HANDOFF.md)
- Local browser checks in English desktop and Arabic mobile covered year rollover, manual draft replacement, editing and saving, cancellation, concurrent changes to both the source and destination, and the unavailable states. TypeScript, the production build, and the focused API test passed after review.
