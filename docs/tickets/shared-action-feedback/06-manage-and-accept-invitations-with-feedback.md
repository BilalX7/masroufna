# Ticket 06 — Manage and accept invitations with shared feedback

## 1. What this ticket delivers

The Owner receives action-specific success feedback when creating, copying and withdrawing Workspace Invitations. The created private link remains available in Members after the success message dismisses, and a clipboard failure provides a manual selection and copying path. Withdrawal requires a centered warning with the recipient and its effect.

Verified recipients can accept Pilot or Workspace Invitations and see localized success after entering the intended Workspace. Rejected and uncertain outcomes use the existing identity and invitation lifecycle rules with centered explanations and recovery.

The implementation is in `14504cd`, based on `249d2a3`. Review fixes are in `40702d0` and `8614c51`. [Ticket 06](../../../.scratch/shared-action-feedback/issues/06-manage-and-accept-invitations-with-feedback.md) · [Feature spec](../../../.scratch/shared-action-feedback/spec.md) · [Design handoff](../../design/DESIGN_HANDOFF.md#production-design-requirements)

## 2. Files changed

| Area | Files | What changed |
| --- | --- | --- |
| Members and invitation management | `src/Members.tsx`, `src/useInvitationManagement.tsx`, `src/WorkspaceInvitationState.tsx` | Uses shared feedback for creation, copying, withdrawal and authoritative review. Preserves the confirmed link and scoped recovery metadata, reconciles Membership and invitation changes, and restores focus and editable drafts. |
| Acceptance | `src/Invitation.tsx`, `src/App.tsx`, `src/components/ActionFeedback.tsx` | Provides centered identity and lifecycle error recovery and transfers confirmed acceptance into the signed-in Workspace with localized success. Publishes the initial success into the mounted live region. |
| Request contracts | `src/api.ts`, `src/copy.ts`, `shared/pilot-invitations.ts`, `shared/workspace-invitations.ts`, `shared/request-errors.ts` | Validates responses, adds submission and acceptance review calls, and localizes their outcomes. |
| Worker | `server/workspace-invitations.ts`, `server/invitation-links.ts`, `server/http.ts`, `server/index.ts`, `server/local.ts`, `server/submission-record-ids.ts`, `server/household-expenses.ts`, `server/workspace-income.ts` | Adds Owner-scoped creation submission replay protection and read-only review, plus verified-recipient acceptance review for both invitation paths. Reuses the existing submission identity derivation for Expense and Income. |
| Verification | `test/household-expenses.test.ts` | Adds two Worker/D1 integration tests covering creation replay and scoped review, and pending and accepted invitation review. |

## 3. How the pieces connect

1. Creating a Workspace Invitation sends a stable submission key. The Worker derives the invitation identity from the key, Owner and Workspace, and generates a random private token whose hash is stored. Retaining invitation rows enables replay protection with the existing schema.
2. If the response is interrupted, the Owner reviews that exact submission. A missing submission can be explicitly retried with the same key. If a pending invitation was created and its private link was lost, the Owner can withdraw it before generating another. Confirmed responses leave the generated link in the active Workspace's invitation provider. Unresolved submission metadata is scoped to the Workspace and member in session storage for recovery after navigation or reload.
3. Withdrawal checks the current pending state on the Worker. The shared warning identifies the recipient, and confirmation requires an explicit `withdrawn: true` acknowledgement for success. Rejected stale or uncertain requests reconcile the authoritative roster. A generated link that is already accepted or otherwise unavailable is cleared.
4. Both invitation acceptance paths retain the existing verified identity, expiry, withdrawal, one-active-Membership and repeat-acceptance rules. A read-only review uses the same lifecycle resolver to distinguish a still-pending invitation from current access granted by that exact invitation. The recipient explicitly enters the Workspace after current access is confirmed. [Pilot invitation learning note](../workspace-and-permissions/02-accept-pilot-invitation-and-record-expense.md) · [Workspace invitation learning note](../workspace-and-permissions/03-invite-editor-or-viewer-from-members.md)
5. The success host opens the accepted Workspace with its normal 2.2-second message lifecycle. A resolved clipboard write displays copy success, and a rejected write leaves the link available and restores selection for manual copying. [Ticket 05](05-manage-membership-access-with-feedback.md)

## 4. Review

### Standards

The review identified an explicitly empty submission key, the scope and lifetime of unresolved invitation creation, initial live-region announcements, and the shared submission module's name. The fixes validate supplied keys, retain scoped metadata through reload and links through same-Workspace navigation, publish acceptance feedback after the live region mounts, and rename the shared module. Follow-up review identified a confirmed rejection that could leave a remounted Members form blocked. The provider now delivers that rejection with the original draft and releases review gating.

### Spec

The review found that late creation responses could discard the generated link, roster review could leave a stale invitation or Member, review and account-switch focus needed explicit recovery, and the recovered invitation needed to match its locked recipient and role. Follow-up identified a locked invalid draft after a definitive validation rejection on retry. These issues were corrected and exercised in the browser. The targeted final reviews found no further material issues.

## 5. Verification

All 101 tests, TypeScript and the production build passed. The two new Worker/D1 tests use the established request boundary and exercised concurrent replay, cross-Workspace review scoping, pending and accepted invitation review, wrong identity, expiry, withdrawal and existing Membership. The disposable browser walkthrough covered link retention, confirmed creation and withdrawal, dismissal and cancellation, rejected requests, lost responses, retry with the same key, reload and late response recovery, both acceptance types, repeated acceptance, invalid or expired links, current identity revalidation, focus, Escape and reduced motion. English LTR and Arabic RTL feedback was checked at 1280 px desktop and 390 px phone widths against prototype C and the handoff. Headless Edge rejected system clipboard access, so the successful branch was verified with a controlled resolved Clipboard API response and fallback with denied and rejected clipboard access.
