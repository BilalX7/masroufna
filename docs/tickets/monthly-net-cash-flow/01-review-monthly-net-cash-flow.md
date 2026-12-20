# Monthly Net Cash Flow Ticket 01 — Review monthly Net Cash Flow on Home

## 1. What this ticket delivers

Home now gives the household three figures for the same selected month. The emerald spending hero leads, followed by Income and Net Cash Flow. Income and spending each include the original USD and LBP amounts. Net Cash Flow shows a signed USD amount and a Surplus, Deficit or Balanced state. The month selector, Category breakdown, recent Expenses, legacy Void review and record actions are available in the existing Home experience.

The reviewed feature diff runs from `46eef546` to `b4a4fc1`, with the implementation in `6f7162a` and the Lovable visual refinements in `b4a4fc1`. [Ticket 01](../../../.scratch/monthly-net-cash-flow/issues/01-review-monthly-net-cash-flow.md) · [Feature spec](../../../.scratch/monthly-net-cash-flow/spec.md)

## 2. Files changed

| Role | File | What changed |
| --- | --- | --- |
| Home overview | `src/MonthlyDashboard.tsx` | Reads the active monthly Transaction summary and the existing Expense month review independently. Displays three summary cards, original currency totals, financial state and empty-month feedback. |
| Browser API | `src/api.ts` | Lets the Expense month review use an AbortSignal, as the existing Transaction query already does. |
| Navigation shell | `src/App.tsx` | Places Home in the established responsive content layout. Existing month state and record-action destinations supply the selected month on return. |
| Money presentation | `src/components/Amount.tsx` | Supports a plus sign for a positive Net Cash Flow with the existing number formatter and keeps the currency code together when amounts wrap. |
| Localization | `src/copy.ts` | Adds bilingual monthly cash flow, financial-state, loading-section and empty-month labels. |
| Styling | `src/styles.css` | Applies the shared Lovable palette, typography, card and responsive motion conventions to Home, with semantic Net Cash Flow states. |
| Domain and planning | `GLOSSARY.md`, `.scratch/monthly-net-cash-flow/` | Records Surplus, Deficit and Balanced terminology and approved scope. |

## 3. How the pieces connect

Home holds a selected month from the existing App navigation state. The two monthly reads carry the same month. Each independently owns its loading and error state.

```text
Selected month on Home
  -> GET /api/transactions?month=YYYY-MM&status=active
  -> Worker checks active Workspace Membership
  -> Shared Transaction read model and exact money calculation
  -> Complete received, spent and signed Net Cash Flow summary
  -> MonthlyCashFlow renders the three cards

Selected month on Home
  -> GET /api/expenses?month=YYYY-MM
  -> Existing monthly Expense review
  -> Category breakdown, recent Expenses and legacy Voids
```

The first read includes all active Transactions for the month, even when its response contains only the first page of rows. Home consumes the returned summary. The second read supplies Expense details. Changing the month unmounts the previous requests and aborts them, and each section can retry independently. Returning to Home after a saved record reads the current authoritative records. [Shared contract](../../../shared/transactions.ts) · [Home](../../../src/MonthlyDashboard.tsx) · [Browser API](../../../src/api.ts) · [Money calculation](../../../shared/money.ts)

For example, two recorded Income entries contribute exactly $10.004 and Payments contribute exactly $5.006. Income displays $10.00, spending $5.01, and the exact signed difference $4.998 displays as $5.00. The existing calculation rounds each aggregate independently, preserving the effect of each saved rate. [Transaction Ledgers spec](../../../.scratch/transaction-ledgers/spec.md) · [Exact rounding tests](../../../test/household-expenses.test.ts)

## 4. Decisions made

