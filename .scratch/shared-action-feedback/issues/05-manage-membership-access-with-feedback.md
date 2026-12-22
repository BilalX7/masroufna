# 05 — Manage Membership access with shared feedback

[Feature spec](../spec.md)

**What to build:** Adapt the existing Member Access workflow to shared success, error and confirmation feedback when an Owner changes or removes another member's access.

**Blocked by:** [02 — Correct, record and delete Transactions with shared feedback](02-correct-record-and-delete-transactions.md).

**Status:** ready-for-agent

Product owner approved the feature and ticket breakdown. Complete and reviewed.

## Acceptance Criteria

- [x] Use the existing Members screen and management flow. Confirmed role changes and removal display distinct top-center success messages and update the roster through existing mechanisms. Saving a selected Editor or Viewer role is an explicit action and proceeds without a separate warning.
- [x] Require a centered removal warning that identifies the Member and explains the effect on their access. An explicit confirmation submits removal, and cancelling returns without changing Membership. Show a success message only after the confirmed removal succeeds.
- [x] Present centered contextual error feedback and suitable recovery for rejected, stale or uncertain requests. Refresh current Memberships when necessary and preserve relevant authorized form state and navigation. Prevent repeated submission while awaiting an outcome and avoid duplicate or conflicting feedback.
- [x] Preserve the existing Owner-only permissions, one active Owner rule, Workspace scoping, role effectiveness on subsequent requests and historical attribution after removal. Retain existing behavior when current access changes during an open session.
- [x] Verify changing roles in both directions, cancelling and confirming removal, role/access changes during an open session, rejected and uncertain requests and current Member roster through normal app entry points and existing Worker/D1 checks. Check bilingual responsive warning and results, focus, dismissal and reduced motion against prototype C and the handoff. Run the established tests, TypeScript and production build.

## Comments

Implemented in `11866d2`, with review fixes in `735cfb7`, `01c0272` and `df3d66d`. All 99 tests, TypeScript and the production build passed. The disposable D1 browser walkthrough covered promotion and demotion, removal cancellation and confirmation, concurrent and rejected requests, lost responses, malformed acknowledgement, repeated submission, authoritative roster recovery, session access changes, concurrent invitation reconciliation including late acknowledgements, focus and success dismissal. Rendered feedback was checked in English and Arabic at desktop and phone widths against prototype C and the production handoff. [Learning note](../../../docs/tickets/shared-action-feedback/05-manage-membership-access-with-feedback.md)
