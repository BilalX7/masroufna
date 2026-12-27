# 06: Review current balances on Home

[Feature spec](../spec.md)

**What to build:** Workspace members can see how much money the household currently has from a clearly labeled Home summary and open Wallets for details, while continuing to review the selected month's Income, spending and Net Cash Flow.

**Blocked by:** 04 — Record and correct Wallet-linked Expenses.
**Status:** ready-for-agent

Complete and reviewed.

## Acceptance Criteria

- [x] Display the active Wallets' current native USD and LBP totals and signed Estimated Wallet Value at the displayed Workspace Exchange Rate. Use the same authoritative calculated balances as the Wallets page, with aggregate-level rounding and negative balances included.
- [x] Present the current balance summary independently of the selected reporting month. Changing months changes the existing cash-flow overview while the current Wallet figures continue to reflect today's data.
- [x] Preserve the selected-month spending hero, Income, Net Cash Flow, Category breakdown, recent Expenses and existing navigation and add actions. Provide access to the Wallets page with Home context retained.
- [x] Before activation, present an appropriate setup state with the Owner setup action and a localized explanation for Editors and Viewers. After activation, all active roles see the same financial figures within the authenticated Workspace.
- [x] Refresh current balances after relevant successful record actions and return navigation. Keep Wallet summary loading, errors and retry independent of selected-month information and disregard stale responses.
- [x] Follow the approved Lovable dashboard references, semantic card styling, typography, tabular money, responsive layout and English LTR/Arabic RTL. Verify the summary against the Wallets page, including zero, negative and mixed-currency balances, rate changes, month changes, role access, loading and failure states. Run automated tests, type checking and build.

## Comments

Implemented in `f5710ef`, with review fixes in `75e423b`. Four focused Worker/D1 tests, type checking, the production build, and the English desktop and Arabic mobile walkthroughs passed. The browser also verified balance refresh after recovering committed saves whose responses were lost. The full suite was skipped at the user's request. [Learning note](../../../docs/tickets/wallets-and-balances/06-review-current-balances-on-home.md)
