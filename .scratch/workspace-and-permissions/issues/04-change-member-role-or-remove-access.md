# 04: Change a member's role or remove access

**What to build:** Let the Owner switch a member between Editor and Viewer or remove their access from Members. Reflect the updated access on the member's next request while keeping their financial history readable to people who remain in the Workspace.

**Blocked by:** 03: Invite an Editor or Viewer from Members.

**Status:** resolved

- [x] The Owner can switch an active member between Editor and Viewer and remove a member from the Workspace. Members reflects the current roles and access after a successful change.
- [x] Only the Workspace's Owner can perform these actions. Verify that the sole Owner stays active through ordinary member management and that role changes or removal cannot target another Workspace.
- [x] Verify that the server enforces the new role or denies access on the next request, including from a session that was open when the Owner made the change. After a promotion, the member can record and manage Expenses using the existing rules.
- [x] Keep past Expenses, Payments, Recorders, Payers, and Corrections attributed to the former member. Keep that Recorder available when filtering historical Expenses. An Owner or Editor can preserve an existing former Payer when correcting other fields and can assign only active Workspace members as new Payers.
- [x] Verify the role change, removal, and historical record behavior through server requests against local D1. Walk through the management actions and resulting states in the bilingual Members screen at mobile and desktop widths.

## Comments

Implemented in `6acaab3` and reviewed against `2cef809`. The follow-up shares the Expense writer role policy and refreshes Payer choices when an open draft’s selection is no longer active. All 45 tests, TypeScript, the production build, and the English and Arabic browser walkthrough passed. [Learning note](../../../docs/tickets/workspace-and-permissions/04-change-member-role-or-remove-access.md)
