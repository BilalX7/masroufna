# 06 — Manage and accept invitations with shared feedback

[Feature spec](../spec.md)

**What to build:** Use shared feedback for creating, copying, withdrawing and accepting invitations, preserving the link and existing verified identity and invitation lifecycle workflows.

**Blocked by:** [05 — Manage Membership access with shared feedback](05-manage-membership-access-with-feedback.md).

**Status:** ready-for-agent

Product owner approved the feature and ticket breakdown.

## Acceptance Criteria

- [ ] A confirmed Workspace Invitation creation displays top-center success while keeping its returned invitation link visible and available for copying after the success message dismisses. Preserve its existing email, role, pending roster updates and focus/selection behavior. Retain unfinished input on failure and handle uncertain invitation creation through appropriate review before another attempt.
- [ ] Display copy success only after clipboard writing succeeds. If clipboard writing fails, explain the failure and select or preserve the generated link for manual copying. The link remains accessible while feedback appears or dismisses.
- [ ] Require a centered warning identifying the recipient and explaining the effect before withdrawing a pending Workspace Invitation. Cancellation retains the pending invitation, and confirmed withdrawal shows action-specific success and updates the roster. Handle an already-used, expired or unavailable invitation through existing refresh and error paths.
- [ ] Confirmed Pilot Invitation and Workspace Invitation acceptance display localized top-center success upon entering the intended Workspace. Preserve the existing verified recipient identity, one-active-Membership rule, role assignment and acceptance retry behavior. Show contextual errors and recovery for incorrect email, invalid/expired/withdrawn invitations, already-active Membership and uncertain requests. Preserve appropriate existing options to change account, continue to an existing Workspace or request a fresh invitation.
- [ ] Verify invitation creation, manual and timed message dismissal, clipboard success and fallback, withdrawal cancellation and confirmation, successful acceptance of both invitation types, wrong identity, expiry, withdrawal, repeated acceptance and cross-Workspace authorization through normal local UI and existing Worker/D1 checks. Check desktop and phone layouts, English LTR and Arabic RTL, keyboard navigation, focus and reduced motion against prototype C and the handoff. Run the established tests, TypeScript and production build.
