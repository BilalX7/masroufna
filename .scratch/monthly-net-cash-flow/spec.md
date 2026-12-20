# Monthly Net Cash Flow

Status: ready-for-agent

## Problem Statement

Workspace members can already review monthly spending on Home and Net Cash Flow for the filtered All Transactions ledger. To understand their financial position for a month, they need to see recorded Income, spending and the resulting surplus or deficit together on Home without navigating to a ledger and configuring its filters.

## Solution

Extend the existing Home page with a monthly cash flow overview. Preserve the approved emerald spending hero as the first metric and add Income and Net Cash Flow cards alongside it on desktop and below it on mobile. All three metrics follow the same selected month and use the existing exact Transaction calculations. The existing expense Category breakdown, recent Expenses and legacy Voided Expenses remain available. Home will grow into the full dashboard as subsequent roadmap features are implemented.

## User Stories

1. As a Workspace member, I want Home to open on the current Beirut month so that I can immediately understand the current month's recorded cash flow.
2. As a Workspace member, I want to change the selected month so that I can review Income, spending and Net Cash Flow for another month together.
3. As a Workspace member, I want the selected month to remain in place when I visit a Transaction detail or another destination and return to Home so that I can continue my review.
4. As a Workspace member, I want to see the selected month's Income and spending as Converted Totals in USD so that I can compare them across currencies.
5. As a Workspace member, I want the actual original USD and LBP amounts inside the corresponding Income and spending cards so that I can understand the currency composition of the recorded movements.
6. As a Workspace member, I want a signed Net Cash Flow amount and a Surplus, Deficit or Balanced label so that I can understand the month's financial result at a glance.
7. As a Workspace member, I want historical LBP Income and Payments to use their confirmed rates so that a change to the suggested exchange rate leaves prior reports reproducible.
8. As a Workspace member, I want an Income-only, spending-only or empty month to show accurate zero totals for the missing movements so that I can interpret sparse records.
9. As a Workspace member, I want legacy Voided Payments excluded from financial figures and still available in the existing expense review so that I can review old records without counting mistaken payments.
10. As a Workspace member, I want Corrections and Deletes reflected in the relevant month's figures when I return to Home so that I can rely on the current records.
11. As a Workspace member, I want to retain the monthly spending Category breakdown and access to recorded Expenses so that I can inspect how the spending total is made up.
12. As a Workspace member, I want the cash flow summary and expense details to load and recover independently so that I can use whichever information was loaded successfully and retry a failed request.
13. As a Viewer, I want to see the same Workspace figures as the Owner and Editors so that I can review shared finances within my read-only permissions.
14. As an Owner or Editor, I want to retain the established add and detail actions on Home so that I can continue recording and reviewing Transactions.
15. As a Workspace member, I want the overview to work in English and Arabic and on narrow mobile screens and desktop so that I can read it comfortably in my chosen language and on my device.

## Implementation Decisions

### Monthly Transaction figures

- Follow [ADR 0006](../../docs/adr/0006-share-transaction-read-model.md). Use the existing shared Transaction read contract for the selected month and all active incoming and outgoing Transactions in the authenticated Workspace. Income Date determines the reporting month for Income. Payment Date determines the reporting month for spending, including Expenses with Billing Months. The entire matching set contributes to the summary, including entries beyond the first ledger page. Home has its own month selection independent of the Transactions ledger filters.
- Display the existing summary's received Converted Total, spent Converted Total, original received and spent USD/LBP totals, and signed USD Net Cash Flow. Each LBP movement uses its saved Income Rate or Payment Rate. USD movements contribute their original amounts directly. Reuse the existing exact calculation and rounding behavior, taking the reported Net Cash Flow from the shared summary. For example, independently rounded Income of $10.00 and spending of $5.01 can correctly produce Net Cash Flow of $5.00 when the exact underlying values are used.
- Use the active Transaction count to identify a month with no active recorded movements, including a month containing only legacy Voided Payments. Show all three zero amounts and a localized empty-month message. A month with only Income or only spending retains its recorded totals and a zero total for the missing direction. Legacy Voided Payments remain discoverable in the existing expense details.
- Use current authoritative Income, Expense and Payment records through the existing read operations. Refresh the selected month on returning from a successful create, Correction or Delete. Preserve the selected month even if the saved entry belongs to another month. A Correction that changes the effective date moves the movement to the corrected month on the next read.
- Apply the established active Workspace Membership and privacy checks for Owner, Editor and Viewer. Continue using existing record mutation operations and permissions. The shared Transaction contract supports this feature with the existing financial records and schema.

