# Income Recording

Status: ready-for-agent

Scope and ticket breakdown approved. Implementation requires separate product owner approval.

## Problem Statement

A Workspace member needs a place to record a salary, freelance payment, or other money the household received. The member needs to preserve the amount and currency received and find the entry under the month it arrived, even when it was recorded later.

## Solution

Add an **Income** destination with a month selector and a list of entries for the selected month. Owners and Editors can use **Add income** on that screen to record a USD or LBP entry. All active Workspace members can open an entry and see its saved details. Corrections preserve history, and Delete permanently removes the entry and its history from live records after confirmation.

## User Stories

1. As an Owner, I want to record a USD salary, so that my Workspace has a record of what I received.
2. As an Editor, I want to record LBP earnings and confirm their Income Rate, so that the amount and rate I used are available later.
3. As an Owner or Editor, I want to add a short Note, so that I can identify the entry later.
4. As an Owner or Editor, I want to backdate an Income entry, so that I can record money received in an earlier month.
5. As an Owner or Editor, I want to see the entry in its receipt month immediately after saving, so that I can confirm where it landed.
6. As a Workspace member, I want to choose a month and see Income in receipt-date order, so that I can find a specific entry.
7. As a Workspace member, I want to open an entry and see its original amount and currency, Income Date, Note, Recorder, and saved Income Rate when applicable, so that I can verify the record.
8. As a Viewer, I want to see entries and their Correction history with read-only access, so that I can follow the Workspace's records.
9. As an Owner or Editor, I want to correct the amount, currency, Income Date, Note, or applicable rate, so that a recording mistake can be fixed.
10. As a continuing member, I want to see the prior values and attribution for each Correction, so that I can understand what changed after another member leaves.
11. As an Owner or Editor, I want to confirm which entry I am deleting, so that I can remove a duplicate or mistaken entry safely.
12. As an Owner or Editor, I want a warning if someone else changed or deleted the entry I had open, so that I can review the current state before taking action.
13. As a Workspace member, I want Income to remain private to my Workspace, so that other Workspaces cannot read or modify it.
14. As a member using Masroufna on a phone or desktop in English or Arabic, I want to use the same Income actions and read amounts, dates, and rates clearly.

## Implementation Decisions

### Record Income and find it by month

- Keep an Income entry in its Workspace, with one positive original amount and one currency, USD or LBP. Store a calendar Income Date, an optional Note, and the Recorder's Membership identity from the authenticated session. The entry models money already received.
- Use today in Beirut as the default Income Date. Accept earlier dates and reject future dates and invalid calendar dates. Use the Income Date to assign the entry to a month.
- Require a positive Income Rate in LBP per USD when recording LBP. Show the editable suggestion of 90,000 LBP per USD. Saving confirms the displayed value. Preserve it with the entry for future reporting. USD entries store no Income Rate.
- Open Income on the current month in Beirut. Show entries newest Income Date first, with the original amount and currency, Income Date, and optional Note. Show a clear empty state for a month with no entries. After a save, show the entry in the list for its Income Date month.
- Opening an entry shows its saved values, Recorder, and Correction history. Show the saved Income Rate for LBP in the entry details. Returning from details keeps the selected month.
- Adapt the Lovable month selector, desktop ledger, mobile list, form, and confirmation dialog patterns. Give Income a destination in desktop and mobile navigation and place Add income on the Income screen. Support English LTR and Arabic RTL.

### Workspace access

- Owners and Editors can record, correct, and delete any Income entry in their Workspace. Viewers can read the list, details, and Correction history.
- Enforce the active Membership, its current role, and Workspace scope on the server for every Income request. The UI shows mutation actions only to roles that can use them. Role changes and removal apply to subsequent requests. Preserve historical Recorder and Correction attribution after Membership changes.

### Correct and delete entries

- Correct an entry through a prefilled form. Keep the saved LBP rate for a Correction unless the member changes it. A change of currency requires the member to re-enter the amount. Switching to LBP requires a confirmed rate. Switching to USD clears the current rate.
- Save a Correction atomically with the changed values. The Correction retains the previous values of changed fields, including any former amount, currency, or rate, plus who made the change and when. Keep the original Recorder. A save with no changed values leaves the history intact.
- When a Correction changes the Income Date's month, show the entry in its new month after saving. The previous month no longer lists it.
- Confirm deletion with the entry's amount, currency, and Income Date. Cancel leaves the entry intact. Confirm removes the entry and its Correction history together from live records and refreshes the selected month.
- A Correction or Delete applies to the version the member reviewed. If the entry changed or was deleted in another session, reject the pending action and require a refresh before continuing.

## Testing Decisions

- Use the existing local Worker request boundary with a migrated D1 test database for externally observable behavior. Cover round trips for USD and LBP, invalid inputs, and a receipt-month boundary. Verify that stored values remain stable on reread, including a manually entered LBP rate.
- Exercise all three roles, direct Viewer mutation requests, current Membership after role changes or removal, and attempts to read or change an entry from another Workspace.
- Exercise a Correction that changes currency or rate, a Correction that moves between months, prior values and attribution, and stale writes. Verify that cancelling deletion preserves the entry in the browser and that confirmed deletion removes the entry and its history through the server.
- Walk through recording, month selection, details, Correction, and Delete on phone and desktop in English LTR and Arabic RTL. Compare shared components and interaction states with the Lovable handoff, reference, and screenshots. Verify that Viewers can read entries and have no mutation actions.

## Out of Scope

- Monthly Income totals, USD conversion displays, Net Cash Flow, and Dashboard or Reports expansion.
- Income Categories, structured sources, recurring or expected Income, voice entry, Wallet balances, transfers, and payments split across currencies.
- Pilot invitation and hosted Editor verification work tracked in Workspace and Permissions Ticket 05.

## Further Notes

- [Glossary](../../GLOSSARY.md) · [Workspace and Permissions spec](../workspace-and-permissions/spec.md) · [Lovable design handoff](../../docs/design/DESIGN_HANDOFF.md)
- [Preserve original Payment values](../../docs/adr/0001-preserve-payment-amounts-and-rate.md) · [Correction history](../../docs/adr/0004-preserve-values-on-correction.md) · [Confirmed deletion](../../docs/adr/0005-permanently-delete-expenses.md). These decisions document the Expense patterns used as precedents for Income.
