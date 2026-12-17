# Income Ticket 02 — Record and find LBP Income

## 1. What the ticket delivers

An Owner or Editor can select LBP and save the suggested Income Rate of 90,000 LBP per USD or enter a different rate. A Workspace member can find the original LBP amount in the month it was received and open the entry to see the saved rate. The implementation is in `650d884`. The shared-control and responsive review fixes are in `f2bec6a`. [Ticket 02](../../../.scratch/income-recording/issues/02-record-and-find-lbp-income.md) · [Income Recording spec](../../../.scratch/income-recording/spec.md)

## 2. Files changed

| Area | What changed |
| --- | --- |
| Income form | Uses the shared currency pills and validates the rate when LBP is selected. [IncomeForm](../../../src/IncomeForm.tsx) · [ChoicePills](../../../src/components/ChoicePills.tsx) |
| Income list and details | Displays the original amount and currency. LBP details use the shared exchange-rate formatter. [IncomeScreen](../../../src/IncomeScreen.tsx) · [Amount and ExchangeRate](../../../src/components/Amount.tsx) |
| Worker and shared types | Requires a positive rate for LBP, stores it as decimal text, and returns it on list and detail requests. USD saves store `null` for the rate. [Workspace Income](../../../server/workspace-income.ts) · [Income types](../../../shared/income.ts) · [Money rules](../../../shared/money.ts) |
| Migration and tests | Copies the existing Income rows into the new schema, restores the receipt-date index, and verifies the behavior through the local Worker and D1. [Migration](../../../db/migrations/0009-lbp-income.sql) · [Worker tests](../../../test/household-expenses.test.ts) |

## 3. How the pieces connect

An Editor receives 895,000 LBP on November 30 and records it on December 1. They select LBP, change the suggested rate to 89,500, then save. The browser requires a rate and submits it alongside the original amount, currency, and Income Date. The Worker resolves the current Membership, validates the values again, and saves the amount and confirmed rate as separate decimal strings. The browser opens November after saving. When a member opens the entry, the detail request reads `895000` and `89500` back from D1. [Income form](../../../src/IncomeForm.tsx) · [Worker routes](../../../server/http.ts) · [Workspace Income](../../../server/workspace-income.ts)

## 4. Decisions made

| Decision | Rationale |
| --- | --- |
| Treat saving as confirmation of the displayed rate. | The spec calls for one Save action. A missing rate is rejected at both the form and Worker boundaries. [Income Recording spec](../../../.scratch/income-recording/spec.md) |
| Keep the original amount and the rate as separate values. | The spec preserves the amount received and the rate confirmed for that entry so a future report can reproduce the conversion. This follows the Payment precedent. [ADR 0001](../../adr/0001-preserve-payment-amounts-and-rate.md) |
| Reuse the app’s positive-decimal exchange-rate parser. | **Inferred:** The existing six-fraction-digit precision and Arabic numeral support give Income and Payments the same input rules. [Money rules](../../../shared/money.ts) |
| Rebuild the Income table in a new migration. | **Inferred:** Migration 0008 defined the USD-only check on the table. A replacement table lets the migration copy the existing rows and preserve one Income table, with a constraint for the currency and rate pair. [USD schema](../../../db/migrations/0008-income.sql) · [LBP schema](../../../db/migrations/0009-lbp-income.sql) |
| Reuse the Expense currency control and adapt the rate and date row. | The reference pairs the rate and date. Review aligned the controls with that layout and fixed the Arabic numeric font. The fields stack on the narrowest phones so the labels and values fit. [Design handoff](../../design/DESIGN_HANDOFF.md) · [Expense dialog reference](../../design/lovable-reference/src/components/app/add-expense.tsx) |

## 5. Tests and their limits

- Worker tests cover the 90,000 suggestion, the 89,500 override on 895,000 LBP, a fractional rate, rejected missing and invalid rates, a receipt-month boundary, and USD entries with no rate. A separate migration test opens a pre-existing USD entry through the Worker after the upgrade. [Worker tests](../../../test/household-expenses.test.ts)
- All 51 tests, TypeScript checks, and the production build passed.
- Local Chromium checked English LTR and Arabic RTL at 1440, 390, and 320 pixels. Each walkthrough switched between USD and LBP, checked the suggestion, tried invalid rates, saved an override, and reopened the entry after navigating away and reloading. The checks used an isolated Worker and D1 database. The rendered form and ledger were compared with the Lovable handoff, desktop screenshots, and the published mobile form. Hosted data and physical phone browsers were outside this walkthrough. [Design handoff](../../design/DESIGN_HANDOFF.md) · [Published prototype](https://masroufna.lovable.app/)

## 6. What carries forward

Ticket 03 can use the same saved decimal rate when it pre-fills the Correction form and records previous values. ADR 0004 describes the precedent for applying a Correction with its history in one operation. [Ticket 03](../../../.scratch/income-recording/issues/03-correct-income-and-review-history.md) · [ADR 0004](../../adr/0004-preserve-values-on-correction.md)

## 7. Quiz

1. An Editor enters November Income in December. Which date determines the ledger month?
2. The display suggests 90,000 LBP per USD. The Editor saves 89,500. Which rate does the Viewer see when opening the entry later?
3. Why does the Worker validate the rate after the browser has already validated it?

### Answers

1. The Income Date puts the entry in November.
2. The Viewer sees 89,500 LBP per USD, the rate saved with that entry.
3. A client can send a request directly. The Worker validates the request before writing to D1.
