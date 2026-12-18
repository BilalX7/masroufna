# Transaction Ledgers Ticket 01 — Categorize Income and show its USD equivalent

## 1. What this ticket delivers

An Owner or Editor chooses one of seven Income Categories when recording or correcting Income. For an LBP receipt, the form previews the USD equivalent at the rate the member confirms. Both the ledger and saved details show the original LBP amount and its equivalent. Previously recorded Income remains readable as Uncategorized, and the first correction assigns a Category while preserving its previous value. The implementation is in `04070c2` and the review fixes are in `6a36dff`. [Ticket 01](../../../.scratch/transaction-ledgers/issues/01-categorize-income-and-show-conversion.md) · [Feature spec](../../../.scratch/transaction-ledgers/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Shared domain interface | `shared/income.ts`, `shared/request-errors.ts` | Define stable bilingual Income Category IDs, the legacy category, required input, derived USD equivalent, category-specific validation error, and previous Category in Correction history. |
| Database | `db/migrations/0011-income-categories.sql` | Add a constrained Category column with the Uncategorized default for existing rows. |
| Worker | `server/workspace-income.ts` | Validate Category on recording and correction, persist its ID, expose the equivalent using the saved rate, and append the previous Category in the existing atomic Correction batch. |
| Browser | `src/IncomeForm.tsx`, `src/IncomeScreen.tsx`, `src/CorrectionHistory.tsx`, `src/copy.ts` | Connect the picker, conversion preview, translated validation, categorized ledger rows, saved amounts, and previous Category display. |
| Shared visual controls | `src/components/CategoryPicker.tsx`, `src/components/CategoryMark.tsx`, `src/components/Amount.tsx`, `src/ExpenseForm.tsx`, `src/styles.css` | Reuse the Expense picker for distinct category catalogs, share the visual palette and conversion preview, and retain the existing Expense behavior. |
| Tests | `test/household-expenses.test.ts` | Extend local Worker and D1 tests for categories, migration, saved-rate conversion, and Correction behavior. |

## 3. How the pieces connect

Mom opens **Add income**, chooses LBP and Salary, and enters 900,000 LBP with the suggested 90,000 LBP per USD rate. The form calculates a 10.00 USD equivalent while she edits the amount or rate.

```text
IncomeForm parses the unsigned amount and confirmed exchange rate
  -> Shared USD equivalent preview divides 900,000 by 90,000
  -> POST /api/income submits original amount, currency, Category ID,
     Income Date, Note, and confirmed rate
  -> Worker checks the active Writer Membership and validates the input
  -> D1 saves the original amount, rate, and Category with Mom's Recorder ID
  -> Worker derives 10.00 USD from the saved values when returning the entry
  -> Income ledger and details display the saved original and equivalent amounts
```

When Dad corrects Salary to Freelance and the rate to 100,000, the Worker records the prior Category and rate in the Correction history before updating the reviewed entry. Its USD equivalent becomes 9.00. A Viewer can read that change, and an attempted write using the old revision is rejected. [Income Worker](../../../server/workspace-income.ts) · [Income types](../../../shared/income.ts) · [Money rules](../../../shared/money.ts)

## 4. Decisions made

| Decision | Rationale |
| --- | --- |
| Seven predefined Income Categories, independent of Expense Categories. | The approved scope provides income sources using the familiar Expense picker. Personalized category management is a later roadmap feature. [Feature spec](../../../.scratch/transaction-ledgers/spec.md) |
| Use an additive migration and represent earlier entries as Uncategorized. | A previously recorded receipt has no known source category. Preserve its original information and let the user classify it during a Correction. [Migration](../../../db/migrations/0011-income-categories.sql) |
| Compute USD equivalent from each entry's confirmed rate. | The saved original values allow historical USD equivalents to be reproduced if the suggested rate changes. The existing exact conversion helper is shared between Expense and Income. [ADR 0001](../../adr/0001-preserve-payment-amounts-and-rate.md) |
| Store the old Category alongside other changed values in the existing Correction batch. | Category edits must have the same atomicity, attribution, and revision protection as amounts and dates. [ADR 0004](../../adr/0004-preserve-values-on-correction.md) |
| Reuse Lovable category palette tokens and the conversion preview. | The review identified repeated colors and equivalent markup. The shared visual controls use the approved palette. The assignment of individual palette colors to the new Income categories is **inferred** from the existing visual design. [Design handoff](../../design/DESIGN_HANDOFF.md) |

## 5. Review and verification

### Standards

The initial review identified a hardcoded Category color palette and duplicated conversion-preview markup. Commit `6a36dff` moved the approved category colors into the shared CSS tokens and introduced one `UsdEquivalentPreview` used by both forms. A targeted recheck found both issues resolved.

### Spec

The Spec review found no missing, partial, or incorrect Ticket 01 requirements and no unrequested behavior.

### Checks

| Test or check | Rule it demonstrates |
| --- | --- |
| Categorized LBP Income | 900,000 LBP at 90,000 saves Salary and returns a 10.00 USD equivalent; reads return the same saved values. |
| Category validation | Each of the seven starter IDs is accepted. Missing, invalid, Expense, and legacy Uncategorized IDs are rejected on new records. Invalid correction leaves the reviewed entry and history unchanged. |
| Migration with USD and LBP Income | Both original records, rates, Recorder, revision, and existing Correction history survive the migration. Categorizing a legacy LBP entry records Uncategorized in its previous values. |
| Confirmed rate and revision | Nondefault saved rates determine the equivalent on reads. Correcting a Category and rate updates the equivalent and preserves prior values. Stale and unauthorized writes are rejected. |
| Existing Income regression cases | Receipt month, Workspace access, role changes, atomic rollback and concurrent correction/deletion continue to work. |

- Final checks passed all 62 tests, TypeScript checking, and the production build.
- Local Chromium walkthroughs used the migrated demo D1 database. They verified required category selection, live conversion and rate changes, recording, saved rows/details, correction history, Viewer read-only display, and Arabic digit normalization. The form and ledger were compared with the Lovable screenshots at 1280px desktop and 360px phone widths in English and Arabic.
- An Expense walkthrough verified the shared category picker and 10.00 USD conversion preview after the review fixes. The UI verification entries were removed from the demo database. [Reference screenshots](../../design/screenshots/)

## 6. What this changes for later work

Ticket 02 can project the categorized Income and saved-rate equivalent onto the common Transaction read model. The distinct Income Category identifiers make category filtering safe when the combined ledger contains Income and Expense categories with the same display label. Ticket 03 will extend the monthly Income view into full filtered history. The architectural reason for retaining source identities is recorded in [ADR 0006](../../adr/0006-share-transaction-read-model.md).

## 7. Risks, shortcuts, and uncertainties

- The migration was applied locally. Hosted deployment and hosted browser verification remain pending.
- Older cached clients that submit Income without a Category will receive the new validation error. The current form sends the required category.
- The browser walkthroughs were one-off checks using responsive Chromium viewports. Worker tests are the repeatable regression coverage. Physical phones were outside these checks.

## 8. Concepts to know before changing the code

- **Income Category** describes the source of received money. Its stable ID is stored independently of its English or Arabic label. Uncategorized is a legacy value for previously recorded Income.
- **Income Rate** is the confirmed LBP per USD rate. Each entry's USD equivalent is derived using this saved value.
- **Correction** is a revision-protected update. The previous Category joins the same Correction record as any other changed fields, and the original Recorder is retained.
- The browser picker is reusable across distinct category catalogs. The Worker validates the submitted category independently of the browser.

## 9. Quiz

1. What USD equivalent does a receipt of 900,000 LBP at 90,000 LBP per USD contribute?
2. What happens to the Category of Income recorded before this ticket?
3. If a member changes Salary to Freelance and corrects the rate, where can someone review the previous values?

### Answers

1. 10.00 USD, using the confirmed rate.
2. It is shown as Uncategorized until a correction assigns a predefined Income Category.
3. On the saved entry's Correction history, with the editor and time of the change.
