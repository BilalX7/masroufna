# Ticket 02 — Set up Wallets and view Opening Balances

## 1. What this ticket delivers

The Owner can open Wallets, prepare named USD and LBP Wallets with their actual Opening Balances, edit or remove prepared items and review the native currency totals and Estimated Wallet Value. Other active members see a localized explanation while tracking is inactive. The preparation stays in the current browser session, scoped to the Workspace and member.

A tracking-active Workspace can create additional Wallets and every active member can review their names, types, balances, Opening Dates, Opening Balances and Default Wallet indicators. Opening Balances are held separately from Income and Expense Payments.

The reviewed changes are based on `7179745`. Implementation and staging correction are in `b8997bb` and `be4dde5`, review fixes are in `0bab72a`, and the previously prepared production logo update is in `3158026`. The activation action belongs to Ticket 04, after both transaction entry paths support Wallet links. [Ticket 02](../../../.scratch/wallets-and-balances/issues/02-set-up-wallets-and-view-opening-balances.md) · [Feature spec](../../../.scratch/wallets-and-balances/spec.md) · [ADR 0008](../../adr/0008-start-wallet-tracking-with-opening-balances.md)

## 2. Files changed

| Area | Files | What changed |
| --- | --- | --- |
| Database | `db/migrations/0020-wallets.sql` | Adds an inactive-by-default tracking flag and the Wallet table with stable IDs, unique Workspace names, currency, type, Opening Balance and Date, and at most one Default Wallet per currency. |
| Domain and money | `shared/wallets.ts`, `shared/money.ts`, `shared/request-errors.ts` | Defines the Wallet contract, validates the name, currency, type and zero-or-positive balance, and reuses exact aggregate conversion and rounding for the estimated value. |
| Worker | `server/workspace-wallets.ts`, `server/http.ts`, `server/index.ts`, `server/local.ts`, `server/submission-record-ids.ts` | Exposes list, detail and Owner-only creation routes, scoped to current Membership. Derives a stable Wallet ID from the submission key and verifies tracking and Owner authority in the insert. |
| Browser | `src/api.ts`, `src/WalletForm.tsx`, `src/WalletsScreen.tsx` | Provides setup preparation, creation, Wallet cards, original-currency totals and detail dialogs. Validates responses, preserves drafts and reviews a current Wallet following uncertain creation. |
| Navigation and visual design | `src/App.tsx`, `src/components/AppNavigation.tsx`, `src/styles.css`, `src/copy.ts` | Adds a lazy-loaded Wallets destination, localized forms and role-aware navigation. Mobile Owner navigation adapts the approved five-slot layout with Members and Settings in More. Uses the prepared production Masroufna logo. |
| Verification | `test/household-expenses.test.ts` | Adds two integration tests verifying migration, tracking state, source record preservation, creation, authorization, names, defaults, duplicate delivery, rate changes, Workspace isolation and cash-flow totals. |

## 3. How the pieces connect

Consider a household that counts 100 USD in cash and 900,000 LBP in its bank account.

```text
Owner opens Wallets
  -> GET /api/wallets resolves the active Membership
  -> Worker reads the Workspace tracking flag, reference rate and Wallet rows
  -> Inactive: the Owner prepares Cash USD and Bank LBP in a local setup draft
  -> Shared validation checks names, balances, currency, type and defaults
  -> Wallet totals calculate 100 USD + 900,000 / 90,000 = 110.00 USD

Tracking-active test Workspace: Owner creates a Wallet
  -> WalletForm submits the confirmed input with a stable submission key
  -> Worker validates Owner, active tracking and positive-or-zero balance
  -> D1 inserts one Wallet under the authenticated Workspace
  -> Opening Date comes from the Beirut calendar date
  -> A confirmed response updates the list and displays shared success feedback
```

The unique Workspace/name key prevents duplicate names across active and retained Wallets. The conditional unique index permits a single Default Wallet per currency. A repeated delivery with the same submission key and same input returns the created Wallet. A different payload with the same key is rejected.

At this stage each Wallet Balance comes directly from its Opening Balance. ADR 0012 establishes the movement-derived calculation that later tickets extend. The native balances and estimated combined value use the same exact arithmetic as the existing financial reports. [Wallet domain module](../../../shared/wallets.ts) · [Worker operation](../../../server/workspace-wallets.ts) · [ADR 0012](../../adr/0012-derive-wallet-balances-from-authoritative-movements.md)

## 4. Decisions made

| Choice | Reason and evidence |
| --- | --- |
| Keep preparation local to the scoped browser session and defer activation. | Ticket 02 explicitly defers activation until both entry paths are linked. **Inferred:** a scoped local draft supports preparation, navigation and review without creating live Wallets before tracking starts. |
| Store Wallet balances through the Opening Balance and future source movements. | ADR 0008 protects existing transactions from being counted again, and ADR 0012 requires authoritative derived balances. |
| Use a default-inactive tracking flag on Workspace and scoped Wallet rows. | The approved spec distinguishes tracking activation and individual Wallet creation. Existing and newly created Workspaces can record before activation. |
| Normalize unique name keys with trimmed, NFC-normalized lowercase text. | The spec requires trimmed unique names, with case-insensitive matching where applicable. A 100-character name limit was chosen in implementation to keep controls and displays manageable, **inferred**. |
| Reuse the existing submission-ID derivation and enforce uniqueness in D1. | The spec requires replay protection and consistent concurrent writes. **Inferred:** a deterministic Wallet ID plus unique constraints handles repeat delivery and concurrent name/default claims at the write boundary. Future permanent deletion will require preserving the submission claim after a Wallet is removed. |
| Use the reference rate at aggregate level. | ADR 0011 distinguishes Wallet valuation from confirmed historical rates. The existing exact totals implementation already performs rounding after aggregation. |
| Adapt the reference's mobile More menu. | The prototype specifies five navigation slots. Owners can open Members and Settings from More while Wallets gets a dedicated destination. [Design handoff](../../design/DESIGN_HANDOFF.md) |

