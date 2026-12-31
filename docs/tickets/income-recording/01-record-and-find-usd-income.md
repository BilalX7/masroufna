# Income Ticket 01 — Record and find USD Income

## 1. What this ticket delivers

An Owner or Editor can open **Income**, record a positive USD amount with an Income Date and optional Note, and find the entry in the month it was received. A Viewer can open the same monthly list and entry details. The form defaults to today in Beirut, and the Worker records the signed-in Membership as the Recorder. The implementation is in `e3ecbc3` and the review fixes are in `a1e482e`. [Ticket 01](../../../.scratch/income-recording/issues/01-record-and-find-usd-income.md) · [Income Recording spec](../../../.scratch/income-recording/spec.md)

## 2. Files changed

| Role | Files | What changed |
| --- | --- | --- |
| Browser | `src/IncomeScreen.tsx`, `src/IncomeForm.tsx` | Add the month selector, empty state, ledger, details, and USD recording dialog. |
| Navigation and presentation | `src/App.tsx`, `src/components/AppNavigation.tsx`, `src/copy.ts`, `src/styles.css` | Put Income in the Workspace shell and apply the shared visual patterns in English and Arabic. |
| Request boundary | `src/api.ts`, `server/http.ts`, `server/index.ts`, `server/local.ts` | Connect the browser to the same Income routes in the hosted and local Workers. |
| Rules and data | `server/workspace-income.ts`, `server/workspace-memberships.ts`, `db/migrations/0008-income.sql` | Validate Income, scope reads to the active Workspace, and record entries only while the Recorder can write. |
| Shared rules and types | `shared/calendar.ts`, `shared/income.ts`, `shared/request-errors.ts`, `server/household-expenses.ts` | Share calendar validation and Beirut dates, describe the USD entry and request shapes, and reuse the Membership check for writes. |
| Tests | `test/household-expenses.test.ts` | Exercise recording, monthly lookup, validation, and access through the local Worker with migrated D1. |

## 3. How the pieces connect

Mom is viewing December and records 1,250.50 USD received on November 30 with the Note “November salary.”

```text
IncomeForm validates the amount and Income Date
  -> POST /api/income checks that the request came from Masroufna
  -> Workspace Income resolves Mom's active Owner Membership
  -> D1 inserts the entry with Mom's Membership ID and the November 30 receipt date
  -> IncomeScreen selects November and reloads that month's list
  -> View details reads the saved entry and Recorder by ID
  -> Back returns to the November list
```

The list filters by the saved Income Date and sorts newest first. If dates tie, recording time and entry ID keep the order consistent. The Worker scopes both list and detail queries to the authenticated Workspace. Recorder names come from the saved Membership row, which retains its attribution when the member loses access. [Workspace Income module](../../../server/workspace-income.ts) · [Income screen](../../../src/IncomeScreen.tsx)

## 4. Decisions made

| Decision | Rationale |
| --- | --- |
| Preserve the original amount and currency. | The spec follows the original-value rule from Expenses. A USD entry has no Income Rate, and the API represents that with `null`. [Original value ADR](../../adr/0001-preserve-payment-amounts-and-rate.md) |
| Use a Workspace-scoped Income table with a receipt-date index. | The Workspace and receipt month are the two filters for the ledger. The choice of a composite index and the tie-break order are inferred from that query. [Migration](../../../db/migrations/0008-income.sql) |
| Reuse the positive-decimal amount parser and the existing Writer role rules. | Income uses the app's two-decimal amount input and permits the same Owner and Editor roles to record. The Worker checks access again in the insert statement so a concurrent Membership change can take effect before the write. |
| Adapt the existing ledger, month selector, and form patterns. | The production shell supplies navigation and the shared controls. The desktop ledger uses a table, and the phone ledger uses a stacked list. [Design handoff](../../design/DESIGN_HANDOFF.md) · [Published prototype](https://masroufna.lovable.app/) |

## 5. Review and verification

### Standards

Review caught an unintended change to the shared Expense form grid, an off-center Add expense button for Editors on phones, and inconsistent month label styling. The follow-up restored the Expense grid, centered the Editor's button, applied the date styling to the month label, and made the Income submit button explicitly pill-shaped.

### Spec

Review identified a possible date and amount overlap on a narrow phone. The follow-up lets the amount wrap onto its own line when space is tight. It also makes the receipt-order test record the earlier receipt a minute later, so the test distinguishes Income Date order from recording order.

### Checks

- All 48 tests, TypeScript checks, and the production build passed after the review fixes.
- Worker tests covered Owner and Editor recording, Viewer reads and rejected writes, isolation between Workspaces, role changes and removal, retained Recorder attribution, and the Beirut midnight boundary.
- A local Chromium walkthrough used a fresh migrated D1 database and checked December and November, invalid inputs, saving, reopening, details, and returning to the selected month. It covered English and Arabic at 1440px desktop widths and at 390px and 320px phone widths. A Viewer opened details without a recording action, and an Editor recorded the largest accepted amount at 320px.
- Rendered screens were compared with the desktop ledger, dashboard month selector, and form screenshots, plus the published prototype's phone ledger and dialog. [Design screenshots](../../design/screenshots/)

## 6. What this changes for later work

The Income entry has its own stable ID, original amount, Income Date, and Recorder. Later Income tickets extend that entry with LBP and its confirmed Income Rate, then with Correction history and confirmed deletion. The Expense ADRs describe the precedents for storing prior values and deleting related records together. [Correction history ADR](../../adr/0004-preserve-values-on-correction.md) · [Deletion ADR](../../adr/0005-permanently-delete-expenses.md)

## 7. Risks, shortcuts, and uncertainties

The browser walkthrough used Chromium with responsive viewports and a local Worker. Hosted sign-in and physical phone browsers remain outside this verification. The browser checks were one-off walkthroughs. The Worker tests are the repeatable regression coverage in the repository.

## 8. Concepts to know before changing the code

- The **Income Date** is the household's receipt date. Storing it as `YYYY-MM-DD` keeps month placement stable across time zones.
- The **Recorder** is the Membership that recorded the entry. Active Membership and the current role govern access to new requests. The stored Membership ID preserves attribution for old entries.
- An **Income Rate** is the confirmed LBP-per-USD rate for an LBP entry. Ticket 01 records USD only.

## 9. Quiz

1. Where does a November 30 receipt go if someone records it in December?
2. What happens to an Editor's past Recorder attribution when the Owner removes that Editor's access?
3. Why can a Viewer read an entry even though their request to record Income returns an error?

### Answers

1. November. The ledger uses the saved Income Date.
2. The entry still points to the original Membership. That person loses access on subsequent requests.
3. The Worker requires an active Membership for reads and an Owner or Editor role for recording.
