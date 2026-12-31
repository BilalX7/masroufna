# Ticket 01 — Open the existing household as a Workspace

## 1. What this ticket delivers

Mom and Dad can sign in to the same demo Workspace and continue managing its Expenses as Owner and Editor. The Demo Viewer can read the same Expenses, Correction history, and spending totals. The Owner and Editor can record, correct, and delete Expenses under the existing rules, including choosing an active Viewer as Payer. [Ticket 01](../../../.scratch/workspace-and-permissions/issues/01-open-existing-household-as-workspace.md) · [Workspace and permissions spec](../../../.scratch/workspace-and-permissions/spec.md)

Commit `512390b` records the Expense history, confirmed deletion, and design work that was already present when this ticket began. Use that commit as the base for reading the Workspace ticket diff. [Confirmed deletion ADR](../../adr/0005-permanently-delete-expenses.md)

## 2. Files changed

| Role | File | What changed |
| --- | --- | --- |
| Migration | `db/migrations/0005-workspace-roles.sql` | Adds a Workspace role to existing member rows. Assigns Owner to Mom and Editor to Dad in the demo household. The schema rejects roles on legacy child rows and allows at most one active Owner per Workspace. |
| Demo data | `db/local-parents.sql`, `server/local.ts` | Seeds the same two parent roles for fresh databases and adds a loopback-only Demo Viewer account. |
| Server rules | `server/household-expenses.ts` | Looks up current Membership by verified identity. Uses its Workspace for details, history, totals, and writes. Keeps historical attribution readable and requires an active same-Workspace Membership when choosing a new Payer. |
| Session and requests | `shared/expenses.ts`, `server/http.ts`, `server/index.ts` | Sends the current role and Workspace in the session. Uses one role check for Expense writes, transcription, and client actions. The HTTP session retains `parent` and `parents` as field names for compatibility. |
| Screens | `src/App.tsx`, `src/MonthlyDashboard.tsx`, `src/ExpensesHistory.tsx`, `src/components/AppNavigation.tsx`, `src/styles.css` | Keeps Home, Expenses, and details available to Viewers. Removes their write controls and gives each ledger row a details affordance through its Note or Category. |
| Verification | `test/household-expenses.test.ts` | Covers existing-data upgrade, read-only access, and Workspace isolation through the local and hosted Worker handlers backed by local D1. |
| Release setup | `README.md` | Documents the demo roles and how to explicitly assign hosted roles to existing member IDs. |

## 3. How the pieces connect

1. The local Worker resolves a demo identity from the loopback-only session. The hosted Worker validates the Cloudflare Access assertion before using its email identity.
2. The Expense service loads the active Membership from D1 and takes both the Workspace and role from that row. All records are selected within that Workspace.
3. The read paths use the same Expense, Payment, Correction, and legacy Void records. The Viewer receives totals and can open details from the ledger or monthly view.
4. The write paths require Owner or Editor. For a new Payer, the server checks active Membership in that same Workspace. A Correction can keep its original historical Payer while another field changes.

The migration test shows why keeping the existing IDs matters. It opens $20 in USD and LBP 895,000 at the originally confirmed rate of 89,500, preserves the Correction and Void, and returns the same $30.00 converted total. The historical Payer and Recorder are still visible. [Original Payment values ADR](../../adr/0001-preserve-payment-amounts-and-rate.md) · [Separate Expense and Payment ADR](../../adr/0003-store-expenses-and-payments-separately.md) · [Correction history ADR](../../adr/0004-preserve-values-on-correction.md)

## 4. Decisions and review

- The existing household ID serves as the Workspace ID. The reason for retaining the storage name is inferred from the requirement to preserve identifiers and avoid rewriting financial history.
- Mom was selected explicitly as the demo Owner (**reason not recorded**). Hosted operators choose the actual Owner using the two existing member IDs before switching the Worker. [Release setup](../../../README.md)

### Standards review

The review found no documented standard violations. It identified three naming and maintainability concerns, plus one usability concern. The changes use Member terminology for the Workspace role, retain the existing session field names for compatibility, share the write-permission check, and make edit and delete controls explicit. The usability concern also came up in the spec review.

### Spec review

The review identified two gaps and found the changes stayed within scope. The database now rejects assigning a role to a legacy child record, while its historical attribution remains readable. On desktop, the Category opens details when an Expense has no Note.

## 5. Verification

Passed `npm run typecheck`, `npm test` with 31 tests, and `npm run build`. Chromium exercised all three roles at 390 px and 1440 px in English LTR and Arabic RTL, using an isolated local D1 database. The walkthrough checked Payer options for the Owner and Editor and opened Expense details and Correction history as a Viewer. The ledger, sidebar, and bottom navigation were compared with the approved Lovable screenshots and the mobile prototype. [Lovable design handoff](../../design/DESIGN_HANDOFF.md)
