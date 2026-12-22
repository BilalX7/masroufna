# Ticket 01 — Manage the Workspace Exchange Rate

## 1. What this ticket delivers

The Workspace Owner can open **Settings**, review the current Workspace Exchange Rate, enter a positive rate in LBP per USD and save it. Editors and Viewers open the same Settings page to read the rate. Category management remains available to the Owner. Existing Workspaces and Workspaces created through a Pilot Invitation receive an initial rate of 90,000.

New LBP Income and Expense forms suggest the rate held by the Workspace when a form opens. The member can confirm or override it. A Correction opens with the saved rate of its Income or Payment. The rate for each such record continues to determine its USD equivalent, Converted Totals and Net Cash Flow.

The reviewed implementation is the diff from `1c204e5` to `5cebeba`. It contains implementation commit `9290d3b` and review fixes in `5cebeba`. [Ticket 01](../../../.scratch/wallets-and-balances/issues/01-manage-workspace-exchange-rate.md) · [Feature spec](../../../.scratch/wallets-and-balances/spec.md) · [ADR 0011](../../adr/0011-separate-wallet-valuation-from-confirmed-transaction-rates.md)

## 2. Files changed

| Area | Files | What changed |
| --- | --- | --- |
| Database | `db/migrations/0019-workspace-exchange-rate.sql` | Adds a required decimal-string rate with a default of 90,000 to the existing Workspace row. |
| Domain operation | `server/workspace-exchange-rate.ts` | Reads the rate for an active member and updates it only for the authenticated active Owner of that Workspace. Reuses the existing rate parser and guards membership again in the SQL statement. |
| HTTP | `server/http.ts`, `server/index.ts`, `server/local.ts`, `shared/workspace-exchange-rate.ts` | Provides GET and PATCH on `/api/workspace-exchange-rate` through both Worker entry points. PATCH checks the request origin. Both return the canonical rate string through a shared contract. |
| Browser API and loading | `src/api.ts`, `src/useWorkspaceExchangeRate.ts`, `src/ReferenceRateStatus.tsx` | Validates the response, loads or retries the reference rate, and distinguishes a suggested value from a member-entered override. Displays localized load and error states. |
| Settings | `src/WorkspaceExchangeRateSettings.tsx`, `src/App.tsx`, `src/CategoryCatalog.tsx`, `src/components/AppNavigation.tsx` | Makes Settings accessible to all active members, introduces the current-rate card, and offers editable input and shared action feedback for the Owner. |
| Entry forms | `src/ExpenseForm.tsx`, `src/IncomeForm.tsx`, `shared/expenses.ts`, `shared/income.ts` | Replaces the separate hardcoded suggestions with the Workspace setting while retaining each saved rate during Corrections. |
| Design and copy | `src/styles.css`, `src/copy.ts` | Adapts mobile navigation to include Settings for every role. Adds the gold-soft token from the approved Lovable palette and localized reference-rate labels and feedback. |
| Tests | `test/household-expenses.test.ts` | Adds three Worker and D1 integration tests for initialization, isolation, permissions, numeric validation, migration and historical financial reporting. |

## 3. How the pieces connect

Suppose Mom changes the reference rate from 90,000 to 95,000 LBP per USD.

```text
Settings: Mom enters 95,000 and saves
  -> useWorkspaceExchangeRate loads the current value
  -> WorkspaceExchangeRateSettings validates the entered rate
  -> api.changeWorkspaceExchangeRate sends PATCH { rate: "95000" }
  -> Worker requires the signed-in identity and active Owner Membership
  -> D1 updates workspaces.exchange_rate for that Workspace
  -> The confirmed response updates Settings and displays success

Dad opens a new LBP Expense
  -> useTransactionRate loads the Workspace rate
  -> Dad checks or overrides the suggested rate
  -> ExpenseForm submits the confirmed Payment Rate with the original amount
  -> The existing record operation saves the Expense and Payment
  -> The financial report converts that Payment using its saved rate
```

