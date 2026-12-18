# 01: Categorize Income and show its USD equivalent

[Feature spec](../spec.md)

**What to build:** Owners and Editors can categorize Income and see the USD equivalent of LBP Income during entry and after saving.

**Blocked by:** None.

**Status:** ready-for-agent

Product owner approved implementation. Complete and reviewed.

## Acceptance Criteria

- [x] New Income requires one valid Category from the approved starter list, with bilingual labels and the existing Category picker design. USD and LBP entries preserve their original values.
- [x] An additive migration preserves every existing Income entry, original amount, currency, Income Rate, Recorder, revision, and Correction history. Old uncategorized entries remain readable and may be categorized during a Correction.
- [x] Correcting Income preserves the previous Category and attribution in the existing atomic Correction history, including a move from Uncategorized. Invalid Category values and unauthorized changes are rejected.
- [x] Entering 900,000 LBP at a rate of 90,000 displays a live $10.00 equivalent. Changing the amount or rate refreshes the preview. The saved row and details use the confirmed rate, including after reread or a default-rate change.
- [x] Verify existing Income create, correction, deletion, membership, and stale revision behavior through local Worker and D1 tests. Compare the picker, form and amounts in English and Arabic at desktop and mobile widths with the approved Expense interaction patterns.

## Comments

Implemented in `04070c2` and repaired the standards findings in `6a36dff`. The Spec review found no issues. The Standards review identified hardcoded Category colors and duplicated conversion preview markup. Both were addressed and rechecked. All 62 tests, type checking, production build, and the local Chromium walkthroughs passed. Applied the additive migration to the local demo database and removed the temporary UI test entries. [Learning note](../../../docs/tickets/transaction-ledgers/01-categorize-income-and-show-conversion.md)