### Home presentation and behavior

- Change the existing expense-focused Home heading to Home and label the existing month selector Month in both languages. Keep the current Beirut month default, valid month range, adjacent-month controls and selected-month persistence during navigation.
- Use the Lovable dashboard reference's emerald hero, card surfaces, typography, spacing, radius and semantic colors. Keep spending as the first hero metric. Add Income and Net Cash Flow alongside it on desktop and beneath it on mobile, using the established Transaction summary card patterns where appropriate. Show each original currency breakdown inside its corresponding spending or Income card. Use the existing locale-aware money presentation, tabular numerals and left-to-right currency formatting within Arabic RTL layouts. Keep long amounts readable at narrow widths.
- Present the signed Net Cash Flow figure in USD with two decimal places. A positive reported value shows Surplus in green with a plus sign, a negative reported value shows Deficit in coral with a minus sign, and a reported zero shows Balanced in a neutral treatment. Classification follows the rounded reported amount, including a sub-cent exact result reported as zero. Use the localized text label as well as semantic color.
- Keep the cards informational. Preserve the expense Category breakdown, newest Expenses and expandable legacy Void details and their existing detail navigation. Maintain the existing dedicated add Expense action and context-aware global add action for Owners and Editors. Viewers retain read-only access.
- Load the cash flow summary and existing monthly expense details independently. Show localized loading or error/retry states for the affected section while keeping successfully loaded information available. When changing months, replace the relevant data with loading states and disregard late responses for a previously selected month. Present zero totals when the successful summary reports zero.

## Testing Decisions

- Use the existing local Worker/D1 integration-test seam and the shared Transaction read contract as the boundary for financial behavior. Extend coverage where needed for the selected-month active summary, including the complete set of records beyond one page, mixed USD/LBP amounts and saved rates, Income and Payment Dates, legacy Voids, a Correction moving the month, Delete, zero/positive/negative results and exact independent rounding. Verify authentication, Workspace isolation and all three Workspace roles at the existing request boundary. The Transaction Ledgers and original monthly spending tests provide prior art.
- Exercise the Home overview through the normal browser entry points with representative data. Compare it with All Transactions filtered to the same month, including an Income-only month, spending-only month, balanced month, empty month, Void-only month and the one-cent rounding case. Verify the signs and localized labels, original breakdowns, Category totals and expense details. Change months rapidly, return from record actions and another destination, and exercise loading, independent failures and retry.
- Review desktop and mobile layouts in English LTR and Arabic RTL, including long monetary amounts at narrow widths. Compare the rendered Home with the approved dashboard screenshots and its reference layout, and verify the existing add and details flows for Owner, Editor and Viewer. Run the project's established automated tests, type checking and production build.

## Out of Scope

- Full Dashboard integration and charts, monthly comparisons, budget progress and AI insights.
- Wallet balances, opening balances, transfers, planned Income, reserves and other future financial-management features.
- Changes to the Transactions ledger's filters, navigation and calculation contract beyond what the Home overview needs to consume.

## Further Notes

- [Product roadmap](../../docs/ROADMAP.md) · [Domain glossary](../../GLOSSARY.md) · [Shared Transaction read model ADR](../../docs/adr/0006-share-transaction-read-model.md)
- [Transaction Ledgers spec](../transaction-ledgers/spec.md) · [Existing monthly spending ticket](../expense-entry/issues/02-review-monthly-spending-in-usd.md)
- [Design handoff](../../docs/design/DESIGN_HANDOFF.md) · [Dashboard reference 1](../../docs/design/screenshots/dashboard%231.png) · [Dashboard reference 2](../../docs/design/screenshots/dashboard%232.png) · [Dashboard reference 3](../../docs/design/screenshots/dashboard%233.png)