A previously recorded 900,000 LBP Payment at 90,000 has a USD equivalent of 10.00. A new 950,000 LBP Payment at 95,000 also has a USD equivalent of 10.00. Changing the Workspace reference again affects the initial suggestion for future forms. The reports continue to use the original amounts and individual confirmed rates. [Money rules](../../../shared/money.ts) · [ADR 0001](../../adr/0001-preserve-payment-amounts-and-rate.md) · [ADR 0011](../../adr/0011-separate-wallet-valuation-from-confirmed-transaction-rates.md)

If loading the setting fails, a member can retry without losing other input. An explicitly entered rate remains in the draft even when the reference subsequently loads. If the result of an Owner's PATCH is uncertain, the feedback dialog asks the Owner to review the authoritative current rate before retrying. [Rate hook](../../../src/useWorkspaceExchangeRate.ts) · [Setting form](../../../src/WorkspaceExchangeRateSettings.tsx)

## 4. Decisions made

| Choice | Rationale and evidence |
| --- | --- |
| Store the reference rate on the existing Workspace row as a decimal string. | The approved spec scopes the setting to each Workspace. **Inferred:** a required column with a default gives existing and future Workspaces the initial value using their existing creation and migration paths. The migration ledger prevents reapplication. |
| Reuse `parseExchangeRate` in the setting and transaction forms. | The spec calls for existing monetary validation and precision. The parser accepts positive values with up to 12 whole digits and six decimal places, including Arabic digits and valid grouping. [Money rules](../../../shared/money.ts) |
| Read separately when opening a form and keep overrides in that form's state. | The spec requires the current suggestion and an independently confirmed rate. **Inferred:** a separate load and override allow recovery without replacing other unfinished fields or an explicitly entered rate. |
| Keep historical confirmed rates on their source records. | Reproducible Converted Totals and monthly cash flow are explicit decisions in ADR 0001 and ADR 0011. |
| Present the setting in the existing Settings experience, with Owner-only editing. | The ticket asks for the existing Workspace management experience and read-only access for Editors and Viewers. The Lovable Settings route is a placeholder, so its existing visual tokens, form patterns and gold rate accent were adapted. [Design handoff](../../design/DESIGN_HANDOFF.md) |
| Reuse localized success and error feedback and read the rate after an uncertain save. | The spec requires shared action feedback and recovery. **Inferred:** verifying the setting allows the Owner to see a successful write whose response was lost before deciding to save again. |

## 5. Tests and their limits

| Test or check | Rule it demonstrates |
| --- | --- |
| Workspace initialization and isolation | A migrated Workspace starts at 90,000, retains a newly saved rate after repeat seeding, and a Pilot Invitation creates a distinct Workspace with the initial rate. |
| Roles and validation | Each active role can read. Only the Owner can change the rate. Signed-out and inactive members are denied. Zero, negative, malformed, over-precision and non-string inputs are rejected. Arabic digits and decimal separators normalize correctly. |
| Historical reporting | Existing Income and Expense details, original amounts and rates, Category totals, ledgers and monthly Net Cash Flow survive migration and rate changes. New records can use their own confirmed rate. |
| Browser entry flows | Confirmed setting writes, invalid input, uncertain writes, failed rate loads, retry with retained drafts, LBP suggestions and overrides for both forms, successful saves and saved-rate Corrections were exercised. A rejected Income save retained the Arabic mobile Editor's draft. A USD Expense saved even when the reference rate failed to load. |
| Malformed successful response | A simulated GET response containing a null rate now yields localized load failure feedback. An Owner's draft survived review and the newly saved rate appeared in the next Expense form. |
| Layout and roles | The local browser walkthrough used 1440 px desktop and 360 px phone layouts in English LTR and Arabic RTL. It verified Owner, Editor and Viewer access and compared rendered Settings and transaction forms with the handoff and Lovable screenshots. |

