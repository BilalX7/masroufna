# Monthly Budgets design notes

## Agreed behavior

- A Workspace has its own Monthly Budget for each calendar month it plans. The Overall Budget Limit and each Expense Category Budget Limit are optional and independent. All monthly spending counts toward the Overall Budget Limit, including spending in Categories without their own limits.
- Each month starts without limits. The Owner can set limits directly or explicitly copy the previous month's limits into the selected month. A change to one month's plan leaves other months' plans unchanged. Remaining budget and overspending expire at month end.
- Budget amounts and progress are in USD only. A USD Payment counts at its original USD amount. An LBP Payment counts at its USD equivalent using that Payment's confirmed Payment Rate. Changing the Workspace Exchange Rate does not revalue recorded Payments for budget progress.
- Actual spending follows Home's monthly spending rules, using active Payments grouped by Payment Date. Billing Months do not change which month a Payment counts in. Legacy Voided Payments and Wallet-only movements are excluded. Corrections and Deletes update actual spending in every affected month.
- Limits are advisory. Show the amount remaining or the amount over the limit and allow authorized members to continue recording Expenses.
- The Owner manages Monthly Budgets. Owners, Editors and Viewers can review the same Workspace limits and progress. Editors can continue recording and correcting spending.

[Product roadmap](../../docs/ROADMAP.md) · [Monthly Net Cash Flow](../monthly-net-cash-flow/spec.md) · [Confirmed Payment rates](../../docs/adr/0001-preserve-payment-amounts-and-rate.md)

## Agreed editing and display behavior

- The Owner can set or revise limits for any month selectable on Home, including past and future months. An edit applies to the selected month.
- A configured limit is a positive USD amount with up to two decimal places. A blank field means no limit. Clearing a saved limit removes it on save.
- Copy previous month is available when the selected month has no saved limits. It copies from the immediately preceding calendar month into an editable draft. The Owner reviews and saves the draft or cancels. Archived Categories are skipped.
- A Category Budget Limit follows the stable Expense Category identity through rename and uses the current localized name and appearance. Archiving retains existing limits in their original months. The Owner can remove an existing archived Category limit. Restoration makes the Category available for new limits again.
- A saved Category Budget Limit blocks permanent Category deletion, even when that Category has no recorded spending. The Owner can archive the Category or explicitly remove the limits that reference it before deleting it. Existing Transaction and Correction references also continue to block deletion.
- Home uses its selected month for budget progress. Overall progress appears in the existing spending card. Category progress appears in Spending by Category, including Categories with a limit and zero spending. Show normal spending totals where no limit is set. Offer Set budget or Edit budget to the Owner, as appropriate for the selected month.
- Aggregate Payments using the existing exact calculations, then use the displayed USD cents to determine Remaining, At limit, or Over budget and the amount remaining or over. For a $100.00 limit, $100.00 displayed spending is At limit and $100.01 is Over budget by $0.01.

## Agreed copy, save and warning behavior

- Explain when the previous calendar month has no eligible limits to copy, including when its only Category limits are archived.
- Save the selected month's draft as one operation. Confirm before discarding unsaved changes. Keep the draft after a failed save. Detect a newer saved plan and let the Owner review it before trying again.
- Show warnings on Home. Use the approved gold progress bar and coral over-budget treatment with explicit USD amounts. At $125.00 spent against $100.00, the bar is full and the label shows $25.00 over budget. Configurable reminders belong to Notifications.
- Record the Category identity and deletion decision in [ADR 0013](../../docs/adr/0013-preserve-category-references-in-budgets.md).

The agreed requirements are captured in the [Monthly Budgets specification](spec.md).
