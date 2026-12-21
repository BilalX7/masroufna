# Ticket 01 — Record an Expense with shared feedback

## 1. What this ticket delivers

An Owner or Editor recording an Expense receives an animated top-center confirmation after a confirmed save. It dismisses after 2.2 seconds or immediately when closed. A rejected save opens a centered error dialog and returns the member to the unfinished form. An uncertain save can be reviewed before another attempt. If the original submission is found, the member can open the saved Expense. [Ticket 01](../../../.scratch/shared-action-feedback/issues/01-record-expense-with-shared-feedback.md) · [Feature spec](../../../.scratch/shared-action-feedback/spec.md)

The implementation commit is `5b54c73`, based on `35382a7`. The review fixes are in `6019c64`. The product owner chose prototype C, archived on `prototype/shared-action-feedback` at `e64e277`. [Design handoff](../../design/DESIGN_HANDOFF.md#production-design-requirements)

## 2. Files changed

| Area | Files | What changed |
| --- | --- | --- |
| Shared UI | `src/components/ActionFeedback.tsx`, `src/components/action-feedback.css`, `src/App.tsx` | Adds the Workspace-session feedback provider, one replaceable animated success message and a reusable accessible centered dialog. Uses existing palette and reduced-motion behavior. |
| Expense form | `src/ExpenseForm.tsx`, `src/ExpenseSaveFeedback.tsx`, `src/copy.ts` | Provides action-specific feedback, inline validation, pending and duplicate-submission guards, bilingual uncertain-save review and draft-preserving recovery. |
| Request contract | `src/api.ts`, `server/http.ts`, `shared/request-errors.ts` | Sends a stable submission key on Expense creation and exposes verified, Membership-scoped lookup of the saved submission. Repeated delivery has a distinct response. |
| Financial rules and storage | `server/household-expenses.ts`, `db/migrations/0017-expense-submission-keys.sql` | Derives a stable Expense identity from the submission, Workspace and Recorder. Stores an opaque key atomically with the Expense and Payment. Retains the key after deletion to prevent replay. |
| Tests | `test/household-expenses.test.ts` | Covers repeated delivery, scoped lookup and a replay after permanent deletion through the normal local Worker boundary. |

## 3. How the pieces connect

1. An Expense form retains its submission identifier across attempts and disables repeated submissions while a save is pending. The API sends the Expense draft and key through the established authenticated Worker route.
2. The Worker validates current writer access, the Expense details, Category and Payer. A scoped deterministic identity and the original atomic Expense/Payment write prevent a repeated delivery from inserting a second live record. The opaque key remains after a confirmed deletion to prevent recreation from an old request. [Original values ADR](../../adr/0001-preserve-payment-amounts-and-rate.md) · [Expense and Payment ADR](../../adr/0003-store-expenses-and-payments-separately.md) · [Permanent deletion ADR](../../adr/0005-permanently-delete-expenses.md)
3. A confirmed result navigates to the normal Expense details page and refreshes the existing history. The shared provider displays the localized confirmation with the Category and original amount. A newer confirmation replaces an older one and resets its timer.
4. A rejected write leaves the Expense form mounted. If the request outcome is unknown, the member reviews current records before another attempt. The scoped lookup can identify the exact saved Expense even if another member subsequently corrected its Payment Date. If the record is found, the member can open it directly. The stable submission identifier also protects a later explicit retry.
5. Native dialogs provide focus containment. Review results receive focus and closing the error dialog returns focus to the Expense form. Escape affects the active dialog only. The shared notification region announces successful outcomes and the success message uses semantic tokens and reduced-motion styling.

The decision to retain opaque submission keys followed the observed browser transport replay and the review of replay after permanent deletion. The existing form omits Billing Months, as recorded in the [original Expense entry learning note](../expense-entry/01-open-and-record-expense.md). Server validation and financial record rules cover that historical input.

## 4. Review

### Standards

The first review identified two documented issues involving replay after permanent deletion and missing `money` classes. It also noted identifier conflation, parallel visual tokens, and focus transfer after review. The fixes scoped submission identifiers, retained opaque keys, used existing semantic colors and monetary styling, and transferred focus. The re-review found no blocking findings.

### Spec

The first review identified misclassification of a definite conflict, incomplete recovery of a known submission, partial verification evidence, and the existing Billing Months form limitation. The follow-up separated the used-submission response, added exact scoped reconciliation and verified the remaining browser interactions. The re-review found no blocking implementation findings. The Billing Months caveat is recorded on the ticket.

## 5. Verification

The full suite passed all 98 tests. TypeScript and the production build passed. A temporary headless Edge harness used a disposable D1 database with the normal local Worker and Expense form. It exercised successful and rejected saves, inline validation, timed and manual dismissal, replacement of successive successes, error priority, Escape and focus restoration, and a committed Expense whose response was lost. The actual history contained only one copy of the interrupted submission and the recovery dialog retrieved the exact saved record. The browser walkthrough checked desktop and narrow phone widths in English LTR and Arabic RTL, the longer review dialog at 320 pixels, keyboard interaction and reduced motion. The local additive migration was applied successfully.
