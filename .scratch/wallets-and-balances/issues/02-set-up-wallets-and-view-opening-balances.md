# 02: Set up Wallets and view Opening Balances

[Feature spec](../spec.md)

**What to build:** The Owner can prepare the Workspace's Wallet setup and review named USD and LBP Wallets, their Opening Balances, defaults and combined value. An active Workspace can create additional Wallets and all its members can review them.

**Blocked by:** 01 — Manage the Workspace Exchange Rate.
**Status:** ready-for-agent

Complete and reviewed.

## Acceptance Criteria

- [x] Introduce stable, Workspace-scoped Wallet identities and tracking state. Migrate existing data with tracking inactive and preserve all financial records, source identities, Correction history, confirmed rates and existing reporting. Existing and newly created Workspaces can continue recording before activation.
- [x] Provide a Wallets destination in the responsive navigation. Before activation, the Owner can prepare one or more Wallets in the setup form and review the opening totals. Editors and Viewers see an appropriate explanation. The final activation action becomes available in Ticket 04, after both entry paths support Wallet linkage.
- [x] Verify Wallet creation and viewing end to end in a local tracking-active test Workspace. Require a trimmed, unique name, USD or LBP currency, one of Cash, Bank, Electronic Wallet and Other, and a zero or positive Opening Balance. Assign the Beirut creation date as the Opening Date. Reject invalid and duplicate values, including names of retained Wallets.
- [x] Support multiple Wallets in the same currency and identify at most one optional Default Wallet per currency. Display individual names, types, original currency balances, default indicator, Opening Date and Opening Balance in the Wallets page and details. Provide guidance to open a Wallet at zero and record a Transfer when funding it from another tracked Wallet.
- [x] Display native USD and LBP totals and Estimated Wallet Value, rounded at the aggregate level using the current Workspace Exchange Rate. Show the rate used. Opening Balances leave Income, spending, Net Cash Flow and Category summaries intact.
- [x] Limit Wallet creation to the active Owner. All active Workspace members, including Viewers, can read the Wallets and detail information. Prevent cross-Workspace access and duplicate creation on retry.
- [x] Use the approved Lovable navigation, card, form and dialog patterns, production brand asset, shared feedback, and localized loading, empty, validation and retry states. Review setup and Wallet details on mobile and desktop in both app languages.
- [x] Verify migration, setup preparation, Wallet creation, native and estimated totals, default constraints, authorization, Workspace isolation and retry behavior at the existing integration-test boundary and through the local active Workspace. Run the established tests, type checking and production build.

## Comments

Implemented in `b8997bb` and `be4dde5`, with review fixes in `0bab72a` and the approved production logo applied in `3158026`. All 106 tests passed. Both expanded Wallet integration tests, TypeScript and production build passed after review fixes. A disposable local D1 and Chromium walkthrough covered pre-activation setup and retained draft, active Wallet creation, default and name validation, zero balances, lost-response review and replay, malformed load and detail retry, role-based access and setup and details at 360 px and 1440 px in both languages. The mobile More menu follows the handoff. Activation is deferred to Ticket 04. [Learning note](../../../docs/tickets/wallets-and-balances/02-set-up-wallets-and-view-opening-balances.md)