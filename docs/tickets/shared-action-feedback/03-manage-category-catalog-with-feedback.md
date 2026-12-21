# Ticket 03 — Manage the Category Catalog with shared feedback

## 1. What this ticket delivers

The Owner receives action-specific success messages for creating, customizing, archiving, restoring and permanently deleting Expense and Income Categories in Settings. Archive and Delete require a centered warning identifying the Category and explaining the consequences. Failed operations open a centered error with recovery available from the current catalog.

The implementation is in `608062a`, based on `ead3b0a`. Review fixes are in `e97802c` and `d453b68`. The same commits implement Ticket 04. [Ticket 03](../../../.scratch/shared-action-feedback/issues/03-manage-category-catalog-with-feedback.md) · [Feature spec](../../../.scratch/shared-action-feedback/spec.md) · [Design handoff](../../design/DESIGN_HANDOFF.md#production-design-requirements)

## 2. Files changed

| Area | Files | What changed |
| --- | --- | --- |
| Catalog | `src/CategoryCatalog.tsx` | Adds explicit Archive and Delete confirmation, direct Restore, pending guards, success and contextual errors. Refreshes the catalog after confirmed changes or failed operations. |
| Category form | `src/CategoryForm.tsx` | Confirms the saved Category, preserves form fields on failure, and displays localized creation and customization feedback. |
| Recovery | `src/CategoryActionFeedback.tsx`, `src/WorkspaceCategories.tsx` | Reads the authoritative catalog after uncertain outcomes. Keeps an unresolved form save within the Workspace session after the form closes. |
| Shared UI and request | `src/components/ActionFeedback.tsx`, `src/components/action-feedback.css`, `src/api.ts`, `src/copy.ts` | Reuses centered feedback, adds warning support, validates the explicit deletion acknowledgement and provides bilingual action labels. |

## 3. How the pieces connect

1. In Settings, Archive and Delete capture the selected Category in a warning. The Owner confirms before the existing API writes to D1. Restore submits directly. Pending controls prevent repeated submission. A confirmed result refreshes the shared catalog and produces action-specific feedback.
2. The Worker still enforces Owner access, unique effective names, stable identities, current and historical references, and the minimum active count at write time. For example, a new Expense created after a Delete confirmation opens causes the Delete to fail, and the refreshed row shows its new reference. [Category identity ADR](../../adr/0007-preserve-category-identities-and-references.md)
3. If a response is lost, the recovery dialog reads the current catalog. The Owner can inspect matching Categories and explicitly return to the catalog or draft. An exact matching Category can be used from an uncertain save, with feedback that it was found in the catalog.

## 4. Review

**Standards.** The review identified stale catalog updates after navigation, premature disappearance of a message attached to a closed dialog, missing inline icon and color errors, and warning backdrop dismissal. The changes refresh the provider independently of Settings, keep the success message visible for its lifecycle, restore adjacent validation and require an explicit confirmation decision. The follow-up identified the need to prioritize an active warning or error over a late success, addressed in `d453b68`.

**Spec.** The review found that recovery could imply an unverified write succeeded, that closing a form could bypass the pending review, and that a disabled Save button could receive attempted focus after access changed. These issues were fixed with accurate recovery feedback, Workspace-scoped pending review and an enabled Cancel fallback. The follow-up found no remaining material spec defects.

## 5. Verification

All 99 established tests, TypeScript and the production build passed. The disposable local Worker/D1 walkthrough covered Expense and Income creation, rename and appearance changes, duplicate-name rejection and recovery, Archive cancellation and confirmation, Restore, eligible Delete, a concurrent reference blocking Delete, a lost creation response and a malformed deletion acknowledgement. Bilingual desktop and narrow phone feedback was visually compared with prototype C and the design handoff.
