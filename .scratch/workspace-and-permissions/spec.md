# Workspace and permissions

Status: needs-triage

Draft for product owner review. The scope and roles below reflect the Phase 1 discussion. The implementation and testing proposals are part of this review.

## Problem Statement

Masroufna currently signs in two approved parents to a shared household. The Phase 1 pilot needs to support a person tracking their own finances and people managing finances together. A Workspace Owner needs to invite people, give each person the right level of access, and remove access while preserving the history of existing records.

## Solution

Use the same private Workspace for solo and shared use. A Pilot Invitation lets an approved person open a Workspace as its Owner. The Owner can issue Workspace Invitations to specific email addresses and choose Editor or Viewer access. Each account can have one active Workspace in the pilot, and each Workspace has exactly one Owner.

| Capability | Owner | Editor | Viewer |
| --- | --- | --- | --- |
| View shared financial records, spending totals, and Correction history | Yes | Yes | Yes |
| Record, correct, and delete shared Expenses using existing transaction rules | Yes | Yes | |
| Invite members, change their roles, and remove access | Yes | | |
| Manage Workspace settings as they become available | Yes | | |

The access rules apply to the Workspace’s shared financial records. This feature exercises them through the existing Expense flows. Income and future financial features build on the same Workspace boundary.

## User Stories

1. As a person approved for the pilot, I want to use my Pilot Invitation with my verified email, so that I can open my own private Workspace as its Owner.
2. As a solo Owner, I want to start recording Expenses immediately, so that I can use Masroufna on my own from day one.
3. As an Owner, I want to invite someone by email as an Editor or Viewer, so that I can choose the level of access I share.
4. As a recipient, I want my invitation to lead to the right Workspace and role after sign-in, so that I can join the people who invited me.
5. As an Owner, I want to see current members, their roles, and pending Workspace Invitations in Members, so that I can review who has access.
6. As an Owner, I want to cancel an unused invitation, so that I can withdraw it if I invited the wrong person or changed my mind.
7. As an Editor, I want to find, record, correct, and delete shared Expenses, so that I can help manage the Workspace’s day-to-day records.
8. As a Viewer, I want to see shared Expenses, their details, and spending totals, so that I can follow the finances with read-only access.
9. As an Owner, I want to change a member between Editor and Viewer, so that their access reflects their responsibilities.
10. As an Owner, I want to remove a member’s access, so that I can decide who continues to share the Workspace.
11. As a continuing member, I want past Expenses, their original Payers and Recorders, and their Correction history to remain readable after someone leaves, so that history still describes what happened.
12. As a member with an existing Workspace, I want a clear message if I try to join another one, so that I know my current Workspace is intact.
13. As a member, I want my Workspace’s records and totals kept private from people outside it, so that signing in elsewhere grants access only to the Workspace for which they hold an active Membership.
14. As an existing parent user, I want to sign in after the pilot upgrade and find my Expenses, saved Payment Rates, and Correction history, so that I can continue using the app with the same records.
15. As an Owner using a phone in English or Arabic, I want Members and invitation screens to follow Masroufna’s navigation and layout, so that I can manage access in either language.
16. As an invitation recipient, I want a clear way to recover from signing in with the wrong email or opening an expired or withdrawn invitation, so that I know which account to use or whom to contact.

## Implementation Decisions

### Agreed scope and rules

- Support one active Membership per person and exactly one active Owner per Workspace. A Pilot Invitation creates a Workspace and its Owner Membership. A Workspace Invitation adds a Membership to the issuing Owner’s Workspace with the chosen Editor or Viewer role.
- Keep the three role definitions fixed for the pilot. The Owner can change another member’s role between Editor and Viewer and remove their access. Retain historical Membership identities and all associated Expense, Payment, Recorder, Payer, and Correction records when access changes.
- Enforce active Membership and role on the server for every operation that reads or changes Workspace data. Scope lookups, lists, counts, totals, and writes to that Workspace. Use the verified sign-in identity to look up Membership and load the role from current server-side data. The client uses that role to show available actions.
- Preserve the current behavior for Expense entry, history, and monthly spending. Existing rules for original amounts, confirmed Payment Rates, Corrections, and confirmed deletion continue to apply to authorized roles.
- Adapt the approved Lovable shell for Members and invitation views in English LTR and Arabic RTL. Preserve the reference’s typography, surfaces, spacing, navigation, and responsive behavior. Use the reference and saved screenshots when reviewing shared layout. The Members workflow requires a proposed screen using those patterns.

