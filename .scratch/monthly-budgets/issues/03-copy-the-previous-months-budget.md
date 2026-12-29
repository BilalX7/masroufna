# 03: Copy the previous month's budget

[Feature spec](../spec.md)

**What to build:** An Owner preparing a month with no saved limits can copy eligible limits from the immediately preceding calendar month into an editable draft.

**Blocked by:** 02 — Set and review Category Budget Limits.
**Status:** ready-for-agent

Complete and reviewed.

- [x] Copy the Overall Budget Limit and Category Budget Limits for currently active Expense Categories. Skip archived Categories.
- [x] Explain when there is no eligible source or no earlier selectable month. Keep manual entry available.
- [x] Verify eligibility at the request boundary, including active Ownership, Workspace scope, and the selected month's empty plan.
- [x] Verify December-to-January copying, partial eligibility, editing, cancellation, and saving the draft. Copying and cancellation leave both saved plans as they were. Saving applies the draft only to the selected month.

## Comments

Implemented in `b2becf9`, reviewed and updated in `be93000`. The focused API tests, TypeScript, production build, and English and Arabic browser checks passed. [Learning note](../../../docs/tickets/monthly-budgets/03-copy-the-previous-months-budget.md)
