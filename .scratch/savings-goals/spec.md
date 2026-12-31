# Savings Goals

Status: ready-for-agent

## Problem Statement

Household members need to know how much money they have set aside for a trip, an upcoming purchase, or an emergency. A Wallet Balance shows where money is held, but it cannot tell the household whether some of that money is already earmarked. When several goals draw from the same Wallet, members can promise the same money twice or overlook that a purchase has left the Wallet unable to cover the earmarks.

## Solution

Add a shared **Goals** page. Give each **Savings Goal** a name, a target in USD or LBP, and an optional deadline. Members set aside money through **Savings Contributions** from existing Wallets and free it through **Savings Releases**. Goals show current progress, activity history, and any shortfall in the Wallets that back them. The household can designate one goal as its **Emergency Reserve** and see how much it has earmarked for emergencies.

## User Stories

1. As an Owner or Editor, I want to name a Savings Goal and set its target in USD or LBP, so that the household knows what it is saving for and in which currency.
2. As an Owner or Editor, I want to set an optional deadline, so that we can track a time-sensitive goal or save without a fixed date.
3. As an Owner or Editor, I want to create a goal before Wallet setup, so that I can plan while the household is still getting organized.
4. As an Owner, I want a path to Wallet setup when the goal has no eligible Wallet, so that I can start contributing.
5. As an Owner or Editor, I want to update a goal's name, target, and deadline, so that it reflects changes in our plans.
6. As an Owner or Editor, I want to correct the goal's currency before its first contribution, so that we can start saving in the intended currency.
7. As an Owner or Editor, I want to earmark money held in a Wallet for a goal, so that we can set it aside without moving it.
8. As an Owner or Editor, I want to contribute from several Wallets of the goal's currency, so that cash and bank balances can support the same goal.
9. As an Owner or Editor, I want to see how much a Wallet can contribute, so that I can avoid earmarking money already assigned to another goal.
10. As a Workspace member, I want to see the current earmarked amount and target, so that I can check our progress.
11. As a Workspace member, I want a goal to show Reached when its earmarks meet or exceed its target, so that I can tell when we've saved enough.
12. As an Owner or Editor, I want to keep contributing past the target, so that the goal represents the full amount we set aside.
13. As a Workspace member, I want to keep seeing a goal after its deadline passes, so that we can continue saving or revise the plan.
14. As an Owner or Editor, I want to record a partial or full Savings Release, so that I can free earmarked money for another use.
15. As a Workspace member, I want to review contributions, releases, their Wallets, their recorders, and when they were saved, so that I can understand how the current amount was reached.
16. As an Owner or Editor, I want to correct a mistaken entry and preserve its prior values, so that the household can see what was changed.
17. As an Owner or Editor, I want to delete an accidental entry after reviewing the consequences, so that the history reflects our actual decisions.
18. As an Owner or Editor, I want a correction to identify a conflicting release, so that I can fix the entries in an order that preserves a valid history.
19. As an Owner or Editor, I want to record real Wallet activity even when it leaves earmarks underfunded, so that Masroufna reflects the money we actually hold.
20. As a Workspace member, I want to see which Wallet is short and by how much, so that we can choose which earmarks to adjust.
21. As an Owner or Editor, I want to shift earmarked savings using a release, a Transfer, and a new contribution, so that the goal shows where its money is now held.
22. As an Owner or Editor, I want to designate one goal as our Emergency Reserve, so that the household knows what we are protecting for emergencies.
23. As an Owner or Editor, I want to switch or clear the designation, so that we can change our reserve plan without re-entering contributions.
24. As a Workspace member, I want to see the Emergency Reserve target, the earmarked amount, and any Wallet shortfall, so that I can assess how much we have set aside.
25. As an Owner or Editor, I want to archive a goal after releasing its earmarks, so that completed or abandoned plans can leave the active list while keeping their history.
26. As an Owner or Editor, I want to restore an archived goal, so that we can resume saving for it.
27. As an Owner or Editor, I want to permanently delete a mistaken goal after seeing which history will be removed, so that I can remove a record the household no longer needs.
28. As an Owner, I want to know when a Wallet's earmarks prevent archive or deletion, so that I can resolve them before retiring the Wallet.
29. As a Workspace member, I want to recognize a Wallet in goal history after it is archived or deleted, so that older entries remain understandable.
30. As a Viewer, I want to read the same goals, reserve, progress, warnings, and history, so that I can understand the household's savings.
31. As a Workspace member, I want our goals and history to be private to our Workspace, so that other Workspaces cannot see or change them.
32. As a mobile member, I want direct access to Goals and continued access to Wallets from More, so that I can reach either view from navigation.
33. As an English- or Arabic-speaking member, I want to use Goals on my usual device, so that I can review savings and act in my preferred language.

