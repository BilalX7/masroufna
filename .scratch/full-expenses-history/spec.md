# Full Expenses History

Status: ready-for-agent

## Problem Statement

Parents can find recorded Expenses through the monthly Home view. Finding an older Expense requires knowing its Payment Date month and opening that month. A parent who remembers a Note, Category, or Recorder needs one history page that can search across months and show how much was spent on the matching Expenses.

## Solution

Add a private **Expenses** destination for the household's complete Expense history. Open across all months and both statuses, with the newest Payment Date first. Match Lovable's desktop table, mobile list, and filters. Show the matching count and spending totals and let parents load older matches. Put Edit and Delete icons directly on each active row and allow individual deletion of legacy Voided Expenses.

## User Stories

1. As a parent, I want to open Expenses directly from the app navigation, so that I can find past Expenses without opening each month.
2. As a parent, I want to see all months and both Paid and Voided Expenses on first entry, so that I start with the complete history.
3. As a parent, I want the newest Payment Dates first, so that the Expenses I paid recently are easy to find.
4. As a parent, I want to load older matches, so that I can reach every Expense even when the history grows.
5. As a parent, I want to search saved Notes, so that I can find an Expense by a phrase such as “EDL bill for January–March.”
6. As a parent, I want to filter by Category, so that I can review one kind of spending.
7. As a parent, I want to filter by Payment Date month, so that I can review when money actually went out.
8. As a parent, I want to filter by Recorder, so that I can find Expenses entered by either parent, including when the other parent was the Payer.
9. As a parent, I want to filter to Paid or Voided Expenses, so that I can check active spending or find a record we voided.
10. As a parent, I want search and filters to work together, so that I can narrow the history to the Expenses I need.
11. As a parent, I want to clear the active filters, so that I can return to the full history after a search.
12. As a parent, I want a clear message if I have no Expenses or if my search finds none, so that I know whether to record an Expense or change my filters.
13. As a parent, I want the count of all matching Expenses, so that I know how many records match before I load the older ones.
14. As a parent, I want the Converted Total in USD first, plus the amounts originally paid in USD and LBP, so that I can understand the spending in my filtered results.
15. As a parent, I want Voided Expenses counted as matching records and excluded from spending, so that I can find them without adding duplicate spending to the total.
16. As a parent, I want to see the original amount, currency, and USD equivalent for an LBP Payment, so that I can verify what was paid and what it contributes in USD.
17. As a parent, I want to recognize the Category and status on the list, so that I can scan it quickly in English or Arabic.
18. As a parent, I want to view the Recorder and Correction history in the edit form and review the legacy Void information for older Voided Expenses.
19. As a parent, I want edit and trash icons on Expense rows, so that I can correct or delete an Expense directly from history.
20. As a parent, I want deletion to require explicit confirmation and permanently remove the Expense, Payment, and linked history from the live database.
21. As a parent, I want the list, count, and totals to reflect a saved Correction or Delete, so that they describe the current matches.
22. As a parent, I want Back from details or an action to restore the history search and filters, so that I can continue reviewing the same results.
23. As a parent, I want to open Add Expense from either Home or Expenses, so that I can record a Payment without navigating to the other page first.
24. As a parent, I want to review a newly saved Expense before returning to my previous history filters, even if the new Expense falls outside them.
25. As a parent, I want a desktop sidebar and phone bottom bar for Home, Expenses, and Add Expense, so that I can move through the app the same way in both languages.
26. As a parent, I want history, details, and totals protected by the household's existing access rules, so that unapproved visitors cannot read them.

## Implementation Decisions

