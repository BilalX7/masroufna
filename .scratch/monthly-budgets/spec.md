# Monthly Budgets

Status: ready-for-agent

## Problem Statement

Home shows what the household spent in a selected month. Workspace members need to compare that spending with the amounts they intended to spend overall and in individual Expense Categories. They need figures that agree with the existing monthly spending report when Payments are in USD and LBP, including after corrections.

## Solution

Give each Workspace a Monthly Budget for the calendar months it plans. The Owner can set an Overall Budget Limit, Category Budget Limits, or both. All members can see progress on Home for the selected month. A budget is advisory. Members with existing Expense permissions can still record and correct spending after reaching a limit.

## User Stories

1. As an Owner, I want to set or revise USD limits for any month I can select on Home, so I can plan ahead or enter a past plan.
2. As an Owner, I want the overall limit and each Expense Category limit to be optional and independent, so I can budget as much or as little of our spending as I need.
3. As an Owner, I want to copy last month's applicable limits into a draft for an unplanned month, so I can reuse my plan and review the new amounts before saving.
4. As an Owner, I want to clear a limit and save the rest of my changes together, so I can revise the plan without losing unrelated limits.
5. As an Owner, I want to keep my draft when a save fails and see when someone else has changed the saved plan, so I can recover without overwriting a newer budget.
6. As a Workspace member, I want Home to show USD spending, limits, amounts remaining and overspending for the selected month, so I can see how we're doing.
7. As a Workspace member, I want to see budgeted Categories with zero spending and normal spending for Categories without limits, so I can review the complete picture.
8. As a Workspace member, I want LBP Payments counted at their confirmed USD equivalents and Corrections reflected in the affected months and Categories, so budget progress agrees with recorded spending.
9. As a Workspace member, I want old plans to stay readable when a Category is renamed or archived, so I can understand what we planned.
10. As an Editor, I want to record actual spending after a limit is reached, so our records remain accurate. As a Viewer, I want to see the same progress while retaining read-only access.

## Requirements

### Budget ownership and amounts

- Each Workspace has at most one Monthly Budget per calendar month. A plan contains at most one Overall Budget Limit and at most one Category Budget Limit per Expense Category. Overall and Category limits are independent. The sum of Category limits may be higher or lower than the overall limit. Any combination of limits is valid.
- Only the Owner may save limits or copy them into a draft through the budget editor. All active Workspace members can read the plan and its progress. Enforce current Membership, role, Workspace ownership and Expense Category type at the request boundary.
- Configured limits are positive USD amounts with at most two decimal places. Blank means no limit. Clearing a saved amount removes that limit on save. With all limits cleared, the month has no saved limits. Reject zero, negative values, excess precision and malformed values, with localized validation beside the relevant input.
- The existing Home month selector controls review and editing, including past and future months. A month begins without limits. Saving or clearing limits affects only the selected month. Unused budget and overspending expire at the end of that month.

### Actual spending and progress

- Use active Payments in the Workspace grouped by Payment Date and, for Category progress, by the Expense's current Category identity. Follow the same classification and inclusion rules as Home, using the complete matching set. Billing Months, entry date and Wallet linkage do not change the reporting month. Legacy Voided Payments, Income, Transfers, Currency Exchanges, Balance Adjustments and Opening Balances are excluded.
- Count original USD amounts and the USD equivalents of LBP Payments using their confirmed Payment Rates. A subsequent change to the Workspace Exchange Rate leaves existing Payment conversions unchanged. Include every qualifying Payment in the overall total, including Payments in unbudgeted and archived Categories. Savings follows the same production rules as any other Expense Category.
- Use the existing exact spending calculations. Round each complete aggregate using the existing display rules, then compare its displayed USD cents with the applicable limit. A total below the limit shows the amount remaining. Equality shows At limit. A total above the limit shows the amount over. For a $100.00 limit, $99.99 shows $0.01 remaining, $100.00 shows At limit, and $100.01 shows $0.01 over budget. The overall aggregate comes from all qualifying Payments, since adding separately rounded Category totals can differ from the authoritative overall amount.
- Reflect successful recording, Corrections and Deletes in the affected months and Categories. This includes a Correction to a Payment's date, Category, amount or confirmed rate. If an Expense moves between months or Categories, progress follows the corrected record. Retain the selected month on returning to Home.

### Category lifecycle

- Use stable Expense Category identity for each Category Budget Limit. Display the Category's current localized name, icon and color. Retain a saved limit and show the archived Category when that Category is archived, including when it has zero spending. The Owner can retain or remove an existing archived limit. New limits and changes to amounts require an active Expense Category. Restoring the Category makes it eligible again.
- A saved Category Budget Limit in any month prevents permanent deletion of the referenced Category, even at zero spending. Explain this in Category management and direct the Owner to archive or remove the referencing limits before deleting the Category. Existing Transaction and retained Correction references also continue to prevent deletion. Enforce reference checks atomically with Category deletion and coordinate with budget saves so concurrent operations cannot create a dangling limit. [ADR 0013](../../docs/adr/0013-preserve-category-references-in-budgets.md)