## Implementation Decisions

- Keep one shared goal collection per Workspace. Require a name and an exact positive target in one currency, USD or LBP. Allow an optional calendar deadline. Allow edits to name, target, and deadline. The first recorded contribution fixes the goal currency. A goal can exist before Wallet tracking is active or a matching Wallet is available. Explain how to start contributing and offer Owners a path to Wallet setup.
- Record each Savings Contribution and Savings Release against one goal and one Wallet. Use positive exact amounts in the goal's currency and existing money conventions. Each entry takes effect when saved. Retain the original Recorder and recording time, and display it using the Beirut calendar convention. Identify the source Wallet in history.
- A new contribution requires an active goal and an active Wallet in the same Workspace and currency. Permit several Wallets per goal. Limit new contributions to the Wallet Balance left after earmarks across all goals. A Wallet with no remaining capacity cannot fund a new contribution. Currency Exchange is a separate Wallet action before earmarking exchanged funds.
- Derive each goal's progress and its per-Wallet earmarks from effective contributions less releases. A release can free up to the amount earmarked for that goal in the selected Wallet. Show the actual saved amount, including amounts above target. Show **Reached** whenever recorded progress meets or exceeds the target. A release, Correction, deletion, or target increase can move progress below target. A deadline is informational and passing it leaves the goal open.
- Use the existing Correction pattern for contributions and releases. Keep previous values, editor, and correction time with the saved change. Retain the entry's original position in recorded order. Support confirmed deletion of a mistaken entry and its Correction history. Reject changes that cause a negative running earmark for any affected goal and Wallet, even if subsequent contributions would cover it. Identify a conflicting release for review. Reject edits or deletions that increase an earmark beyond available Wallet funds. An archived or deleted Wallet cannot gain a new or larger earmark.
- Treat earmarks as separate from Wallet Movements. Goal activity does not change Wallet Balances, All Transactions, Income, Expenses, Monthly Budgets, or Net Cash Flow. Existing Expenses in the Savings Category continue to use ordinary Expense behavior. A Transfer by itself leaves existing earmarks where recorded. To move earmarked savings, release the amount in the original Wallet, record the actual Transfer, and contribute it from the destination Wallet.
- Keep accepting actual Wallet activity under existing Wallet rules, including negative-balance confirmation where applicable. If a Wallet Balance can no longer cover its earmarks after real activity or a change to a recorded Wallet transaction, retain all the earmarks. Show the Wallet and the same Wallet-level shortfall on every affected goal. Let the household decide which earmarks to adjust. Recalculate when Wallet coverage or earmarks change.
- Allow Owners and Editors to set, switch, or clear the Emergency Reserve designation for one active goal per Workspace. Changing the designation leaves goal activity in place. Show the reserve's target, current earmarked amount, and any shortfall in its backing Wallets. Use the earmarked amount as recorded progress while exposing the coverage warning separately.
- Allow Owners and Editors to archive and restore goals. A goal must have zero remaining earmarks before archive or permanent deletion. Clear or move the Emergency Reserve designation before retiring the designated goal. Keep archived goal history readable. Confirm permanent deletion and identify which goal and activity history will be removed. Remove the goal, its activity, and related Corrections together.
- Require zero outstanding earmarks before a Wallet can be archived or deleted, in addition to existing Wallet eligibility rules. Preserve the historical Wallet identity and a readable name in Goals history after archive or eligible deletion. Explain the outstanding earmarks when they prevent retiring a Wallet.
- Enforce active Membership, Workspace isolation, and role at the server boundary for every read and write. Owners and Editors can manage goals, history entries, and reserve designation. Viewers can read. Revalidate eligibility, coverage, running earmarks, and reviewed state at the write boundary. Save related changes atomically and make retries safe. Concurrent contributions, Wallet retirement, and designation changes must preserve the same invariants.
- Add Goals to desktop navigation and use the approved Goals position on mobile. Move Wallets to **More** on mobile while preserving Wallet access from Home and desktop navigation. Use the Lovable Goals header and approved shared patterns for the page, forms, empty states, and progress. Localize the page and shared action feedback in English and Arabic. Keep unfinished form input on failure and use the existing confirmation patterns for destructive actions.

