# 07: Permanently delete unused Categories

[Feature spec](../spec.md)

**What to build:** An Owner can confirm permanent deletion of an unused predefined or custom Category, including an archived Category. The management screen explains when deletion is unavailable, and current and historical financial references stay intact.

**Blocked by:** 06 — Archive and restore Categories.
**Status:** ready-for-agent

## Acceptance Criteria

- [ ] Show the available permanent delete action for active or archived predefined and custom Expense and Income Categories when there are no current Transaction or retained Correction references and at least one active Category of the type will remain. Show a localized confirmation identifying the Category and retain the catalog if the Owner cancels.
- [ ] Block permanent deletion when any current Expense or Income entry references the Category, including a legacy Voided Expense. Also block deletion when a previous Category assignment exists in a retained Correction, even when the displayed current association count is zero. Explain which eligibility condition prevents deletion so the Owner can choose an available management action.
- [ ] When the related financial entries and Correction histories are permanently removed through existing deletion rules, their references cease to block Category deletion. Verify a Category can then be removed if it meets the minimum active count requirement. Enforce eligibility against all current Workspace data at the time of the confirmed request.
- [ ] Enforce the active Owner role, Workspace scope, reference checks and minimum active count atomically with deletion. Reject deletion of the last active Category of either type and coordinate deletion with concurrent record creation, Correction and lifecycle operations to prevent dangling references. A failed or repeated operation leaves the catalog and financial records consistent.
- [ ] After successful deletion, refresh the management catalog, association counts, pickers, historical filter options and Expense recognition so deleted Categories are unavailable. A stale open form attempting a newly invalid assignment receives a localized error, refreshed choices and retained draft. Existing remaining financial records, Correction references and exact reporting totals are preserved.
- [ ] Exercise deletion eligibility, active and archived states, both Category types, unused starters, current and historical references, legacy Voids, minimum active count, unauthorized and cross-Workspace calls and competing writes through local Worker and D1 tests. Verify confirmation, cancellation, blocked action explanations, successful deletion, stale form and refreshed choices on desktop and mobile in English and Arabic. Run the established tests, type checking and production build.
