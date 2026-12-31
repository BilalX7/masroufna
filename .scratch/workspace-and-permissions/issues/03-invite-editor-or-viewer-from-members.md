# 03: Invite an Editor or Viewer from Members

**What to build:** Let the Owner invite someone to their Workspace from Members. The Owner enters an email, selects Editor or Viewer, and gets a private link to share. The recipient signs in and joins with the assigned access.

**Blocked by:** 02: Accept a Pilot Invitation and record an Expense.

**Status:** resolved

- [x] Members shows the Owner the current members, their roles, and pending Workspace Invitations. The Owner can create an invitation for an email and an Editor or Viewer role, copy its private link, and withdraw an unused invitation.
- [x] The server authorizes invitation management only for the Owner of the issuing Workspace. An Editor, Viewer, or Owner of another Workspace cannot manage its invitations.
- [x] The intended recipient accepts with the verified invited email and opens the issuing Workspace with the assigned role. An invited Editor can record an Expense. An invited Viewer can read it under the read-only rules.
- [x] The invitation expires and allows one successful acceptance. An expired or withdrawn link, wrong email, or conflicting active Workspace leaves access intact. Concurrent acceptance of invitations to different Workspaces can leave only one active Membership. A retry of a successful acceptance returns the recipient's current access when it is still valid.
- [x] Verify invitation management, acceptance, and the assigned permissions through server requests against local D1. Walk through Members and invitation acceptance in English LTR and Arabic RTL on mobile and desktop. Use Lovable's shell, typography, surfaces, and interaction patterns for the proposed Members screen.

## Comments

Implemented in `805296a` and reviewed against `e063b7e`. The review corrected the invitation expiry and heading typography, aligned the icons with Lovable, and reused the shared invitation route prefix. Local D1 tests and the English and Arabic browser walkthrough passed. Hosted sign-in rehearsal remains in Ticket 05. [Learning note](../../../docs/tickets/workspace-and-permissions/03-invite-editor-or-viewer-from-members.md)
