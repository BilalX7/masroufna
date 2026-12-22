# Ticket 05 — Manage Membership access with shared feedback

## 1. What this ticket delivers

The Owner can change a member's role between Editor and Viewer using the existing Manage access dialog. A confirmed role change shows the member and updated role in a top-center success message. Removing a Member requires a centered warning that identifies the person and explains the loss of access and retention of historical Transaction attribution. Confirmed removal updates the roster and displays its own success message.

The implementation is in `11866d2`, based on `ed2e134`. Review fixes are in `735cfb7`, `01c0272` and `df3d66d`. [Ticket 05](../../../.scratch/shared-action-feedback/issues/05-manage-membership-access-with-feedback.md) · [Feature spec](../../../.scratch/shared-action-feedback/spec.md) · [Design handoff](../../design/DESIGN_HANDOFF.md#production-design-requirements)

## 2. Files changed

| Area | Files | What changed |
| --- | --- | --- |
| Member access | `src/MemberAccessAction.tsx` | Uses the shared success, warning and error components. Guards pending operations, retains the role selection and requires review of the current roster after stale or uncertain results. |
| Members screen | `src/Members.tsx` | Applies confirmed changes, restores roster focus when a Member disappears and reconciles authoritative Memberships and pending invitations with local invitation writes completed during review. |
| Request and copy | `src/api.ts`, `src/copy.ts` | Validates the returned Member, removal acknowledgement and roster response. Refreshes session access after authorization failures and provides bilingual, operation-specific feedback. |

## 3. How the pieces connect

1. The Manage access dialog keeps the selected Editor or Viewer role. Save role directly submits the existing PATCH request. Removing access opens the shared warning, with cancellation returning focus to Remove access. A synchronous request guard prevents repeated submission.
2. The Worker continues to enforce active Owner access, Workspace scope and the sole Owner's protection. Removal deactivates the Membership, retaining its identity for historical Expense, Payment, Income and Correction attribution. [Workspace and permissions Ticket 04](../workspace-and-permissions/04-change-member-role-or-remove-access.md) · [Expense and Payment storage ADR](../../adr/0003-store-expenses-and-payments-separately.md) · [Correction history ADR](../../adr/0004-preserve-values-on-correction.md)
3. A confirmed role response must identify the intended Member and requested role. Removal requires an explicit `removed: true` response. After confirmation the existing roster callbacks update the Member list and session access, and the shared feedback host displays success for 2.2 seconds.
4. A rejected request opens a centered explanation. If the outcome is uncertain or the target is unavailable, the Owner must review the current roster before another attempt. The review shows the present role or absence, retains the selected role when it can still be pursued, and reports the authoritative state without claiming that an uncertain write succeeded.
5. The roster review captures the invitation list when the read starts. It applies the returned current Members and pending invitations while retaining locally completed invitation additions or removals since that read began. The session refresh also makes newly discovered Members available as Payers.

## 4. Review

### Standards

The initial review identified field validation association and incomplete validation of the roster's invitation entries. The role selector now links its retained error message using accessible field attributes. The centered dialog communicates the rejected operation and the inline message supports recovery after dismissal. The API validates Member and invitation data, including the expiry date. The targeted follow-up identified a late invitation response that could duplicate a reviewed pending row. The creation callback now merges by invitation ID, verified with the response delayed until after roster review.

### Spec

The review identified possible divergence between the Member roster and session Payer choices, stale invitation data overwriting an in-flight invitation result, and generic uncertainty wording. The fixes refresh session access, distinguish role-change and removal uncertainty, and reconcile the authoritative roster with local invitation changes. A second review identified the need to remove externally accepted invitations from the pending list, addressed in `01c0272`. The final browser walkthrough covered the concurrent invitation cases.

## 5. Verification

All 99 established tests, TypeScript and the production build passed. The browser test first demonstrated that the existing role save had only an inline status. The disposable Worker/D1 browser walkthrough subsequently verified changes in both role directions, cancellation and confirmed removal, repeated submission, stale concurrent removal, rejected saves, committed and uncommitted lost responses, malformed removal acknowledgement, review after closing and reopening, current roster and session Payer choices, and promotion, demotion and removal in an already-open session. It also verified an Owner access change during an open management dialog, manual and timed success dismissal, replacement of successive notices, warning priority, Escape, focus restoration and reduced motion. English LTR and Arabic RTL screenshots at 1280 px and 390 px were compared with prototype C and the handoff.
