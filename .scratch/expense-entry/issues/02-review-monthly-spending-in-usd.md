# 02: Review monthly spending in USD

**What to build:** Let a parent review any month of household spending, starting with one combined USD total and a breakdown by original currency and Category.

**Blocked by:** 01: Open Masroufna and record an Expense.

**Status:** ready-for-agent

- [ ] The dashboard opens on the current month and lets the parent select earlier months. It leads with the combined USD total, shows the original USD and LBP totals and Category breakdown, and keeps the month's newest Expenses easy to find.
- [ ] Expenses count by Payment Date. A January–March EDL Bill paid in November for 900,000 LBP at 90,000 LBP per USD contributes 10 USD to November. A separate 20 USD grocery Expense in November brings the combined total to 30 USD. The original breakdown is 20 USD and 900,000 LBP.
- [ ] USD Payments contribute their original amounts. Each LBP Payment uses its saved Payment Rate. Changing the suggestion for new entries leaves earlier contributions intact. Sum precisely before rounding the combined USD total to the nearest cent.
- [ ] The dashboard and Category breakdown use the same set of active Payments. The parent can open an Expense from the month it was paid and see any Billing Months in its details.
- [ ] Through the Household Expenses interface, verify month selection, Category and currency totals, different saved rates, round-after-sum behavior, and denial of access to totals for unauthorized users. Check the totals and currency labels at phone width in both languages.
