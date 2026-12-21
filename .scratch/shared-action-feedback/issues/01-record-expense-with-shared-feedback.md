# 01 — Record an Expense with shared feedback

[Feature spec](../spec.md)

**What to build:** Establish the reusable animated top-center success message and centered error dialog, exercising both through the normal Expense entry workflow. Provide an appropriate recovery path when the outcome of a write is uncertain.

**Blocked by:** None.

**Status:** ready-for-agent

Product owner approved the feature and ticket breakdown. Complete and reviewed.

## Acceptance Criteria

- [x] Introduce shared production feedback primitives following prototype C. A successful Expense save shows the animated checkmark, an action-specific confirmation and relevant Expense context at the top center of the page after the confirmed save. The saved detail and existing data refreshes remain available while the message is visible.
- [x] Success dismisses automatically after 2.2 seconds and can be dismissed immediately. A subsequent success replaces the previous one and restarts dismissal. A centered error or warning takes priority over an existing success message. The success message is non-blocking, accessible to assistive technology and respects reduced-motion preferences.
- [x] For a rejected save, show a localized centered error dialog with an operation-specific explanation and applicable recovery action. Preserve the authorized member's unfinished Expense details, including original amount, currency, rate, Category, date, Note and Payer. Keep individual field validation beside its inputs. Dismissing an error restores the relevant form and focus. Billing Months are supported through the existing record API and the current form has no Billing Months input.
- [x] When a connection interruption leaves the result of an Expense save uncertain, explain the uncertainty and provide a way to review current records before another attempt, retaining the authorized member's draft. Exercise a write that committed before its response was lost. Prevent automatic resubmission, distinguish confirmed success or rejection from uncertainty, and avoid claiming a successful or failed save without evidence.
- [x] Display an appropriate pending state, guard against repeated submission while saving, and retain existing authorization, validation, original monetary values, confirmed Payment Rates, attribution and navigation behavior. Handle stale access and session changes through the established access rules.
- [x] Verify confirmed success, validation, rejected and uncertain writes, dismissal, message replacement and priority, retry/review behavior and restored focus through normal app entry points. Verify rendered prototype C placement and animation against the handoff at desktop and narrow phone widths in English LTR and Arabic RTL, including long messages, keyboard interaction and reduced motion. Run the established tests, TypeScript and production build.

## Design Reference

The product owner selected hybrid prototype C after comparing center, top and mixed variants. The archived source is on branch `prototype/shared-action-feedback` at `e64e277`. [Production design requirements](../../../docs/design/DESIGN_HANDOFF.md#production-design-requirements).

## Comments

Implemented in `5b54c73` and reviewed/refined in `6019c64`. A disposable D1 browser walkthrough reproduced a committed Expense whose response was lost, including repeated transport delivery. The submission identifier is scoped to the Workspace and Recorder. Migration `0017` retains an opaque key atomically with the write, so a delayed replay cannot recreate a deleted Expense. The recovery dialog can locate the precise saved Expense and route to its details. Standards and Spec re-reviews found no remaining blocking implementation findings.

All 98 application tests, TypeScript and production build passed. Browser checks used the normal local Expense flow against a disposable in-memory D1 database at desktop and phone widths in both languages. Verified confirmed success, timed and manual dismissal, successive message replacement and error priority, invalid input, definite rejection, preserved draft, Escape and restored focus, uncertain committed responses, exact record reconciliation, narrow review scrolling/keyboard focus and reduced motion. Migration `0017` was applied to the local development database. The existing Expense form deliberately omits Billing Months, as documented in the original Expense entry learning note. The server's existing Billing Months input and correction behavior remain supported. [Learning note](../../../docs/tickets/shared-action-feedback/01-record-expense-with-shared-feedback.md)
