# Masroufna v1: Manual expense entry and monthly dashboard

Status: ready-for-agent

The [optional Note follow-up](design-notes.md#approved-optional-note-follow-up) supersedes this original specification for Billing Months in the interface.

[Expenses History Ticket 03](../full-expenses-history/issues/03-correct-and-void-from-expenses.md) replaces the original Void action with confirmed permanent deletion.

## Problem Statement

Our household uses USD and LBP for bills and everyday purchases. For a bill such as EDL, the paper Receipt can be the only way to check what was paid. Daily cash purchases may have no Receipt. We need both parents to record and find these Expenses, see what the household spent in a given month, and correct mistakes without losing the original values. An EDL Bill can cover several Billing Months and arrive later, so the dashboard must make clear when the money actually went out.

## Solution

Provide a private mobile web app for the two parents, with a branded sign-in landing screen in English and Arabic RTL. Either parent can record a paid household Expense in one amount-first form with one amount and one currency, USD or LBP. Either can review, correct, or Void it. The monthly dashboard leads with the combined USD total. The breakdown shows the original USD and LBP totals and spending by Category.

## User Stories

1. As a parent, I want my own sign-in, so that my family can tell who recorded or changed an Expense.
2. As a parent, I want both approved parents to use the same household, so that either of us can record and review its Expenses.
3. As a parent, I want expense details and totals restricted to approved parents, so that children and other visitors cannot see our spending.
4. As a parent, I want to use Masroufna in English or Arabic from the first app screen, so that I can use the language I know best.
5. As a parent using a phone, I want the form and dashboard to fit a narrow screen, so that I can read amounts and act without scrolling sideways.
6. As a parent recording groceries, I want one amount field and a currency selector by default, so that I can enter a routine purchase quickly.
7. As a parent paying in LBP, I want to select LBP and enter the amount I handed over, so that the entry preserves the original currency.
8. As a parent opening Masroufna, I want a recognizable landing screen with the family app logo, a language switch, and a sign-in button, so that I know where to start.
9. As a parent recording a Payment in LBP, I want a suggested Payment Rate of 90,000 LBP per USD, so that I have a starting point for the conversion.
10. As a parent recording a Payment in LBP, I want to see and change the suggested Payment Rate before saving, so that the record uses the rate I confirm for that Payment.
11. As a parent reviewing an LBP Payment, I want to see the original LBP amount and the calculated USD equivalent on the form, so that I can catch a currency or amount error before saving.
12. As a parent, I want to choose the Category that best describes an Expense, so that its cost appears in the totals I care about.
13. As a parent, I want separate Categories for school fees, the school bus, and tutoring, so that I can see what each costs.
14. As a parent, I want to record the date the money was paid, so that a late entry counts in the correct spending month.
15. As a parent, I want to record the Payer even when the other parent paid, so that the entry matches what happened.
16. As a parent, I want Masroufna to record who first logged an Expense, so that I can distinguish the Recorder from the Payer.
17. As a parent paying a bill that covers several months, I want to record its Billing Months, so that I can look up which period the bill covered.
18. As a parent recording an everyday purchase, I want Billing Months to be optional, so that I can save an Expense that has none.
19. As a parent with a paper Receipt, I want to enter the details shown on it, so that either parent can look up the Payment later.
20. As a parent buying from a seller who gives no Receipt, I want to record the Expense from what I paid, so that ordinary cash spending is still captured.
21. As a parent, I want to review the form and save on the same screen, so that manual entry takes one save step.
22. As a parent, I want clear feedback when a required field is missing or an amount or rate is invalid, so that I can fix the form before saving.
23. As a parent, I want the dashboard to open on the current month, so that my current spending is visible as soon as I sign in.
24. As a parent, I want to move to a past month, so that I can look up an Expense I paid earlier.
25. As a parent, I want a Payment to count in the month it was paid, so that a January–March EDL Bill paid in November appears once in November.
26. As a parent, I want one combined USD total at the top of the dashboard, so that I can check the month's spending in one currency.
27. As a parent, I want an original-currency breakdown of USD and LBP spending, so that I can see what we actually paid in each currency.
28. As a parent, I want a past Payment to keep its saved Payment Rate, so that a change to the suggested rate does not alter that Payment's contribution to the Converted Total.
29. As a parent, I want the Converted Total rounded after the Payments are summed, so that small purchases do not introduce a rounding error on every entry.
30. As a parent, I want to see spending by Category for the selected month, so that I can see what the money went toward.
31. As a parent, I want the newest Expenses first within the selected month, so that recent purchases are easy to find.
32. As a parent, I want to open an Expense and see its original amount, currency, Category, Payer, Payment Date, any Billing Months, and any applicable rate and USD equivalent, so that I can verify the record.
33. As a parent, I want to correct an Expense that either parent recorded, so that I can fix a mistake when I find it.
34. As a parent correcting an Expense, I want the form filled with its current values, so that I can change only what needs correction.
35. As a parent, I want each Correction to preserve the previous values, who changed them, and when, so that the household has a record of what changed.
36. As a parent, I want the original Recorder retained after a Correction, so that the original entry and later changes can be attributed correctly.
37. As a parent, I want updated totals after a Correction, so that the monthly view reflects the current Payment and Category.
38. As a parent, I want to give a reason and confirm before I Void an Expense, so that an accidental tap does not remove it from totals.
39. As a parent, I want the app to keep the voided entry, who voided it, and why, so that both parents can trace what happened.
40. As a parent, I want a voided duplicate excluded from all spending totals, so that the valid Payment counts once.

## Implementation Decisions

- Build one server-side **Household Expenses** module. Its interface supports recording, looking up, correcting, voiding, and reviewing a month. It owns household authorization, validation, and spending totals. The web UI calls these operations through the app server.
- Keep sign-in identity separate from household membership and role. Verify identities on the server and enforce active parent membership on every operation, including monthly review. Use one household with two approved parent accounts. Map each account to a stable member identity so that Payer attribution, Recorder attribution, and Corrections remain meaningful.
- Store **Expense** and **Payment** as separate records with stable identities and exactly one Payment for each v1 Expense. The Expense carries its Category, optional Billing Months, and original Recorder. The Payment carries the Payer, Payment Date, one original amount and currency, and the confirmed Payment Rate when paid in LBP. Write the related changes atomically. A future wallet link belongs on the Payment side.
- Require one positive original amount in USD or LBP. An LBP Payment requires a positive confirmed rate in LBP per USD. A USD Payment contributes its original USD amount directly. A later change to the suggested rate applies to future LBP entries. Per-Payment Corrections are explicit edits.
- Append the previous values of changed fields, editor, and time for every saved Correction. Apply the Correction and its history together. Preserve the original Recorder. Void from expense details with a reason and confirmation, retain the entry with its voiding actor and reason, and exclude it from spending totals.
- Derive monthly views from active Payments using Payment Date and the Expense's current Category. Show the combined USD total first. To calculate it, add the original USD amounts and the USD equivalents of LBP amounts, calculated using each LBP Payment's saved rate. Sum before rounding once to the nearest USD cent. Also show the original USD and LBP totals and spending by Category. Keep arithmetic precise through conversion and summation.
- Use these starter Categories: Electricity (EDL), Water, Internet, Rent, School Fees, School Bus, Tutoring, Fuel, Groceries, Eating Out, Health, and Other. Each Expense has one Category. Use stable Category identifiers with English and Arabic labels.
- Use the approved amount-first prototype layout with one amount and a USD/LBP selector. For LBP, show the editable Payment Rate and USD equivalent by the amount. Put the Category, Payer, Payment Date, and optional Billing Months below. Use one **Save expense** action. Edit reuses this form with the current values.
- Open the monthly dashboard on the current month. Keep the combined USD total at the top and list the newest Expenses below. Provide a way to choose the month and see the original-currency and Category breakdowns for the same month. Use the details screen for reviewing an entry, editing it, or voiding it.
- Build the mobile web client in React, Vite, and TypeScript, using shadcn/ui and Tailwind CSS. Use ivory surfaces, forest-green actions, and a dark green sign-in landing screen with the supplied bilingual logo, language switch, and sign-in button. Follow warm minimalism with Swiss-style alignment. Use IBM Plex Sans for English and IBM Plex Sans Arabic for Arabic, with regular body text, semibold controls, and bold headings and totals. Support Arabic RTL and English LTR from the first Masroufna screen, including accessible labels and currency codes that stay with their amounts.
- The proposed hosted setup is Cloudflare Workers Free and D1 with Cloudflare Access email codes. Verify the signed Access identity at the server before checking household membership. The app-owned sign-in landing is bilingual and exposes no household data. Keep preview access protected or disabled. Treat the live setup checks below as prerequisites for introducing real financial records.

## Testing Decisions

- Use the **Household Expenses interface** as the agreed main test seam. Assert observable results and denied operations through that interface. Exercise record changes and permissions with a local database so tests cover the same behaviors the app relies on. This is a new codebase and these are its first application tests.
- **EDL in LBP:** Mom records an EDL Bill covering January–March that Dad paid in November. The Payment is 900,000 LBP at 90,000 LBP per USD and shows a USD equivalent of 10 USD. It counts in November and keeps January–March in the details. Changing the suggested rate later leaves the saved Payment and its contribution to the total intact.
- **Groceries without a Receipt:** Record a separate 20 USD Expense in November, with one Category and no Billing Months. Look it up as the other approved parent. Together with the EDL Payment, the November combined total is 30 USD. The original-currency breakdown shows 20 USD and 900,000 LBP.
- **Access:** Both approved parents can record, read, correct, Void, and review totals. Unauthenticated visitors, signed-in people outside the household, and child-role identities cannot read entries or totals or change records.
- **Correction and Void:** Correct a mistyped amount as the other parent. Verify the current value, prior value, correcting parent, timestamp, and original Recorder. Then Void a duplicate and verify the reason and actor are retained and only the valid Payment contributes to the total. Cover invalid input and check that a failed write leaves the Expense, Payment, and history consistent.
- **Currency precision:** Use LBP Payments with different saved rates and small amounts that would produce a different answer if rounded individually. Verify the combined USD total and the original-currency and Category breakdowns.
- **Mobile walkthrough:** Start on the branded sign-in landing screen, then enter and find an Expense in English LTR and Arabic RTL. Use the grocery and EDL examples to check currency selection, the LBP conversion preview, in-form review and save, direction of navigation, and legibility of currency amounts at narrow phone width. Keep exhaustive domain cases at the module interface.

## Out of Scope

- Voice entry, receipt scanning, image and audio storage, AI insights, and the voice advisor. The advisor's calculated-affordability decision remains documented for its own workflow.
- Wallets, balances, income, transfers, allowances, savings, debts, and lending.
- Child access, private Expenses hidden from the other parent, household invitation and member-management screens, and support for multiple households in the initial release.
- Payments using both currencies on one Expense, installments across multiple Payment Dates, division of a single Expense across Categories, an LBP-converted dashboard total, recurring bills and reminders, budgets, LBP exposure warnings, PDF reports, chat bots, app installation, and offline sync.
- Receipt number tracking, automatic duplicate detection, a household rate-settings screen, and a dedicated Correction history screen. Keep the settled manual entry, per-Payment rate, and Void rules in v1.

## Further Notes

- Before using real data on the proposed $0 hosting setup, confirm the Cloudflare Access payment-details requirement is acceptable. Verify sign-in on both parents' phones in Lebanon, denial for an unapproved identity, and the hosted code-entry experience for Arabic users. Load sample records and verify an export restores into a separate database. Keep a private copy outside the hosting provider if relying on exports beyond the free recovery window.
- The original-amount and Payment Rate decision, the separate-records decision, and the Correction history decision govern this feature. The design notes preserve the approved layout, logo palette, and typography after the throwaway prototype was removed.
