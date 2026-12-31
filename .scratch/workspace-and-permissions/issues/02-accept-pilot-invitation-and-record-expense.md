# 02: Accept a Pilot Invitation and record an Expense

**What to build:** Let the pilot operator share a private invitation with an approved person. The recipient signs in with the invited email, opens a Workspace as its sole Owner, and can immediately record an Expense.

**Blocked by:** 01: Open the existing household as a Workspace.

**Status:** resolved

- [x] The pilot operator has a documented way to issue and withdraw an unused Pilot Invitation. Each invitation is tied to one email, expires, and can be accepted successfully once.
- [x] The intended recipient can open the link and sign in with the verified invited email. Acceptance creates the Workspace and its active Owner Membership together and opens the signed-in app. The Owner can record and find an Expense there.
- [x] An uninvited identity, wrong email, expired invitation, or withdrawn invitation cannot create a Workspace. The invitation screen explains how to recover. A failed acceptance preserves any current access and leaves a valid invitation available to its intended recipient.
- [x] A recipient with an active Workspace gets a clear message if they try to create another one. Retries and concurrent acceptances create at most one Workspace and one active Membership for the account. An interrupted write leaves no partial Workspace or consumed invitation.
- [x] Verify invitation and Expense behavior through the server request boundary with a local D1 database. Walk through the invitation and sign-in screens on mobile and desktop in English LTR and Arabic RTL using Lovable's shared layout.

## Comments

Implemented in `4baf186` and reviewed against `6849c6e`. The review moved the expiry check to D1 write time, shared the Membership rules across the two flows, and matched the invitation screen to the Lovable layout and motion. Verified the operator workflow on local D1 and walked through the invitation, recovery, and first Expense on desktop and mobile in both languages. Hosted sign-in rehearsal remains in Ticket 05. [Learning note](../../../docs/tickets/workspace-and-permissions/02-accept-pilot-invitation-and-record-expense.md)