All 104 automated tests, TypeScript and the production build passed. After the review fixes, the three Exchange Rate integration tests, TypeScript, build and malformed-response browser recovery passed again. Browser tests used a disposable local D1 database and controlled response failures. Rerunning Wrangler's migration command reported no pending migrations, and repeat local seeding retained the saved rate of 97,000. The production build reports a non-blocking chunk-size warning. Hosted deployment and real hosted Access sign-in were outside this local verification. [Tests](../../../test/household-expenses.test.ts)

## 6. Review

**Standards.** No documented coding-standard violations were found. The review noted two minor opportunities to consolidate the repeated uncertain-write classification and the status component props. Both were implemented.

**Spec.** The review found a malformed successful GET response containing a null rate could incorrectly pass the browser's validation and prevent retry. An explicit string check was added and the recovery was verified with a controlled browser response. No missing requirements or scope creep were identified.

## 7. What this changes for later work

- **Wallets and Estimated Wallet Value.** Later tickets can read the same Workspace setting to value the current LBP Wallet Balances in USD. The aggregate estimate should use the current reference rate and the exact monetary rules in the spec. [ADR 0011](../../adr/0011-separate-wallet-valuation-from-confirmed-transaction-rates.md)
- **Record and Correction flows.** The existing Income and Payment save paths already receive confirmed rates. Wallet linkage can build on those paths while preserving each transaction's historical value.
- **Rate changes while a form is open.** The form retains the suggestion loaded at opening and the member's subsequent override. Saving confirms the rate visible in that draft. Reloading the setting through a later form retrieves the updated reference.
- **Concurrent setting writes.** The scalar setting uses the last successful Owner update. The single scoped SQL update preserves atomicity and current role enforcement. A conflict policy for simultaneous Owner rate edits was not recorded in the spec.

## 8. Concepts to know before changing the code

| Concept | Where to look |
| --- | --- |
| Workspace Exchange Rate and confirmed rates | The Workspace setting supplies a suggestion. Each LBP record stores its confirmed rate for reporting. [Glossary](../../../GLOSSARY.md) |
| Migration default | The default initializes existing rows and later inserts that omit the column. [Migration](../../../db/migrations/0019-workspace-exchange-rate.sql) |
| Membership authorization | The Worker derives the Workspace from the active signed-in member and checks the Owner role before updating. The query guards the same active Membership at execution. [Membership logic](../../../server/workspace-memberships.ts) · [Rate operation](../../../server/workspace-exchange-rate.ts) |
| Decimal strings | The parser canonicalizes the supplied positive number while retaining the supported decimal precision. [Money rules](../../../shared/money.ts) |
| React draft state | The reference value and user override are independent. React renders the override first when one exists. [Rate hook](../../../src/useWorkspaceExchangeRate.ts) |
| Shared feedback | Show success after a verified response. The error dialog provides the contextual review and retry path. [Action feedback](../../../src/components/ActionFeedback.tsx) |

## 9. Quiz

1. The Owner changes the Workspace Exchange Rate to 100,000. A saved 900,000 LBP Payment has a confirmed rate of 90,000. What does the November report include?
2. Dad opens a new Income form with the current reference of 100,000, enters 900,000 LBP and overrides the rate to 90,000. What rate and USD equivalent are saved?
3. Why must the Worker check the Owner's Membership when processing a PATCH even though Editors and Viewers see read-only Settings?
4. What happens if the reference load fails while a member is filling in a USD Expense?

### Answers

1. The Payment contributes 10.00 USD to November spending using its confirmed rate.
2. The Income stores the confirmed rate of 90,000 and displays 10.00 USD.
3. A caller can send a direct HTTP request and the role or Workspace access can change while the browser is open. The Worker resolves the authenticated Membership and scopes and authorizes the actual write.
4. The original USD amount remains usable, so the member can save without an LBP rate. If the member switches to LBP, the load retry keeps the unfinished draft intact.