### Proposals for review

- Let the pilot operator issue Pilot Invitations. An Owner issues Workspace Invitations from Members by entering the recipient’s email and role. The pilot can use a private link that the issuer shares with the intended recipient. Both invitations require sign-in as the intended, verified email. The current two-address sign-in configuration must accommodate the approved pilot and Workspace invitations for the hosted flow to work.
- Give each invitation one successful use and an expiration. Let the issuer withdraw an unused invitation. Accept the invitation and create the Workspace or Membership together. A failed acceptance leaves existing access intact and leaves any valid invitation available to its intended recipient. A repeat acceptance by the same recipient returns their existing result when that access is still valid. Enforce the one-active-Membership rule when invitations are accepted concurrently.
- Apply role changes and removals on subsequent server requests, including from an already open session. Keep the sole Owner active through ordinary member-management actions. Treat transfer of ownership as a separate lifecycle decision.
- Let an Owner or Editor select any active member of their Workspace as the Payer. Keep an existing Payer readable after removal and preserve that Payer when correcting other fields. Keep former Recorders available when filtering existing records. Assigning a new Payer requires an active Membership in the same Workspace.
- Carry the existing household forward as one Workspace. Choose the Owner explicitly and make the other existing parent an Editor. Keep stable member and financial record identities so the same entries, totals, and historical names carry forward. Keep legacy inactive and child entries available as historical attribution where they are already linked to records. Grant new access through the pilot roles.

## Testing Decisions

Use the highest server request boundary that exercises verified identity, invitation acceptance, active Membership, role checks, and Workspace-scoped Expense access against a local D1 database. Build on the existing Household Expenses integration coverage for original amounts, Corrections, confirmed deletion, and exact totals. Use a browser walkthrough for sign-in, navigation, and responsive behavior.

- Accept a Pilot Invitation and record an Expense as a solo Owner. Issue Editor and Viewer invitations and join with the intended identities. Check that an uninvited identity, wrong recipient, expired invitation, or withdrawn invitation cannot gain access.
- Accept the same invitation repeatedly and attempt concurrent acceptance of invitations for different Workspaces. Verify one active Membership per account, one Owner per Workspace, and consistent state if acceptance fails partway through.
- Verify allowed actions for all three roles through the server. Include direct write attempts by a Viewer, access management attempts by an Editor, and attempts to bypass workspace isolation through Expense identifiers, list filters, totals, or Payer selection.
- Change an Editor to Viewer and then remove access while that person is signed in. Verify that subsequent requests reflect the new access and that earlier Expenses, Corrections, and attribution are intact. Verify that ordinary member management preserves the sole Owner.
- Run the migration on existing sample data with both parents, USD and LBP Payments, a Correction, and a legacy Void. Verify the same Expense and member identities, original amounts and rates, and monthly and history totals. Verify that both existing active parents can still manage shared Expenses.
- Walk through pilot onboarding, Workspace invitation acceptance, and member management on mobile and desktop in English LTR and Arabic RTL. Compare shared navigation and surfaces with Lovable’s handoff, reference, and screenshots. On the hosted pilot, confirm the approved sign-in flow with sample records before introducing real financial data.

## Out of Scope

- Separate feature specs cover Income, Net Cash Flow, Dashboard expansion, and configurable Categories.
- Later workspace decisions cover public sign-up, multiple Workspaces per account, ownership transfer, custom roles, contributors with limited visibility, and private records within a shared Workspace.

## Further Notes

- [Domain glossary](../../GLOSSARY.md) · [Lovable design handoff](../../docs/design/DESIGN_HANDOFF.md)
- [Expense entry spec](../expense-entry/spec.md) · [Full Expenses History spec](../full-expenses-history/spec.md)
- [Preserve original Payment values](../../docs/adr/0001-preserve-payment-amounts-and-rate.md) · [Correction history](../../docs/adr/0004-preserve-values-on-correction.md) · [Confirmed deletion](../../docs/adr/0005-permanently-delete-expenses.md)