### Home and the budget editor

- Show overall progress in the existing spending card and Category progress in Spending by Category. Combine the Categories with spending and the Categories with a saved limit, showing each once. Budgeted Categories with no spending show $0.00. A spending figure without a limit remains a spending figure with no progress bar. A month without limits keeps its regular spending presentation.
- When a limit is set, show USD spent, the USD limit, and the applicable status and amount. Use Lovable's gold progress treatment and coral over-budget warning with a readable text label. Cap the bar's fill at 100% and show the actual overspending in text. Keep these warnings on Home.
- Show Set budget to the Owner when the selected month has no saved limits and Edit budget when it does. Open the editor for the same month and show which month is being edited. Offer fields for the overall limit and active Expense Categories. Show any saved archived rows with their existing amounts and a removal action.
- Make Copy previous month available only when the selected month has no saved limits and the immediately preceding calendar month has at least one eligible saved limit. Copy its overall limit and limits for Categories that are currently active into the draft. Skip archived Categories. When the previous month has no eligible limits, show an explanation and keep manual entry available. At the earliest selectable month, show that there is no earlier month to copy. Copying never saves by itself.
- Apply the draft as one save for the selected month. Confirm before discarding unsaved changes. Preserve the draft if saving fails. Reject a stale save when the saved plan has changed and let the Owner review the latest plan before trying again. If a Category in the draft has become unavailable, explain which field needs attention and keep the draft available for recovery. Server-side validation and atomic writes protect the same rules when requests are retried or run concurrently.
- Use the existing shared action feedback for success, warnings and recoverable errors. Keep Home spending usable if its budget data fails, show a localized retry state, and avoid presenting failed budget loads as a month with no limits. Keep the displayed progress in sync with the selected month when navigation or responses overlap.
- Support English LTR and Arabic RTL, including localized USD formatting and status text, readable amounts on narrow screens, and keyboard operation. Follow the approved visual reference and verify the rendered layout against the relevant Dashboard screenshots. Preserve existing Home actions and cash flow and Wallet balance presentation.

## Verification

- Test no limits, overall-only, Category-only and combined plans, including independent limits, empty spending and zero-spend Categories. Test valid cents and blank removal, malformed inputs, Income Category rejection and limits from another Workspace.
- Compare overall and Category progress with authoritative Home spending for mixed currencies and confirmed historical rates. Cover archived and unbudgeted spending, a Billing Months mismatch, legacy Voids, excluded Wallet activity, sub-cent rounding, over-limit spending and Corrections or Deletes affecting both months and Categories.
- Verify Owner writes and Editor and Viewer reads, denied writes after role changes, Workspace isolation, concurrent saves, incomplete or failed saves, and Category archive or deletion racing with a budget save.
- Exercise copy from the previous month, including across a year boundary, partial eligibility, no eligible source and the earliest selectable month. Verify draft edits, cancellation, save, and the original month's plan after copying.
- Review Home and the editor in English and Arabic at mobile and desktop sizes, including long amounts, no-budget states, budgeted Categories without spending, at-limit and over-limit states, loading and retry, and shared action feedback. Compare with the dashboard reference and check that authorized Expenses can still be recorded above a limit.

## Out of Scope

- Automatic recurring budgets, balance rollover, seeded limits and automatic allocation from Income.
- Budget-based transaction blocking, Wallet allocations, Savings Goals and Available Money calculations.
- Budget notifications, reminders, monthly comparisons and the Full Dashboard.

## References

- [Design notes](design-notes.md) · [Roadmap](../../docs/ROADMAP.md) · [Glossary](../../GLOSSARY.md)
- [Monthly Net Cash Flow](../monthly-net-cash-flow/spec.md) · [Custom Categories](../custom-categories/spec.md) · [Shared Action Feedback](../shared-action-feedback/spec.md)
- [Confirmed Payment rates](../../docs/adr/0001-preserve-payment-amounts-and-rate.md) · [Wallet movements and cash flow](../../docs/adr/0009-distinguish-wallet-movements-from-cash-flow.md) · [Confirmed rates and Wallet valuation](../../docs/adr/0011-separate-wallet-valuation-from-confirmed-transaction-rates.md)
- [Design handoff](../../docs/design/DESIGN_HANDOFF.md) · [Lovable dashboard](../../docs/design/lovable-reference/src/routes/index.tsx) · [Dashboard screenshot 1](../../docs/design/screenshots/dashboard%231.png) · [Dashboard screenshot 2](../../docs/design/screenshots/dashboard%232.png) · [Dashboard screenshot 3](../../docs/design/screenshots/dashboard%233.png)
