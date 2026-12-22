# Shared Action Feedback

Status: ready-for-agent

Product requirements were confirmed in three grilling rounds. The product owner approved the specification and the six implementation tickets.

All six implementation tickets are complete and reviewed. Final verification passed 101 application tests, TypeScript, the production build and bilingual responsive browser checks. Shared Action Feedback applies to meaningful actions in future features under the production design requirements. [Ticket learning notes](../../docs/tickets/README.md#shared-action-feedback)

## Problem Statement

Members record and correct Transactions, manage Categories, and invite other people to their Workspace. Feedback currently varies across these actions, and some successful actions return to an updated screen without an explicit confirmation. Members need to see whether a meaningful action succeeded, failed, or requires a decision, with a clear way to recover when something goes wrong.

## Solution

Introduce one shared feedback experience for existing and future meaningful actions. Use the product owner's selected prototype C, with animated non-blocking success messages at the top center of the page and centered dialogs for errors and warnings. Apply the experience through the existing app workflows, preserving Workspace access rules, saved financial values, draft state, navigation context, and the confirmed effects of each operation.

## User Stories

1. As an Owner or Editor, I want to see an immediate confirmation after recording or correcting an Expense or Income entry, so that I know it has been saved.
2. As a member, I want success messages to dismiss automatically and remain manually dismissible, so that I can continue working immediately.
3. As a member whose action failed, I want an understandable explanation and a recovery option appropriate to the failure, so that I can resolve it without losing my unfinished work.
4. As an Owner or Editor whose connection was interrupted while saving an Expense or Income entry, I want to check whether the operation succeeded before trying again, so that I avoid creating a duplicate Transaction.
5. As a member, I want to review the consequences of a significant destructive action and confirm or cancel it, so that I avoid accidental changes.
6. As an Owner, I want consistent feedback when creating, customizing, archiving, restoring or deleting Categories, so that I can manage my catalog confidently.
7. As an Owner, I want a Category created from a Transaction form to be selected automatically and the success message to leave the original form usable, so that I can finish recording the Transaction.
8. As an Owner, I want confirmation when creating, copying or withdrawing an invitation and changing or removing a Membership, so that I know the intended access change took effect.
9. As the creator of an invitation, I want its generated link to remain available after its success message and a manual copy option when clipboard access fails, so that I can share it with the recipient.
10. As a Pilot or Workspace Invitation recipient, I want clear feedback about successful acceptance and any failure or next step, so that I know whether I can enter the Workspace.
11. As a member using the app on desktop or mobile, in English or Arabic, I want feedback to have readable text, appropriate colors and icons, keyboard-accessible controls, and motion that respects my preferences.

## Agreed Product Decisions

### Feedback types and placement

| Type | Behavior |
| --- | --- |
| Success | Compact top-center message, animated green checkmark, action-specific confirmation, optional manual dismissal, automatically dismisses after 2.2 seconds. The page remains interactive. |
| Error | Centered dialog with a concise operation-specific explanation and relevant recovery action. Remains open until dismissed or resolved. |
| Warning | Centered confirmation dialog with the affected record or person, consequences of the action, and explicit confirmation and cancellation. The destructive action runs only when confirmed. |

- Display one success message at a time. A new success replaces the previous message. Errors and warnings take priority.
- Use Masroufna's existing approved design tokens, typography, rounded surfaces, visual hierarchy and semantic colors. Use restrained entrance and status-icon animations and honor reduced motion. The feedback must remain readable, reachable and localized in English LTR and Arabic RTL on desktop and mobile.
- The selected prototype is C in `prototype/shared-action-feedback` at `e64e277`. Its interaction and visual placement are the approved direction. Build production components through the existing architecture and refer to the [production design requirements](../../docs/design/DESIGN_HANDOFF.md#production-design-requirements).

### Action coverage

| Existing workflow | Success feedback | Warning before action |
| --- | --- | --- |
| Expense and Income entry | Record, Correction | |
| Expense and Income removal | Delete | Confirm permanent deletion with the existing record details and effects. |
| Category Catalog | Create, rename, customize, restore | |
| Category lifecycle | Archive, eligible Delete | Confirm Archive and permanent Delete with the relevant effect. |
| Quick Category creation | Create and automatically select the Category | |
| Memberships | Change role, remove access | Confirm removal of access. The existing explicit save confirms role changes. |
| Workspace Invitations | Create, copy link, withdraw, accept | Confirm withdrawal of a pending invitation. |
| Pilot Invitations | Accept | |

- Provide action-specific error and recovery for each operation. Keep field validation next to its relevant inputs. Keep drafts and originating navigation context available when a failed action can still be pursued by the authorized member.
- Preserve existing confirmation summaries and revision checks for permanent deletion. Archiving a Category prevents new assignments and keeps its existing financial references. Removing a Member ends access and preserves their historical attribution. Withdrawing an invitation prevents unused acceptance. Existing eligibility, role and Workspace constraints continue to apply when an operation is submitted.
- An operation in progress retains suitable pending feedback and guards against duplicate submission. Show success after the operation's confirmed result. Cancelling a confirmation before submission leaves the record unchanged. Preserve existing post-success data refreshes, selection changes, navigation and financial calculations.
- If a request may have completed but its response was lost, explain that the outcome is uncertain and give the member a way to review current authoritative records before another attempt. Retain the unfinished draft while the member is entitled to access it. Offer safe, explicit retries when the previous attempt is known to have failed. A generic network error does not establish that a write failed, and the app must avoid automatically resubmitting an ambiguous write.
- On quick Category creation, close the creation form after a confirmed save, refresh the originating picker's choices, automatically select the new Category and show its success message above the still-usable originating form. An error or cancellation keeps the draft and restores the appropriate focus. A single Escape action affects the active dialog only.
- Keep a newly generated Workspace Invitation link available in Members after the success message dismisses. Show copy success only when clipboard writing succeeds. On clipboard failure, retain and select the link for manual copying with an appropriate explanation.
- Invitation acceptance uses the existing verified identity and invitation lifecycle, then provides success following entry into the intended Workspace. If acceptance requires another account, a fresh link or existing Workspace continuation, present the available recovery for that situation.
- Routine navigation, filtering, language switching and background reads retain their established interaction and loading states. Field validation and existing non-writing voice-entry assistance remain associated with their own controls. Account onboarding and sign-in will use the shared feedback experience when that feature is implemented.

## Implementation Tickets

| Order | Slice | Observable outcome |
| --- | --- | --- |
| 01 | [Record an Expense with shared feedback](issues/01-record-expense-with-shared-feedback.md) | Establish the shared feedback host, animated success and centered error experience, localization, dismissal, and uncertain-save recovery through the normal Expense entry flow. |
| 02 | [Correct, record and delete Transactions](issues/02-correct-record-and-delete-transactions.md) | Extend feedback to Expense Corrections and Income entry, Correction, and Delete, including consistent centered warning dialogs for both Transaction deletion workflows and retained conflict recovery. |
| 03 | [Manage the Category Catalog with feedback](issues/03-manage-category-catalog-with-feedback.md) | Cover Category creation, customization, archive, restore and eligible deletion, including archive and deletion confirmation. |
| 04 | [Quick-create Categories with feedback inside Transaction forms](issues/04-quick-create-categories-with-feedback.md) | Keep the originating Expense or Income draft, automatically select the new Category, and handle nested feedback and focus correctly. |
| 05 | [Manage Membership access with feedback](issues/05-manage-membership-access-with-feedback.md) | Cover role changes and removal, with an explicit removal confirmation and current access and historical attribution protection. |
| 06 | [Manage and accept invitations with feedback](issues/06-manage-and-accept-invitations-with-feedback.md) | Cover invitation creation, clipboard copy and fallback, withdrawal confirmation, and both Pilot and Workspace Invitation acceptance and recovery. |

## Testing Decisions

- Exercise existing normal browser entry points for each feedback type. Verify the outcome of real requests using the local Worker and D1 and inspect the saved record or refreshed UI. Preserve existing integration tests for permissions, Workspace isolation, stored rates, calculations, historical references, corrections, deletion and concurrency.
- Exercise successful writes, confirmed rejection, field validation, stale/revision conflict recovery, failed and uncertain requests, cancellation, manual dismissal, the 2.2-second success dismissal, replacement of successive messages and dialog priority. Verify that uncertain financial writes can be reviewed without an automatic duplicate submission and that the draft remains available while authorized.
- Verify the affected record and consequences in each warning and confirm that cancellation has no effect. Exercise rapid repeated clicks, request progress, nested quick Category creation, restoration of focus, invitation copy success and manual fallback, accepted/expired/withdrawn invitation recovery and changes to membership access during open sessions.
- Check desktop and narrow mobile layouts in both languages, including keyboard navigation, dialog focus and Escape behavior, announcements for assistive technology, reduced motion and long localized messages. Compare the rendered experience with approved prototype C and the Lovable handoff and screenshots for the existing shell, forms and dialogs.
- Run the established application tests, TypeScript check and production build for each implemented slice. Review each ticket against its accepted scope and record the required learning note.

## Out of Scope

- New authentication and signup flows, account recovery, public registration and Workspace lifecycle changes belong to Account Onboarding and Sign-in.
- Scheduled bills, budget alerts, reminders and their delivery belong to the future Notifications feature.
- Changing financial accounting, authorization, deletion effects, or introducing a persistent notification center.

## References

- [Roadmap](../../docs/ROADMAP.md) and [Design handoff](../../docs/design/DESIGN_HANDOFF.md#production-design-requirements)
- [Workspace and permissions](../workspace-and-permissions/spec.md), [Expense entry](../expense-entry/spec.md), [Income recording](../income-recording/spec.md), [Custom Categories](../custom-categories/spec.md)
- [ADR 0004 — Corrections](../../docs/adr/0004-preserve-values-on-correction.md), [ADR 0005 — Confirmed permanent Expense deletion](../../docs/adr/0005-permanently-delete-expenses.md), [ADR 0007 — Category identity and references](../../docs/adr/0007-preserve-category-identities-and-references.md)
