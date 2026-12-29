# 02: Set and review Category Budget Limits

[Feature spec](../spec.md) · [ADR 0013](../../../docs/adr/0013-preserve-category-references-in-budgets.md)

**What to build:** The Owner sets, changes, and clears Category Budget Limits in the selected month's Monthly Budget. Members see progress in Spending by Category. Saved limits stay visible after a Category is archived and protect it from permanent deletion.

**Blocked by:** 01 — Set and review an Overall Budget Limit.
**Status:** ready-for-agent

- [ ] Offer independent limits for active Expense Categories alongside the Overall Budget Limit. Validate USD amounts beside their fields. Save the complete draft for the selected month in one operation.
- [ ] Reject Income Categories, foreign Workspace Categories, and unavailable assignments. Preserve the draft and identify the fields that need attention. Enforce Owner writes and active Membership reads with concurrent save protection.
- [ ] Show each Category with spending or a limit once, including budgeted Categories with zero spending. Use the full existing Category aggregate, confirmed Payment Rates, and displayed USD cents for progress.
- [ ] Use current Category names, icons, and colors. An archived Category keeps its saved limit. The Owner can retain or remove that limit and can change it after restoring the Category.
- [ ] Prevent permanent deletion of a Category with a saved limit in any month. Explain the reason in Category management and offer the existing archive action. Coordinate deletion and budget saves to prevent dangling references.
- [ ] Verify mixed currencies, Corrections and Deletes, independent and combined limits, archive and delete races, and English and Arabic Home and editor states at mobile and desktop sizes.