## 5. Tests and their limits

| Test or check | Rule it demonstrates |
| --- | --- |
| Migration and pre-activation recording | A migrated existing Workspace remains inactive and cannot create live Wallets. Existing Income, Expense and Payment identities, original values, confirmed LBP rates, Corrections, a legacy Void, ledgers and reports remain readable and unchanged. New records can still be saved before activation. |
| Creation, name and default constraints | In an explicitly activated disposable Workspace, the Owner creates USD and LBP Wallets including zero balances. Duplicate normalized names, retained-name reuse, invalid values and a second default for one currency are rejected. |
| Authorization and isolation | Editors and Viewers can read Wallet information but cannot create. An inactive Owner cannot create. A distinct Pilot Workspace starts inactive and cannot read the other Workspace's Wallet IDs. |
| Replay and valuation | Concurrent deliveries of one key return the same Wallet. Two small LBP opening balances cross an aggregate cent rounding boundary. Changing the reference rate changes the estimate, preserving native amounts and existing Income, spending, Category totals and Net Cash Flow. |
| Browser walkthrough | Prepared multiple Wallets, reviewed totals, navigated away and returned to the draft, added active Wallets, experienced a lost response and recovered through review and the same submission key, and inspected detail dialogs. Verified validation, zero balance, malformed response and detail-read retry, Arabic mobile creation and role-aware access. |
| Responsive review | Inspected setup and active details in English and Arabic at 360 px and 1440 px. Compared the cards, dialogs, navigation and feedback with the approved Lovable dashboard, ledger and form screenshots. The mobile More menu retains access to Members and Settings. |

All 106 established tests passed. Both expanded Wallet tests, TypeScript and the production build passed after review fixes. Browser checks used an isolated local D1 fixture and controlled failures, with its tracking flag set explicitly for active scenarios. The build reports a non-blocking chunk-size warning. Hosted activation, transactions linked to Wallets, and Wallet lifecycle changes are subsequent tickets.

## 6. Review

**Standards.** Review found the six-item Owner mobile navigation deviated from the approved five-slot and More pattern, plus duplicated Wallet equality checks and an outdated positive-only parser name. More navigation, a shared comparison and the bounded-decimal name address these findings. The existing common page selectors follow the stylesheet convention, with broader stylesheet consolidation left to a future feature that needs it.

**Spec.** Review identified missing migration coverage for existing LBP records, Corrections and Voids, incomplete reporting assertions after opening Wallets, and additional English-phone and Arabic-desktop checks. The integration tests and browser matrix were expanded accordingly. No functional scope creep was identified.

## 7. What this changes for later work

- **Ticket 03.** The stable Wallet ID and current balance read interface give Wallet-linked Income a place to attach its authoritative movement. Extend the balance projection and guard currency, Opening Date, historical inclusion and current Workspace access.
- **Ticket 04.** Link Expense Payments, then make final activation available through a single successful setup operation. Use the prepared inputs, with Opening Dates assigned at creation. Keep earlier transactions unlinked and preserve financial reporting.
- **Ticket 05.** Extend the catalog with Wallet details and default assignment changes. Existing name and default indexes continue to enforce uniqueness.
- **Wallet lifecycle.** A later permanently deleted Wallet should retain its submission claim to prevent a delayed retry from recreating it. Keep historical references and archive rules consistent with the specification.

## 8. Concepts to know

| Concept | Where to look |
| --- | --- |
| Tracking state | The Workspace flag defaults to inactive. The Wallet create query requires active tracking. [Migration](../../../db/migrations/0020-wallets.sql) |
| Default Wallet | A conditional unique index constrains the Workspace and currency, and archived Wallets cannot be defaults. [Migration](../../../db/migrations/0020-wallets.sql) |
| Stable identity and replay | The request key is scoped by actor, Workspace and record kind. [Submission record IDs](../../../server/submission-record-ids.ts) |
| Money | Amounts are decimal strings. The shared exact totals function aggregates USD and rate-grouped LBP using integer arithmetic before rounding. [Money](../../../shared/money.ts) |
| Opening Date | The date of creation uses the Beirut calendar date. [Calendar](../../../shared/calendar.ts) |
| Shared feedback | A confirmed create response displays success. An uncertain result requires authoritative Wallet review before retry. [Wallet form](../../../src/WalletForm.tsx) |

## 9. Quiz

1. The household already holds 100 USD and 900,000 LBP at a reference rate of 90,000. What is the Estimated Wallet Value?
2. Why do Opening Balances leave November Income and spending unchanged?
3. Can the Owner create two USD Wallets? Can both be default?
4. What should the Owner enter when funding a new Bank USD Wallet with 300 USD from an existing Cash USD Wallet?

### Answers

1. 110.00 USD.
2. Opening Balances represent money already held when tracking begins. Recorded Income and Payments remain the authoritative sources for cash-flow reporting.
3. Yes, multiple same-currency Wallets are supported. At most one can be default per currency.
4. Start the Bank Wallet with a zero Opening Balance and subsequently record a 300 USD Transfer from Cash USD to Bank USD when Transfer recording is available.