- Add a history read to the **Household Expenses** interface. Use the verified identity and active parent membership to scope the history, matching count, and totals to its household. Keep the History destination inside the same private app boundary as Home and Expense details.
- Default to all Categories, all payment months, all Recorders, and both statuses. An empty search matches all Notes. Search saved Note text as a case-insensitive substring and combine each chosen filter with the other active filters. Base month selection on Payment Date and use Recorder for the person filter. Preserve the distinction between Payer and Recorder in Expense details.
- Sort by Payment Date descending. Reuse the existing creation-time and ID tie-breakers for Expenses paid on the same day. Use **Load more** to append older matches. When the filters change, start at the newest matching Expense again.
- Report the count for the complete filtered set, including Voided Expenses. Calculate the spending summary across the complete set of matching Paid Expenses, including any rows still to load. Use the existing money rules for the Converted Total. Sum original USD amounts and the USD equivalents of LBP Payments at their saved Payment Rates, then round once to the nearest USD cent. Show the original paid USD and LBP amounts as a separate breakdown.
- Use Lovable's desktop table and mobile list. Align desktop data and headings at the same inline edge. The desktop columns are Payment Date, Note, Category, amount, Recorder, and actions when available. Show the original amount and currency and the USD equivalent for LBP Payments. Use a compact mobile row with the Category icon, key Expense fields, and actions. Use Category as the mobile row label when Note is blank. Keep direction-aware formatting and use English digits in both languages. Visually distinguish Voided entries.
- Provide loading, failed-request, empty-history, and no-matching-results states. Offer retry when loading fails and a clear-filters action for a filtered view with no matches.
- The pencil opens the current Expense in the Correction form. Include a collapsed section showing the original Recorder and Correction history. The trash icon opens a confirmation identifying the Expense by Category, amount, Payment Date, and Note if present. Delete is an atomic, household-scoped operation on the confirmed revision. Legacy Voided Expenses remain readable and can be deleted individually. Refresh results and the summary after a successful action.
- Preserve search and other filters when returning from Expense details, Correction, or Delete. Use the existing Add Expense dialog from both destinations. Closing it returns to the originating view. Saving opens the new Expense details, and Back returns to the originating view with its context. An Expense saved outside the active filters is still available in details immediately after save.
- Adapt the Lovable navigation for **Home**, **Expenses**, and **Add Expense**, using a desktop sidebar and a phone bottom bar. Home opens the existing monthly view. Keep language switching and sign-out available in the signed-in app. Support English LTR and Arabic RTL throughout.

## Testing Decisions

- Use the existing **Household Expenses interface** as the main integration-test boundary. Verify observable results against a local database. Exercise the signed-in browser separately for navigation, visual layout, and action flows.
- Record Expenses in different payment months and several on the same day. Verify order and ensure every matching record is reachable with Load more. Verify the count and spending totals already cover all matches before loading the final batch.
- Cover each filter and a combination of filters. Use a Note search, Category, payment month, Recorder, and status. Use a case where one parent records another parent's Payment to confirm the Recorder filter selects the original Recorder. Cover Notes left blank and an empty result that can be cleared.
- Record a 20 USD grocery Expense and a 900,000 LBP EDL Bill with a saved rate of 90,000 LBP per USD. In a view containing both, verify a 30.00 USD Converted Total and original paid totals of 20 USD and 900,000 LBP. Include a matching Voided Expense to confirm that it increases the count and adds zero spending. Check the Voided-only filter and keep the existing exact rounding coverage.
- Verify that signed-out visitors, unapproved identities, and a child identity cannot retrieve matching records or their totals. Check that approval to read one household does not expose another household's records.
- In desktop and phone walkthroughs, check the table or list against Lovable, including Arabic RTL and English LTR. Open a Correction directly from the pencil, cancel one Delete, then confirm another. Verify that the Expense and linked records disappear, monthly spending updates, and existing search and filter state stays in place. While filtered to November, record a December Expense, review its details, and return to the same November results.

## Out of Scope

- Home / Dashboard content redesign.
- Ask Masroufna, Goals, Debts, Receipts, Reports, and Settings pages.
- New payment currencies, changes to Payment Rate rules, or an LBP-converted spending total.
- A Payer filter, receipt search or scanning, and bulk deletion.

## Further Notes

- [Lovable Expenses reference](../../docs/design/lovable-reference/src/routes/expenses.tsx) · [Design handoff](../../docs/design/DESIGN_HANDOFF.md#42-expenses-ledger-srcroutesexpensestsx) · [Approved Expenses screenshot](../../docs/design/screenshots/expenses_page.png)
- [Expense entry spec](../expense-entry/spec.md) · [Add Expense design decisions](../expense-entry/design-notes.md) · [Preserve original amounts and rates](../../docs/adr/0001-preserve-payment-amounts-and-rate.md) · [Correction history](../../docs/adr/0004-preserve-values-on-correction.md)
