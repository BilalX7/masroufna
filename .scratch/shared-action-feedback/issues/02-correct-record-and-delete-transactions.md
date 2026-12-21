# 02 — Correct, record and delete Transactions with shared feedback

[Feature spec](../spec.md)

**What to build:** Extend shared feedback to Expense Corrections, Income entry and Corrections, and permanent deletion of both Transaction types, using the shared warning experience for existing deletion confirmations.

**Blocked by:** [01 — Record an Expense with shared feedback](01-record-expense-with-shared-feedback.md).

**Status:** ready-for-agent

Product owner approved the feature and ticket breakdown. Complete and reviewed.

## Acceptance Criteria

- [x] Show top-center action-specific success after confirmed Expense Correction, Income entry, Income Correction and Expense or Income deletion through the existing normal form, detail and ledger entry points. Reuse the shared success lifecycle and retain existing navigation, ledger refresh, selected month, financial totals and historical attribution.
- [x] Use the shared centered warning appearance for permanent Expense and Income deletion. Present the existing reviewed amount, date, Category, relevant Note and operation-specific deletion effects. Preserve the reviewed revision checks and existing cancellation and conflict behavior. Require explicit confirmation before submitting; cancelling leaves the record intact.
- [x] Keep pending states and duplicate-submission protection during writes. Show contextual centered error feedback and existing recovery for failed Corrections and deletions. In the event of stale records, refresh or review the current revision before resubmission. Preserve authorized drafts and avoid blind retries when the outcome is uncertain.
- [x] Keep field validation local and enforce the existing role, Workspace, original amount, saved rate, Income Date, Payment Date and Correction rules. Permanent deletion continues to remove the records and history specified by the existing feature requirements. Deletion success appears only after confirmation from the operation.
- [x] Verify record, Correction and Delete across both Transaction types and currencies, history and detail entry points, cancellation, repeated submit, stale/revision conflict, rejected or uncertain responses and access changes. Verify saved records, historical values, totals and feedback through the existing Worker/D1 boundary and local browser. Check bilingual desktop and mobile layouts, keyboard focus and reduced motion against prototype C and the handoff. Run the established tests, TypeScript and production build.

## Comments

Implemented in `63dd0dc`, with review fixes in `b83a69c` and contextual Income access copy in `1adb64e`. The shared submission lookup and replay protection now support Income, with migration `0018`. Corrections preserve draft values while presenting current records and let the member explicitly adopt the reviewed revision or discard the draft and view the current record. Permanent Delete requires confirmation and a successful response declaring `deleted: true`. Uncertain outcomes require authoritative review before another attempt. Standards and Spec follow-up reviews found no remaining blocking defects.

All 99 tests, TypeScript and production build passed. The disposable D1 browser walkthrough covered Expense and Income in both currencies, record, Correction and Delete through detail and ledger paths, cancellation, a repeated click, stale corrections with draft retention, stale deletion, locally rejected Payment Date, committed writes with lost responses, malformed deletion response, exact Income submission recovery, and a Member demoted to Viewer while an Expense form was open. Desktop and mobile warnings and error dialogs were compared with prototype C in English and Arabic, including focus, Escape and reduced motion. The local Income submission-key migration applied successfully. [Learning note](../../../docs/tickets/shared-action-feedback/02-correct-record-and-delete-transactions.md)
