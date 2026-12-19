# Transaction Ledgers Ticket 04 — Open the correct transaction form from the global plus

## 1. What this ticket delivers

The global add action now understands the current destination on desktop and mobile. Expenses opens Add Expense directly, Income opens Add Income directly, and Home and Members open a compact chooser with translated Income and Expense options, money-received and money-spent descriptions, and recognizable emojis. Owners and Editors can use either form. Viewers have read-only access. Closing a dialog restores the originating view, and saving opens the new entry for review before returning to the selected destination and filters. The implementation is in `acd54b7`, with review refinements in `c510e45`. [Ticket 04](../../../.scratch/transaction-ledgers/issues/04-context-aware-add-action.md) · [Feature spec](../../../.scratch/transaction-ledgers/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Navigation | `src/components/AppNavigation.tsx` | Resolve the destination into Income, Expense or chooser and display the corresponding global add label and action on both layouts. |
| Modal presentation | `src/TransactionChooser.tsx`, `src/copy.ts`, `src/styles.css` | Provide the two localized emoji options with semantic positive and outgoing colors, compact card styling, and modal accessibility. |
| Screen and entry coordination | `src/App.tsx`, `src/IncomeScreen.tsx` | Keep a transaction's source type and original destination in the shared screen state, open its saved details, refresh ledger reads and return with filters intact. Preserve the Home month and the Members screen's local state. |
| Dedicated add controls | `src/MonthlyDashboard.tsx`, `src/IncomeHistory.tsx` | Keep the page-specific direct forms and pass the original button for focus restoration. |
| Shared dialog lifecycle | `src/components/useModalDialog.ts`, `src/ExpenseForm.tsx`, `src/IncomeForm.tsx` | Share modal opening, Escape handling, backdrop dismissal and cleanup. Retain busy protection and ignore late Income save callbacks after the form unmounts. |

## 3. How the pieces connect

An Owner is reviewing November spending on Home and wants to record Salary received in December.

```text
Global plus on Home
  -> AppNavigation resolves the chooser action
  -> App opens TransactionChooser over Home
  -> Select Income
  -> Replace the chooser with the existing IncomeForm
  -> Save through the Income recording API
  -> App refreshes history and opens the source Income details
  -> Back returns to Home with November still selected
```

On a filtered Income ledger, the global button already resolves to Income. Saving a new Category or month outside the selected filters still opens the saved entry, and Back displays the current results for those filters. Expenses behaves the same way for creation. The dedicated Home Add Expense and Income Add Income buttons are direct shortcuts. [App navigation](../../../src/components/AppNavigation.tsx) · [App screen flow](../../../src/App.tsx)

## 4. Decisions made

| Decision | Rationale |
| --- | --- |
| Resolve the global add destination in the navigation component. | The approved behavior depends on the active destination. Both the sidebar and phone plus use the same selected target and label. |
| Present two small emoji choice cards with existing modal styling. | The approved chooser requires recognizable emojis and clear localized labels. The card radii, colors, backdrop and typography follow the Lovable handoff. [Design handoff](../../design/DESIGN_HANDOFF.md) · [Expense dialog reference](../../design/screenshots/expense_popup.png) |
| Share the screen state for source-specific detail review. | Income and Expense can now be opened after creation from any current destination. Their underlying financial records, confirmed rates and source write operations continue to follow the existing domain decisions. [ADR 0006](../../adr/0006-share-transaction-read-model.md) |
| Retain the originating ledger while viewing saved details. | The ledger's filters stay selected. The shared history version triggers a fresh read after a successful mutation. A Home creation preserves the month the member selected, including when the saved entry is in another month. |
| Keep the existing direct Expense row correction return behavior. | The earlier approved Expense ticket specifies returning directly to the Expenses ledger after saving a row correction. [Earlier Expense correction ticket](../../../.scratch/full-expenses-history/issues/03-correct-and-void-from-expenses.md) |
| Restore focus to the button that opened the flow. | **Inferred:** The chooser is replaced by a form, so the browser's native dialog focus return alone may target the removed chooser option. Capturing the original button restores the interaction point. |
| Share native dialog opening and dismissal. | Standards review identified matching logic in three components. The shared helper retains form-specific busy handling and focus behavior. |

## 5. Review and verification

### Standards

The review identified two findings. The choice tiles used a 16px radius where the design handoff specifies 20–24px cards, and native dialog lifecycle and backdrop handling were duplicated across the chooser and two forms. Commit `c510e45` uses the 20px card radius and introduces the shared `useModalDialog` hook. The reviewer also identified a stale Income row correction that could return to details while leaving the global add button disabled. A browser assertion reproduced the problem, and the same check passed after the parent screen transitioned to detail on refresh. The focused Standards rereview found the issues resolved and no new findings.

### Spec

The independent Spec review found zero missing, partial, incorrect or unrequested Ticket 04 requirements. The approved direct Expense row correction behavior remains in place. The combined Transactions destination and tabs belong to the following ticket.

### Checks

| Test or check | Rule it demonstrates |
| --- | --- |
| Initial browser assertion | The Home global plus previously opened Add Expense. The assertion failed before implementation and passed after the chooser was connected. |
| Desktop and mobile add walkthrough | Home and Members open the chooser, Expenses and Income open their own forms, and the dedicated page actions open directly. The chooser is replaced by exactly one form. |
| Dismissal and keyboard | Escape, backdrop, close and Cancel return to the origin. Keyboard selection opens the form and closing restores focus to the original plus. The 320px chooser fits in both languages without horizontal or vertical overflow and background controls remain inaccessible through Tab. |
| Saved-entry review | A ten-entry fixture recorded both types from different destinations, including LBP Income and entries matching or falling outside ledger filters. Back retained filters, refreshed totals, the Home month and an unfinished Members invitation draft. |
| Membership | Owner and Editor successfully used both forms. Viewer could reach the read-only ledgers but had no global or dedicated add action. The existing Worker permission tests passed. |
| Existing ledger regression | The Income and Expenses browser walkthroughs still worked for search, pagination, filters, source actions, details and Viewer access in English and Arabic. |
| Stale correction | The plus is enabled after refreshing the current Income details following a revision conflict. |

All 69 automated tests passed on the final code, along with type checking and the production build. Local Chromium visual checks covered English and Arabic desktop and mobile navigation, chooser and forms against the approved modal styling. Temporary verification records were removed.

## 6. What this changes for later work

Ticket 05 can use the same add-target selection and typed saved-entry navigation for the All, Expenses and Income tabs. The combined All view should offer the chooser, while its type-specific tabs should open the matching form directly. It can retain its selected tab and filter context through the same origin-preservation pattern.

## 7. Risks, shortcuts, and uncertainties

- The browser checks ran with local Chromium and the local Worker. Hosted and physical-device verification remain pending.
- Emoji artwork varies by browser and operating system. The amount-direction descriptions and semantic color styling accompany the emojis.
- An entry may change between opening a correction and saving it. Existing Worker revision checks protect the source and the refresh path returns the member to its current details.

## 8. Concepts to know before changing the code

- The global plus resolves an add target using the active destination, independent of its visual placement on desktop or mobile.
- `Screen` represents a destination or the detail/edit state of a transaction, including its source type and return destination.
- The current ledger remains mounted while viewing a source entry so component-local filters survive.
- Native modal dialogs keep background controls inert. The shared dialog helper coordinates dismissal and cleanup, while the individual forms decide whether a busy saving operation can be dismissed.
- The source-specific recording API remains responsible for validation and Workspace permissions.

## 9. Quiz

1. What does the global plus open on Income? What does it open on Home?
2. What happens after selecting Expense in the chooser?
3. How does the app retain a month filter when a newly saved entry is outside that filter?
4. Why capture the original add button before showing the chooser?

### Answers

1. On Income it opens Add Income immediately. On Home it opens the Income/Expense chooser.
2. The chooser closes and the existing Add Expense form opens over the originating view.
3. The ledger stays mounted, and saving opens the source entry's details while refreshing the matching results. Back restores the visible ledger and its selected filter.
4. The chosen form replaces the chooser, so its option is removed. Capturing the initial button enables focus restoration on dismissal.
