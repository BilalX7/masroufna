# 01: Open the existing household as a Workspace

**What to build:** Let the two existing parent accounts sign in to the same Workspace with explicit Owner and Editor roles. Keep their Expenses and history intact. Apply the new roles to the existing Expense flows so each member can see and act on the records their role allows.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Upgrade existing sample data with an explicitly selected Owner and the other active parent as Editor. Both can sign in and manage shared Expenses. Preserve the existing financial and member identities, original amounts and Payment Rates, historical names, Corrections, legacy Voids, and history and monthly totals.
- [ ] Use the verified identity and current active Membership on the server to determine the role and Workspace for each Expense operation. Reject access by signed-out, uninvited, inactive, and legacy child identities. Verify that members of another Workspace cannot read or change records, including through details, history filters, counts, totals, or Payer selection.
- [ ] An Owner or Editor can record, correct, and confirm deletion under the existing Expense rules. They can select any active member of the same Workspace as Payer, including a Viewer.
- [ ] A Viewer can open Expenses, Correction history, and spending totals through read-only screens. Their session offers read actions, and the server rejects attempts to add, correct, or delete an Expense.
- [ ] Verify these behaviors through server requests against a local D1 database using sample Owner, Editor, and Viewer Memberships. Check role-specific UI against the existing Lovable layout in English LTR and Arabic RTL.