## Testing Decisions

- Use the existing authenticated Worker API integration harness with local D1 as the primary automated test entry point. Exercise the same requests the app uses and assert public responses, visible state, and financial outcomes. Use existing Wallet and Debt tests as precedents for exact values, active Membership checks, stale confirmations, retry safety, atomic Corrections, and concurrent writes. Use the existing category-reference tests as a precedent for mutation races involving a referenced record.
- Create USD and LBP goals, with and without deadlines, before and after Wallet setup. Exercise goal edits, currency locking, above-target progress, passing a deadline, and a reached goal dropping below target after a release or target change.
- Start with a $500 Wallet and $350 earmarked across two goals. Accept a contribution of up to $150, reject an excess contribution, and reject an ineligible currency or Wallet. Verify multiple Wallets can back the same goal. Race submissions that would jointly exceed capacity and retry an uncertain submission without recording it twice.
- Record a $200 purchase against the $500 Wallet with $350 earmarked. Verify the purchase succeeds, the Wallet shows $300, the goals retain their earmarks, and both affected goals report the same $50 Wallet shortfall. Verify that replenishing the Wallet or releasing earmarks clears the warning when coverage is restored. Cover Transfers, Balance Adjustments, and Corrections that create a shortfall. Verify that an explicit release, Transfer, and new contribution moves earmarks to the new Wallet.
- Verify that contributions and releases leave Wallet Balances, All Transactions, Net Cash Flow, and Monthly Budgets intact. Retain coverage for Savings Category Expenses as ordinary spending.
- Exercise partial and full releases, Correction history, confirmed deletion, and entry order. Record a $100 contribution, an $80 release, and another $100 contribution. Verify that correcting the first contribution to $50 fails and identifies the conflicting release even though the final total would remain positive. Verify that Correction and deletion cannot create unfunded new earmarks and that failed or conflicting writes leave the record and its history consistent.
- Verify one Emergency Reserve designation per Workspace, changing and clearing it, and the difference between the reserve target, earmarked amount, and Wallet shortfall. Exercise goal archive, restore, and permanent deletion, including the zero-earmark and designation prerequisites. Verify Wallet retirement is blocked while earmarks remain and old Wallet names stay readable in history after eligible retirement.
- Verify Owner and Editor writes, Viewer reads, denied Viewer writes, current Membership checks, and isolation across Workspaces for goals, activity, and Wallet references.
- Walk through normal entry points in the browser in English and Arabic, on desktop and mobile. Verify navigation, creation, contributing, releasing, history, reserve designation, shortfall state, role restrictions, and shared action feedback. Compare the rendered page with the design handoff and the applicable Lovable shared patterns.

## Out of Scope

- Planned or automatic monthly contributions and projected completion dates.
- Available Money calculations, including how reserve coverage affects spendable money.
- Home goal summaries, Financial Calendar integration, reminders, and goal reporting.
- Direct cross-currency contributions, automatic reassignment of earmarks on a Transfer, and a combined release, transfer, and contribution action.
- Backdated or future-dated goal activity.

## Further Notes

Savings Goals is feature 7 in the roadmap. The approved Lovable Goals route is a placeholder. Its mock projections and USD-only fields are illustrative. Use the agreed requirements for goal behavior and the design handoff for production layout and action feedback. This specification is ready for ticket breakdown. Implementation requires separate approval.

[Roadmap](../../docs/ROADMAP.md) · [Glossary](../../GLOSSARY.md) · [Wallet earmarking ADR](../../docs/adr/0015-earmark-wallet-funds-for-savings-goals.md) · [Design handoff](../../docs/design/DESIGN_HANDOFF.md)