| Choice | Alternative considered | Reason and evidence |
| --- | --- | --- |
| Extend the existing Home page and keep spending first. | Replace the spending hero with an entirely new overview. | The approved Lovable reference is spending-focused and predates Income. The agreed layout adds the two cards while preserving that visual hierarchy. [Spec](../../../.scratch/monthly-net-cash-flow/spec.md) · [Design handoff](../../design/DESIGN_HANDOFF.md) |
| Consume the shared Transaction calculation for all three figures. | **Inferred:** Calculate Income, spending and net separately in the browser. | One read contract already serves ledgers, reports and analytics. The authoritative source records and exact calculation remain shared. [ADR 0006](../../adr/0006-share-transaction-read-model.md) |
| Show separate original USD and LBP amounts for Income and spending. | Convert the entire USD overview to LBP at the current suggested exchange rate. | The original recorded amounts and confirmed rates preserve the household's financial history. [ADR 0001](../../adr/0001-preserve-payment-amounts-and-rate.md) · [Spec](../../../.scratch/monthly-net-cash-flow/spec.md) |
| Classify financial states by the rounded reported Net Cash Flow. | **Inferred:** Use the unrounded mathematical sign when the displayed amount is zero. | The agreed labels are Surplus, Deficit and Balanced. The label corresponds to the displayed figure. [Glossary](../../../GLOSSARY.md) · [Spec](../../../.scratch/monthly-net-cash-flow/spec.md) |
| Read the active Transaction summary and Expense details independently. | **Inferred:** Wait for both requests before displaying either section. | The agreed independent loading and retry behavior keeps the successfully loaded section usable. The existing active-status count identifies a month containing only legacy Voids. [Spec](../../../.scratch/monthly-net-cash-flow/spec.md) |

## 5. Tests and their limits

| Test or check | Rule it demonstrates |
| --- | --- |
| Existing Worker/D1 integration suite | Historical rates, exact aggregate and signed rounding, summaries beyond the first page, date filters, legacy Voids, Corrections, Deletes, Membership and Workspace isolation. |
| Local Chromium with real temporary demo records | Home agrees with the All ledger and the active summary. Positive, negative, balanced, empty, Income-only and spending-only months display their expected figures. |
| Month navigation and record actions | Current Beirut month, previous/next controls, selected month persistence, detail return, global chooser, direct Expense create, Correction moving dates, and confirmed Delete. |
| Request interruption and failure | A delayed previous-month response cannot replace the current month. Each section can fail and retry while the successful section is usable. |
| Legacy Void presentation | The backend integration tests verify stored legacy Voids, and a browser fixture verifies the zero overview with expandable legacy Void details. |
| Visual comparison | Rendered desktop and 320px mobile layouts in English LTR and Arabic RTL against the dashboard screenshots and handoff. Very large monetary amounts remain readable. |

Final verification passed all 70 automated tests, TypeScript and the production build. Local demo records created for the browser checks were removed. The Standards reviewer identified the missing Home visual token and typography scope, which was corrected. The independent review agents stopped after reaching a usage limit. The remaining review was completed directly against the spec and final diff. [Review record](../../../.scratch/monthly-net-cash-flow/issues/01-review-monthly-net-cash-flow.md)

A subsequent independent rerun of both code-review axes against `c92ade4` passed. The Standards reviewer confirmed the fix and noted two minor maintainability observations involving the repeated amount-size expression and existing shared CSS selector groups, along with a pre-existing discrepancy in recent Expense date formatting. The Spec reviewer found no missing requirements, incorrect behavior or scope creep. No additional implementation fixes were needed.

## 6. What this changes for later work

- The future full dashboard has a monthly Transaction summary already connected to the active Workspace and established month selector. Further sections can build on that financial overview as their features become available. [Roadmap](../../ROADMAP.md)
- The same exact shared calculation can supply future monthly reports, analytics and advisor answers. [ADR 0006](../../adr/0006-share-transaction-read-model.md) · [ADR 0002](../../adr/0002-calculate-advisor-affordability.md)
- Wallet balances and Available Money have their own domain concepts and upcoming requirements. The monthly Net Cash Flow figure describes recorded movements for the selected period. [Glossary](../../../GLOSSARY.md)

## 7. Risks, shortcuts, and uncertainties

- The cash flow and Expense-detail requests can observe records at different instants when another member changes a Transaction during loading. **Inferred:** Independently retrying the two existing read contracts accepts that brief timing difference in favor of the approved loading behavior. The next read reflects current records.
- The browser walkthrough ran against the local Worker with demo identities. The production build passed, and the existing integration tests exercise hosted identity and Membership checks. The hosted release itself was outside the walkthrough.
