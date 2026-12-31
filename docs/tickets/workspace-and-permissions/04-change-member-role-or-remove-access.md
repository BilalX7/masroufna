# Ticket 04 — Change a member’s role or remove access

## 1. What this ticket delivers

The Workspace Owner can open **Manage access** from a Member’s row, switch them between Editor and Viewer, or confirm removal. The active roster reflects changes after saving. The server uses the member’s current access on each request, including requests from an open session. Continuing Members can still see the removed member’s Expense history and attribution. [Ticket 04](../../../.scratch/workspace-and-permissions/issues/04-change-member-role-or-remove-access.md) · [Workspace and permissions spec](../../../.scratch/workspace-and-permissions/spec.md)

The implementation commit is `6acaab3`, based on `2cef809` from Ticket 03. The follow-up commit records the review fixes and verification. The management dialog uses the existing Members surface, semantic colors, and native confirmation pattern. Confirming removal gives the Owner a chance to check the target member (**inferred**). [Ticket 03 learning note](03-invite-editor-or-viewer-from-members.md) · [Design handoff](../../design/DESIGN_HANDOFF.md)

## 2. Files changed

| Area | Files | What changed |
| --- | --- | --- |
| Membership | `server/workspace-memberships.ts`, `server/workspace-invitations.ts`, `server/http.ts` | Reuses the Owner check for member and invitation management. The member endpoints can update an active Editor or Viewer in the same Workspace and deactivate that Membership on removal. |
| Expenses | `server/household-expenses.ts`, `shared/expenses.ts` | Checks current writer access and new Payer eligibility in the write batch. History keeps former Recorders available through their existing records. |
| Members screen | `src/Members.tsx`, `src/MemberAccessAction.tsx`, `src/copy.ts` | Adds bilingual role selection, removal confirmation, and roster updates. |
| Open sessions | `src/App.tsx`, `src/api.ts`, `src/ExpenseForm.tsx`, `shared/request-errors.ts` | Refreshes client access on Expense responses and focus. An open form refreshes its Payer options after a stale selection is rejected and keeps the other draft fields. |
| Verification | `test/household-expenses.test.ts` | Exercises current roles, Owner protection, Workspace isolation, historical attribution, and Membership changes that reach D1 before an in-flight Expense write. |

## 3. How the pieces connect

1. The verified identity resolves to the Owner’s active Membership. The update scopes the target by that Workspace and limits changes to active Editor and Viewer roles. These conditions protect the sole Owner and keep an inactive Membership from being reactivated by a later role change.
2. Removal sets the Membership’s active flag to zero. The ID remains available to Expenses, Payments, and Corrections. History can still resolve the original Recorder and filter to that member’s Expenses. [Expense and Payment storage ADR](../../adr/0003-store-expenses-and-payments-separately.md) · [Correction history ADR](../../adr/0004-preserve-values-on-correction.md)
3. Expense record, Correction, and deletion check the writer in the same D1 batch as the write. A new Payer must be active when the write commits. A Correction can keep the Payer already stored on the Payment, including a former member. The existing revision check still protects confirmed deletion. [Payment amount and rate ADR](../../adr/0001-preserve-payment-amounts-and-rate.md) · [Confirmed deletion ADR](../../adr/0005-permanently-delete-expenses.md)
4. The browser refreshes the active role and Payer list while the app is open. A demoted Editor loses the write actions. A removed member leaves the private screens when access is checked. When a Payer is removed in another session while a form is open, a rejected write refreshes the choices and lets the person choose an active Payer.

## 4. Review

### Standards

- The review found that the allowed Expense writer roles were listed separately in the session check and SQL. The follow-up uses a single role declaration for both and for Recorder eligibility.
- The review flagged button press feedback. The management buttons inherit it from the Members page stylesheet. Chromium confirmed the Save role button scales on press, so the shared CSS remains in use.

### Spec

The review found that a removed Payer could still appear in an open form after the server rejected the save. The follow-up refreshes the session when this rejection occurs and requires an available Payer before resubmission. The rest of the draft stays in the form.

Two Standards findings were reported. The repeated writer-role policy was the actionable Standards finding. The stale Payer was the only Spec finding.

## 5. Verification

All 45 tests, TypeScript, and the production build passed. The local D1 requests verified promotion, demotion, removal, continued historical access, and write-time checks under concurrent Membership changes. The Chromium walkthrough exercised the same open session before and after role changes, cancel and confirm removal, historical Recorder filtering, a Correction retaining the former Payer, and recovery from a rejected stale Payer. The Members layout and dialogs were checked against the Lovable handoff at 360 px and 1440 px in English LTR and Arabic RTL.
