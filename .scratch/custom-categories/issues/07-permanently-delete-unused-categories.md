# 07: Permanently delete unused Categories

[Feature spec](../spec.md)

**What to build:** An Owner can confirm permanent deletion of an unused predefined or custom Category, including an archived Category. The management screen explains when deletion is unavailable, and current and historical financial references stay intact.

**Blocked by:** 06 — Archive and restore Categories.
**Status:** ready-for-agent

Product owner approved implementation. Complete and reviewed.

## Acceptance Criteria

- [x] Show the available permanent delete action for active or archived predefined and custom Expense and Income Categories when there are no current Transaction or retained Correction references and at least one active Category of the type will remain. Show a localized confirmation identifying the Category and retain the catalog if the Owner cancels.
- [x] Block permanent deletion when any current Expense or Income entry references the Category, including a legacy Voided Expense. Also block deletion when a previous Category assignment exists in a retained Correction, even when the displayed current association count is zero. Explain which eligibility condition prevents deletion so the Owner can choose an available management action.
- [x] When the related financial entries and Correction histories are permanently removed through existing deletion rules, their references cease to block Category deletion. Verify a Category can then be removed if it meets the minimum active count requirement. Enforce eligibility against all current Workspace data at the time of the confirmed request.
- [x] Enforce the active Owner role, Workspace scope, reference checks and minimum active count atomically with deletion. Reject deletion of the last active Category of either type and coordinate deletion with concurrent record creation, Correction and lifecycle operations to prevent dangling references. A failed or repeated operation leaves the catalog and financial records consistent.
- [x] After successful deletion, refresh the management catalog, association counts, pickers, historical filter options and Expense recognition so deleted Categories are unavailable. A stale open form attempting a newly invalid assignment receives a localized error, refreshed choices and retained draft. Existing remaining financial records, Correction references and exact reporting totals are preserved.
- [x] Exercise deletion eligibility, active and archived states, both Category types, unused starters, current and historical references, legacy Voids, minimum active count, unauthorized and cross-Workspace calls and competing writes through local Worker and D1 tests. Verify confirmation, cancellation, blocked action explanations, successful deletion, stale form and refreshed choices on desktop and mobile in English and Arabic. Run the established tests, type checking and production build.

## Comments

Implemented in `562d8b8`. Both independent standards and spec reviews found no remaining material issues. The shared deletion blocker checks current Transaction references, retained Correction assignments and minimum active counts, and the same expression guards the atomic deletion statement. The full suite passed 96 tests, TypeScript and the production build. Headless Edge checks using the built client, local Worker and disposable in-memory D1 verified confirmation, cancellation, current and historical blockers, active starter and archived custom Income deletion, stale confirmation after a new reference, deleted historical filter recovery, stale Expense draft availability validation and refreshed recognition, and the last-active explanation. Responsive Settings and confirmation screens were inspected in English and Arabic against approved design patterns. The temporary browser harness and profile were removed. [Learning note](../../../docs/tickets/custom-categories/07-permanently-delete-unused-categories.md)
