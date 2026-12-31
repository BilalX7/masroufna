# Recurring Bills and Planned Income

## Status

The product owner confirmed the scope and behavior below. Implementation requires separate approval.

## Scope

Feature 5 gives Workspace members a place to manage Planned Bills and Planned Income and see what is due or overdue.

- Both Planned Bills and Planned Income support one-time and repeating Schedules. Initial repeat options are weekly, every two weeks, monthly, quarterly, and yearly, anchored to the first due or expected date.
- The Expected Amount may be unknown or expressed in USD or LBP. Display unknown amounts as “Amount unknown.”
- A Scheduled Occurrence is paid or received when a member explicitly links the recorded Payment or Income entry. Members can record the actual from the plan or link an existing entry. Actual reporting uses the Payment Date or Income Date and the normal financial rules. [ADR 0014](../../docs/adr/0014-separate-scheduled-occurrences-from-actual-transactions.md)
- Owners and Editors can manage Schedules and link actual entries. Viewers can read Schedules, Occurrences, and their status.
- Calendar views and cash-flow projections belong to Financial Calendar. Reminders belong to Notifications. [Roadmap](../../docs/ROADMAP.md)

### Dates and schedule changes

- Accept a past first date. Use calendar dates in Beirut. An open occurrence is due today on its scheduled day and overdue beginning the next day.
- Monthly, quarterly, and yearly repeats preserve the original day of the month. Use the last valid day in a shorter month and return to the original day when it exists. Keep the scheduled date on weekends and holidays.
- **This occurrence** edits only the date or Expected Amount. **This and following** can also edit the title, Category, Note, and repeat pattern. A revised repeat pattern starts on the revised date of the selected occurrence. Use one edit action for a one-time plan.
- A series change applies to open occurrences from the selected occurrence forward. Preserve skipped and fulfilled occurrences even if they fall later. Reject a date change that would create two occurrences of one plan on a single day. Different plans may share a date.
- A member can skip one occurrence or end future repeats. Ending a series stops open repeats after the inclusive last date and preserves prior occurrences, including open overdue occurrences. Preserve fulfilled and skipped occurrences beyond the last date. If one is later reopened through unlinking, deletion of its actual, or restoration of a skip, reopen only that occurrence and keep the series ended.
- Confirm a skip and retain the skipped occurrence in history. A member can restore it to the open status appropriate for its scheduled date.
- A repeating Schedule may have an inclusive last date. Confirm permanent deletion of a mistaken plan only when it has no past, skipped, or linked occurrences. Otherwise, end the Schedule to stop future repeats while keeping earlier records.
- Require a title and first date. Category, Expected Amount, and Note are optional. An active Category can prefill actual entry. Choose the Wallet, when applicable, during normal actual entry.
- Keep archived Categories readable on plans and retained occurrences. An active Category is required when recording a new actual entry. A reference from a plan or retained occurrence prevents permanent Category deletion. This follows the precedent for saved budgets. [ADR 0013](../../docs/adr/0013-preserve-category-references-in-budgets.md)

### Actual links

- Each occurrence can link one actual entry, and each actual entry can link to at most one occurrence. An actual can be recorded independently. Partial settlements and one actual fulfilling several occurrences are outside this feature.
- **Record payment** and **Record income** reuse the existing entry forms. Prefill the known amount, currency, active Category, and Note. Leave the amount blank when unknown. Default the actual date to today in Beirut and apply the existing rules for dates, currency, rates, Wallets, and other actual-entry fields.
- Save a newly recorded actual and its occurrence link together. Recheck current Membership and role, Workspace scope, occurrence state, and link eligibility at write time. Reject a stale attempt to fulfill an occurrence another member edited, skipped, or fulfilled. Show the current state, retain the draft for review, and show the latest occurrence and any linked actual before retrying an uncertain save.
- An explicit link can account for a difference in amount, currency, or date. Show differences before confirmation and display planned and actual values after linking. Confirm fulfillment once the obligation or receipt is complete.
- Unlinking preserves the actual entry and returns the occurrence to the open status appropriate for its date. Deleting the linked actual also reopens the occurrence.
- Search eligible existing actuals by date, amount, Category, or Note, with records nearest the scheduled day first by default. Eligible entries are unlinked Payments for Bills or unlinked Income entries for Planned Income in the same Workspace. Include Historical Transactions and exclude Voided Payments. A different date or Category does not make an otherwise eligible entry ineligible.
- Corrections to a linked actual retain the link and update the displayed actual details and reporting. Identify affected occurrences before deletion of a linked actual, including linked actuals removed with a Wallet. Reopen the occurrences when the deletion succeeds.

### Navigation

- Provide a dedicated Scheduled destination with Bills and Planned Income views. Show overdue and upcoming occurrences and their paid or received history. Follow the production navigation, responsive design, and shared action feedback requirements. The Lovable reference has no dedicated scheduling screen. [Design handoff](../../docs/design/DESIGN_HANDOFF.md#6-design-guidelines-for-future-features)
- Default to all overdue occurrences, oldest first, then open occurrences due today through the next 30 calendar days, soonest first. Provide access to all plans and to paid, received, and skipped history. In the plan list show the next scheduled date for active plans even if it falls outside the upcoming window.

## Acceptance scenarios

- Create a one-time bill of unknown amount, a biweekly salary, and monthly rent anchored to the 31st. Check February and March dates, a yearly February 29 date across leap and non-leap years, and the change from due today to overdue at the Beirut day boundary.
- Reschedule one open occurrence, then change the series from a later occurrence. Check earlier details and linked and skipped history, including a future occurrence paid early. Reject date collisions within the same plan while allowing two separate plans on that date.
- Skip and restore an overdue occurrence. End a series before an already fulfilled or skipped occurrence, then reopen that occurrence. Verify that future repeats stay ended, the reopened item appears in the correct date group, and a mistaken plan can be deleted only while eligible.
- Link a January bill to a February Payment in a different currency after reviewing the difference. Verify that the scheduled details are visible alongside the actual and that reporting follows the actual February Payment. Cover early and late Income, Historical Transactions, and rejection of Voided Payments, wrong entry types, second links, and entries from another Workspace.
- Record an actual from an occurrence with an unknown amount and an archived Category. Verify validation and prefill in the existing form, then correct, unlink, relink, and delete actuals, including Wallet deletion. Verify that reports and Wallet Balances follow the existing actuals rules and that affected occurrences reopen when their actuals are deleted.
- Attempt simultaneous record-and-link writes and stale actions after a series edit, skip, or permission change. Verify one committed link, no duplicate actual from the occurrence, no partially saved records, and a recoverable draft after a conflict or failed save.
- Verify that Owners and Editors can manage plans and that Viewers can read them. Check overdue ordering, the 30-day upcoming view, an active yearly plan outside that range, and fulfilled and skipped history. Review English and Arabic on desktop and mobile, including empty states, retries, confirmations, and shared action feedback.
