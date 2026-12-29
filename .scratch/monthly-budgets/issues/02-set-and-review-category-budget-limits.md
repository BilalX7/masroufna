# 02: Set and review Category Budget Limits

[Feature spec](../spec.md) · [ADR 0013](../../../docs/adr/0013-preserve-category-references-in-budgets.md)

**What to build:** The Owner sets, changes, and clears Category Budget Limits in the selected month's Monthly Budget. Members see progress in Spending by Category. Saved limits stay visible after a Category is archived and protect it from permanent deletion.

**Blocked by:** 01 — Set and review an Overall Budget Limit.
**Status:** ready-for-agent

Complete and reviewed.

- [x] Offer independent limits for active Expense Categories alongside the Overall Budget Limit. Validate USD amounts beside their fields. Save the complete draft for the selected month in one operation.
- [x] Reject Income Categories, foreign Workspace Categories, and unavailable assignments. Preserve the draft and identify the fields that need attention. Enforce Owner writes and active Membership reads with concurrent save protection.
- [x] Show each Category with spending or a limit once, including budgeted Categories with zero spending. Use the full existing Category aggregate, confirmed Payment Rates, and displayed USD cents for progress.
- [x] Use current Category names, icons, and colors. An archived Category keeps its saved limit. The Owner can retain or remove that limit and can change it after restoring the Category.
- [x] Prevent permanent deletion of a Category with a saved limit in any month. Explain the reason in Category management and offer the existing archive action. Coordinate deletion and budget saves to prevent dangling references.
- [x] Verify mixed currencies, Corrections and Deletes, independent and combined limits, archive and delete races, and English and Arabic Home and editor states at mobile and desktop sizes.

## Comments

Implemented in `8222c26`, reviewed and updated in `fd08ecf`. TypeScript, build, focused API tests, and local browser checks passed. The full suite ran 129 tests with the same single pre-existing Wallet creation failure recorded in Ticket 01. [Learning note](../../../docs/tickets/monthly-budgets/02-set-and-review-category-budget-limits.md)
