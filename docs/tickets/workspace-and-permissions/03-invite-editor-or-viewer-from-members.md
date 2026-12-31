# Ticket 03 — Invite an Editor or Viewer from Members

## 1. What this ticket delivers

The Workspace Owner can see current Members and pending Workspace Invitations, issue a link to a specific email address, and withdraw a pending link. The recipient signs in with the invited email and joins the Owner’s Workspace. An Editor can record Expenses. A Viewer can see shared Expenses and their history with read-only access. [Ticket 03](../../../.scratch/workspace-and-permissions/issues/03-invite-editor-or-viewer-from-members.md) · [Workspace and permissions spec](../../../.scratch/workspace-and-permissions/spec.md)

The implementation commit is `805296a`, based on `e063b7e` from Ticket 02. The follow-up commit records the review fixes and verification. Members is a new screen that uses Lovable’s shell, typography, card surfaces, and navigation patterns. Invitation acceptance reuses the Pilot Invitation layout. [Design handoff](../../design/DESIGN_HANDOFF.md) · [Ticket 02 learning note](02-accept-pilot-invitation-and-record-expense.md)

## 2. Files changed

| Area | Files | What changed |
| --- | --- | --- |
| Storage | `db/migrations/0007-workspace-invitations.sql` | Adds Workspace-scoped invitations with the chosen role, expiry, token hash, withdrawal time, and accepted Membership reference. |
| Invitation rules | `server/workspace-invitations.ts`, `server/invitation-links.ts`, `server/pilot-invitations.ts` | Authorizes the Owner, issues and withdraws invitations, and accepts them atomically. Shares token hashing and acceptance recovery with Pilot Invitations. |
| Requests | `server/http.ts`, `server/index.ts`, `server/local.ts`, `shared/workspace-invitations.ts`, `src/api.ts` | Makes Members and invitation actions available through the same hosted and local Worker boundaries. The local adapter supplies fixed demo recipients. |
| UI | `src/Members.tsx`, `src/Invitation.tsx`, `src/App.tsx`, `src/components/AppNavigation.tsx`, `src/copy.ts`, `src/styles.css` | Adds localized Owner navigation, a role roster, the invitation form and clipboard action, and recipient sign-in and recovery. |
| Verification | `test/household-expenses.test.ts` | Covers the invitation lifecycle, current access on retry, role permissions, competing claims, rollback, and the legacy-data upgrade. |

## 3. How the pieces connect

1. The Worker looks up the caller’s active Membership and derives the issuing Workspace from that Membership. Creating or withdrawing a link requires its Owner role. The pending list contains the recipient, role, and expiry. The generated token is returned at creation and D1 keeps its hash.
2. The shared link carries the token in the URL fragment. The browser stores it in the same tab through sign-in, removes it from the address bar, and submits it when the recipient accepts. The Worker matches it to the email in the verified sign-in identity.
3. D1 evaluates expiry at write time and inserts the Membership and claims the invitation in one batch. The existing unique active sign-in index enforces one Workspace per account. If an accepted recipient tries again, the Worker returns their current role while the Membership associated with the invitation is still active.
4. The Expense endpoints load the active Membership on each request. Editors use the usual Expense and Payment writes. Viewers can read the records and preserved Correction history. [Expense storage ADR](../../adr/0003-store-expenses-and-payments-separately.md) · [Correction history ADR](../../adr/0004-preserve-values-on-correction.md)

The seven-day lifetime matches Pilot Invitations (**inferred**). The Owner copies the link from the creation confirmation, when the raw token is available. Hosted recipients must also be allowed by the Cloudflare Access policy. [Workspace Invitation instructions](../../../README.md#workspace-invitations) · [Hosted pilot ticket](../../../.scratch/workspace-and-permissions/issues/05-verify-hosted-pilot-with-sample-records.md)

## 4. Review

### Standards

- Invitation expiry dates lacked LTR direction and tabular numerals. The expiry element now applies both.
- Members and invitation headings lacked the handoff’s language-specific letter spacing. The screens now use the prescribed English tracking and zero Arabic tracking.
- Invite and copy icons lacked the handoff’s Lucide stroke width. The Members icons now use the prescribed stroke.
- The review flagged the withdrawal route’s repeated URL literal as a maintainability concern. Routing now derives the withdrawal path from the shared prefix.

### Spec

The review independently flagged the expiry formatting and Arabic heading spacing. Both were corrected. Four findings were reported for Standards and two for Spec. The expiry formatting was the most consequential finding in both reviews.

## 5. Verification

All 41 tests, TypeScript, and the production build passed. The D1 migration applied in the isolated local walkthrough and was included in the legacy-record regression test. Chromium exercised Members, link creation and clipboard, recipient acceptance, Editor entry, Viewer access, wrong-account recovery, and withdrawal. The walkthrough used 360 px and 1440 px in English LTR and Arabic RTL. The rendered screens were compared with the saved Lovable screenshots and the published mobile Settings layout.
