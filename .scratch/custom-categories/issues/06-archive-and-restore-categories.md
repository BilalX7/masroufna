# 06: Archive and restore Categories

[Feature spec](../spec.md)

**What to build:** An Owner can archive and restore predefined and custom Categories. Archived Categories stop appearing as new assignment choices while existing financial records, filters, spending groupings and historical references remain understandable.

**Blocked by:** 03 — Create and use custom Income Categories; 04 — Recognize custom Expense Categories.
**Status:** ready-for-agent

Product owner approved implementation. Complete and reviewed.

## Acceptance Criteria

- [x] Owners can archive an active Income or Expense Category from Settings. Move it to a searchable Archived section with its current names, icon, color and association count, and provide an action to restore it to the active list. Restore the same stable identity and metadata. Enforce the active Owner role and Workspace boundary for both operations.
- [x] Require at least one active Category of each type. Reject archiving the last active Income or Expense Category, with a localized explanation of the restriction. Enforce this rule atomically across competing lifecycle requests.
- [x] Exclude archived Categories from new Expense and Income assignments and Expense recognition suggestions. Restoring a Category makes it available again. Existing records, legacy Voided Expenses, details, Correction history and type-qualified ledger filters retain their references and current presentation. Keep archived spending in Home's relevant monthly Category breakdown and preserve all financial totals through archiving and restoration.
- [x] In a Correction form, an Owner or Editor can retain the Transaction's existing archived Category while correcting other fields. Selecting a different Category requires an active Category of the correct type. A Transaction assigned to an unrelated archived Category is rejected, and active Category changes continue to record previous values in atomic Correction history.
- [x] An open record or Correction draft with a newly unavailable Category receives a clear validation message when attempting an invalid new assignment, refreshes active choices and retains unfinished details. Coordinate validation and assignment with lifecycle writes so a concurrent archive cannot leave an invalid assignment. Retain existing stale revision and role-change checks. Duplicate-name validation includes archived Categories, so restoration preserves unique labels.
- [x] Verify archive, restore, minimum active count, current and historical references, retained and rejected Correction cases, stale form behavior, matching filters, exact totals, Workspace isolation and competing writes through local Worker and D1 request tests. Exercise the active and Archived sections, form interactions, Home, ledgers and recognition behavior on desktop and mobile in English and Arabic. Run the established tests, type checking and production build.

## Comments

Implemented in `4bfa2cf`, with review refinement `b40fb30` sharing the atomic retained-or-active Category predicate and delayed-batch test helper. Standards and spec re-reviews found no remaining material issues. The full suite passed 92 tests, and the five focused lifecycle and Membership write tests, TypeScript and production build passed after the refinement. Headless Edge checks with the built client, local Worker and disposable in-memory D1 verified archive and restore, Active and Archived search, retained archived Expense and Income Corrections, Home and ledger presentation, stale draft validation, typed and simulated speech recognition, and the minimum active count error. Rendered desktop and phone layouts were checked in English and Arabic against the approved design patterns. The disposable browser test harness was removed. [Learning note](../../../docs/tickets/custom-categories/06-archive-and-restore-categories.md)
