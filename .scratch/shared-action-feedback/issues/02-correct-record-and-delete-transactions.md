# 02 — Correct, record and delete Transactions with shared feedback

[Feature spec](../spec.md)

**What to build:** Extend shared feedback to Expense Corrections, Income entry and Corrections, and permanent deletion of both Transaction types, using the shared warning experience for existing deletion confirmations.

**Blocked by:** [01 — Record an Expense with shared feedback](01-record-expense-with-shared-feedback.md).

**Status:** ready-for-agent

Product owner approved the feature and ticket breakdown.

## Acceptance Criteria

- [ ] Show top-center action-specific success after confirmed Expense Correction, Income entry, Income Correction and Expense or Income deletion through the existing normal form, detail and ledger entry points. Reuse the shared success lifecycle and retain existing navigation, ledger refresh, selected month, financial totals and historical attribution.
- [ ] Use the shared centered warning appearance for permanent Expense and Income deletion. Present the existing reviewed amount, date, Category, relevant Note and operation-specific deletion effects. Preserve the reviewed revision checks and existing cancellation and conflict behavior. Require explicit confirmation before submitting; cancelling leaves the record intact.
- [ ] Keep pending states and duplicate-submission protection during writes. Show contextual centered error feedback and existing recovery for failed Corrections and deletions. In the event of stale records, refresh or review the current revision before resubmission. Preserve authorized drafts and avoid blind retries when the outcome is uncertain.
- [ ] Keep field validation local and enforce the existing role, Workspace, original amount, saved rate, Income Date, Payment Date and Correction rules. Permanent deletion continues to remove the records and history specified by the existing feature requirements. Deletion success appears only after confirmation from the operation.
- [ ] Verify record, Correction and Delete across both Transaction types and currencies, history and detail entry points, cancellation, repeated submit, stale/revision conflict, rejected or uncertain responses and access changes. Verify saved records, historical values, totals and feedback through the existing Worker/D1 boundary and local browser. Check bilingual desktop and mobile layouts, keyboard focus and reduced motion against prototype C and the handoff. Run the established tests, TypeScript and production build.
