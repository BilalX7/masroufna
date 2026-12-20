# 01: Review monthly Net Cash Flow on Home

[Feature spec](../spec.md)

**What to build:** Workspace members can review the selected month's Income, spending and Net Cash Flow together on the existing Home page, alongside the existing expense breakdown and review. Reuse the shared Transaction calculation contract and the approved Lovable dashboard visual patterns.

**Blocked by:** None (can start immediately). The five Transaction Ledgers tickets are complete.

**Status:** ready-for-agent

Complete and reviewed.

## Acceptance Criteria

- [x] Home retains the current Beirut month default, valid month selection and navigation, and selected-month context when returning from other destinations or Transaction actions. Use the Home heading and Month selector label in both languages.
- [x] The monthly overview includes the emerald spending hero first, Income and Net Cash Flow alongside it on desktop and below it on mobile. Income and spending show converted USD totals and their respective original USD/LBP breakdowns within their cards. The cards are informational.
- [x] All three amounts use the shared exact Transaction summary across the selected month's complete set of active Workspace Transactions. Income counts by Income Date, spending by Payment Date. Use each saved Income Rate or Payment Rate. Show the signed USD Net Cash Flow as returned by the shared calculation, including the independent-rounding example of $10.00 Income, $5.01 spending and $5.00 Net Cash Flow.
- [x] Positive Net Cash Flow displays a signed Surplus in green, negative Net Cash Flow a signed Deficit in coral, and reported zero displays Balanced in a neutral treatment. Labels are localized and distinguish the states by text and color.
- [x] Income-only and spending-only months show their correct figures and zero for the missing direction. Empty and legacy-Void-only months show all three zero totals with a localized empty-state message. Legacy Voided Payments remain reviewable and contribute nothing to financial totals.
- [x] Existing expense Category breakdown, recent Expense details and legacy Void review remain available. The cash flow summary and expense details load and retry independently. Switching months shows loading states, discards stale responses and updates both sections for the new month. Successful create, Correction and Delete operations refresh the appropriate Home figures on return, including a Correction moving a Transaction between months.
- [x] Owner, Editor and Viewer see the same authorized Workspace totals. Existing add and record actions follow role permissions, access changes and Workspace isolation. Home uses the existing global add chooser and dedicated Expense shortcut where applicable.
- [x] Verify through the established local Worker/D1 integration-test seam and browser walkthroughs. Cover saved rates, exact rounding, all matching records beyond a ledger page, month filtering, Corrections and Deletes, Voids, positive/negative/balanced and empty results. Verify the Home overview against the All Transactions summary for the same month and active scope, including independent error/retry and navigation behavior.
- [x] Compare the rendered Home with the Lovable dashboard screenshots and handoff's visual patterns. Verify mobile and desktop layouts, English LTR and Arabic RTL, readable long amounts at narrow widths, and existing record actions. Run the established tests, type checking and production build.

## Comments

Implemented in `6f7162a` and Lovable typography/theme refinements in `b4a4fc1`. All 70 automated tests, type checking and production build passed after the refinements. Local Chromium verified the exact-rounding example, financial states, month and ledger parity, original amounts, independent retry, stale-request handling, create/Correction/Delete, all three Workspace roles, and both languages at desktop and 320px mobile widths. Legacy Void storage and exclusion were covered by existing integration tests, with the Void-only Home presentation verified using a browser fixture. Temporary demo records were removed. The Standards review identified missing Home typography/theme scoping, which was corrected. Both independent reviewers reached a usage limit, so the remaining Spec and Standards checks were completed directly against the reviewed diff, accepted criteria and rendered UI. [Learning note](../../../docs/tickets/monthly-net-cash-flow/01-review-monthly-net-cash-flow.md)

The independent code-review skill was subsequently rerun against `c92ade4`. Standards passed with zero blocking findings and confirmed the typography/theme fix. The reviewer noted minor repeated amount-size expressions and existing CSS-selector coupling, plus a pre-existing date-formatting discrepancy in the Expense list. Spec passed with zero findings or scope creep. Both reviewers confirmed the shared Transaction summary and existing verification covered the approved scope.
