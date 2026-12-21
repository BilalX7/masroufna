# Custom Categories

Status: ready-for-agent

Product scope, domain decisions and testing boundaries approved.

All eight implementation tickets are complete and reviewed. The final local verification passed 97 tests, TypeScript, the production build and bilingual responsive browser checks. [Ticket learning notes](../../docs/tickets/README.md#custom-categories)

## Problem Statement

Workspace members currently record Expenses and Income using predefined Categories. Each household has different spending patterns and sources of Income, and the starter catalogs cannot express every classification that members need for searching, filtering, monthly reviews and future budgets. Owners need to personalize the shared catalogs while keeping financial records, historical classifications and Correction history understandable to everyone in the Workspace.

## Solution

Give each Workspace its own Category Catalog, initialized with the current Expense and Income Categories. The Owner manages the two catalogs from Settings → Categories, including creating, renaming, customizing, archiving, restoring and deleting eligible Categories. Owners can also create Categories while recording or correcting a Transaction. Editors use the active Categories in the existing forms, and all members see the same Category names and appearance in financial history and reviews. Stable Category identities keep existing records grouped through changes to names and appearance. Archiving preserves historical references, and permanent deletion is available when a Category has no remaining references.

## User Stories

1. As a new Workspace Owner, I want the current Income and Expense starter Categories available immediately, so that I can begin recording Transactions without configuring a catalog first.
2. As an existing Workspace member, I want my existing Categories, Transactions and Correction history carried forward, so that I can continue reviewing my finances after the upgrade.
3. As an Owner, I want my Workspace's Category Catalog to be independent of other Workspaces, so that I can organize my household's own financial records.
4. As an Owner, I want to open Categories from Settings on desktop and mobile, so that I can manage the shared catalog conveniently.
5. As an Owner, I want separate Expense and Income tabs, so that I can manage spending classifications and sources of money received independently.
6. As an Owner, I want to search Categories by name in either language, so that I can quickly find the Category I want to manage.
7. As an Owner, I want to create an Expense Category, so that I can track a kind of spending that matters to my household.
8. As an Owner, I want to create an Income Category, so that I can identify a source of money received that matters to my household.
9. As an Owner, I want to provide an English name, an Arabic name, or both, so that I can personalize Categories in the language I use.
10. As a Workspace member, I want the name in my selected language when available and the supplied name otherwise, so that every Category remains recognizable in both language settings.
11. As an Owner, I want to choose a Category's icon and color from the approved design palette, so that members can recognize it at a glance.
12. As an Owner, I want to rename predefined and custom Categories, so that their labels suit my household's terminology.
13. As an Owner, I want to update a Category's icon and color, so that I can improve its appearance throughout the app.
14. As a Workspace member, I want to see the current Category name and appearance on older Transactions, so that I can recognize renamed Categories in my financial history.
15. As a Workspace member, I want Expenses and Income to remain grouped under their original Category identity when its name changes, so that historical totals remain accurate.
16. As an Owner, I want duplicate names within an Income or Expense catalog to be rejected, so that members can distinguish Categories when selecting and filtering them.
17. As an Owner, I want to use the same name in the Expense and Income catalogs if appropriate, so that I can describe incoming and outgoing money using familiar terms.
18. As an Owner, I want to see how many recorded Expenses or Income entries are assigned to each Category, so that I can understand its usage before changing or removing it.
19. As an Owner, I want to archive a Category that I no longer need for new Transactions, so that active pickers contain relevant choices.
20. As a Workspace member, I want archived Categories to remain visible on historical Transactions, in Correction history, filters and spending breakdowns, so that I can continue reviewing earlier records.
21. As an Owner, I want a distinct Archived section, so that I can find Categories that are no longer available for new assignments.
22. As an Owner, I want to restore an archived Category, so that members can use it for new Transactions again.
23. As an Owner, I want to permanently delete an unused Category, including an unused predefined Category, so that my catalog contains the classifications I need.
24. As an Owner, I want to confirm a permanent Category deletion, so that I avoid accidental removal.
25. As an Owner, I want to understand why deleting a Category is unavailable when it is still referenced by a Transaction or Correction, so that I can choose whether to archive it.
26. As an Owner, I want the app to allow deletion after all current and historical references have been removed, so that a Category with no remaining financial history can be removed.
27. As an Owner, I want the catalog to retain at least one active Category for each Transaction type, so that the household can continue recording both Expenses and Income.
28. As an Owner, I want the Category type to be clearly established when creating a Category, so that it can be used for the appropriate kind of Transaction.
29. As an Owner or Editor, I want to select one active Expense Category in the Expense form, so that spending appears in the correct group.
30. As an Owner or Editor, I want to select one active Income Category in the Income form, so that money received appears in the correct group.
31. As an Owner or Editor, I want to search the Category picker, so that a personalized catalog remains easy to navigate as it grows.
32. As an Owner, I want to create a new Category directly from either Transaction form, so that I can classify a new kind of Expense or Income as soon as it arises.
33. As an Owner, I want the newly created Category selected automatically and my unfinished Transaction details retained, so that I can continue recording without reentering information.
34. As an Owner, I want to cancel quick creation and return to my unfinished form, so that I can continue with my original Category choice.
35. As an Editor, I want to use the latest Categories managed by the Owner, so that our shared records follow the same classifications.
36. As an Owner or Editor correcting a Transaction assigned to an archived Category, I want to retain its existing Category while correcting other details, so that I can maintain the record's historical classification.
37. As an Owner or Editor, I want to change a Transaction to another active Category through a Correction, so that a mistaken classification can be fixed while its previous value remains reviewable.
38. As a member with Uncategorized Income, I want to find and review those older entries and assign an active Income Category when correcting one, so that older financial records can be classified.
39. As an Owner or Editor with a form open when a Category becomes unavailable, I want a clear validation message and my draft preserved, so that I can choose an active Category without losing my work.
40. As an Owner or Editor who uses typed or spoken Expense entry, I want active custom Category names recognized in English and Arabic, so that the entry suggestions reflect my personalized categories.
41. As an Owner or Editor, I want to review suggested Categories before applying them, so that I can confirm the classification when several meanings are possible.
42. As a Workspace member, I want to filter the Expenses, Income and All Transactions ledgers by Category, including historical Categories, so that I can find the records relevant to my review.
43. As a Workspace member, I want identically named Income and Expense Categories distinguishable in the All Transactions filter, so that I can select the intended records.
44. As a Workspace member, I want Home's spending breakdown to use the current names and appearance of the relevant Expense Categories, including archived ones, so that it accurately reflects the selected month.
45. As a Viewer, I want to see the same Category names, marks, filters, details and financial totals as other members within my read-only access, so that I can understand the shared records.
46. As an Owner, I want only Owners to change the Category Catalog, so that the established responsibility for Workspace settings is respected.
47. As a Workspace member, I want Category data and financial records accessible only to members of the corresponding Workspace, so that our classifications and financial history remain private.
48. As a Workspace member, I want understandable loading, empty, validation and retry states, so that I can recover from failures while using Categories.
49. As a Workspace member, I want the management and selection experience to work in English LTR and Arabic RTL on phones and desktops, so that I can use it comfortably in either language.

## Implementation Decisions

### Category Catalog and migration

- Follow the domain glossary and the decision to preserve Category identities and historical references. Use one Workspace-scoped Category Catalog with two distinct flat collections, Expense Categories and Income Categories. Each Expense or Income entry has one Category of its corresponding type. The type of an existing Category is permanent. An Owner who creates an unused Category with the wrong type can delete it and create one of the intended type.
- Initialize every existing and newly created Workspace with the current 17 Expense Categories and seven Income Categories, retaining their established identities, English and Arabic labels, icons and colors. The existing defaults become manageable Categories within their own Workspace. Preserve all existing Transaction identities, original amounts, confirmed rates, attribution, Billing Months, legacy Void records and Correction references during migration. Preserve the compatible starter identifiers used by existing records and avoid duplicate seeds if initialization is retried.
- Make category validation and display depend on the authenticated Workspace's Category Catalog, including for existing starter identifiers. Update the persistence constraints that currently restrict Income to predefined identifiers. Persist stable Category identities and their type, names, icon, color and active or archived status. Category identities remain stable through changes to labels and appearance, and Transactions retain their existing source-specific identities.
- Keep legacy Uncategorized Income as a reserved historical classification. Include it in historical displays and relevant filters, and retain it in Correction history. It is unavailable for new Income assignments and is outside the manageable starter catalog. Correcting an older Uncategorized Income entry requires selecting an active Income Category before saving.
- Require at least one nonblank name in English or Arabic and permit a second name. Resolve the label in the current app language when supplied and fall back to the other name. Trim name input and enforce unique effective names within each Workspace and Category type, including archived Categories, with case-insensitive comparison for English names. The two types may share the same name. Validate icon and color against the supported choices from the approved design.

### Lifecycle, roles and historical references

- Limit catalog creation, updates, archiving, restoration and permanent deletion to the active Workspace Owner. Owners and Editors can assign active Categories of the correct type when recording or correcting financial entries. Viewers have read-only access to shared Category presentation and relevant history filters. Enforce active Membership, role, Workspace and type at the server request boundary, including direct API calls and requests from stale sessions.
- Owners can rename and change the appearance of both predefined and custom Categories. Resolve the current name, icon and color for the Category's existing Transactions, Home spending breakdown, details, filters and Correction history. Category changes keep the stable identity, historical financial grouping and previous category assignments preserved in existing Correction records. There is no per-Transaction Correction for an update to the catalog's label or appearance.
- Archiving stops new assignments while retaining the Category and its current presentation for historical Transactions, including older Voided Expenses and Correction history. Archived Categories remain available as historical ledger filters and in the spending breakdown for periods where they have recorded spending. Allow an Owner or Editor to retain a Transaction's existing archived Category when correcting other fields. Assigning a different Category requires an active Category of the correct type. Restore an archived Category to make it available for new assignments again.
- Permit permanent deletion, with confirmation, of predefined or custom Categories when no current Transaction or retained Correction references the Category. A legacy Voided Expense is a current reference for this eligibility rule. A Category previously assigned to an Expense or Income remains referenced if the old assignment appears in a retained Correction. When the related financial entry and its Correction history are permanently deleted through the existing Transaction deletion flow, those references cease to block Category deletion. Determine eligibility against the complete current Workspace data at the time of the deletion request.
- Maintain at least one active Expense Category and at least one active Income Category in each Workspace. Reject archive or delete operations that would remove the last active Category of its type. Give the Owner a localized explanation when an operation is unavailable.
- Keep the catalog consistent when writes are retried, fail partway through, or run concurrently. Enforce uniqueness, the minimum active count and deletion eligibility atomically with the corresponding mutation. Coordinate Category assignment and Correction writes with lifecycle changes so that a concurrent operation cannot create a dangling or newly invalid assignment. Retain the existing revision and atomic Correction behavior for financial records.

### Category management and Transaction entry

- Add Settings → Categories for Owners in the existing application shell, with Expense and Income tabs, searchable lists of active Categories and a distinct Archived section. Show each Category using the current localized label, icon and color, the count of currently associated Expenses or Income entries, and the available management actions. Include legacy Voided Expenses in association counts where relevant. Explain when historical Correction references or the minimum active count prevent deletion even if a Category's current association count is zero.
- Provide create and edit forms with type established at creation, English and Arabic name fields, and icon and color selectors. Provide archive, restore and eligible permanent delete actions, with confirmation for permanent deletion. Refresh the displayed catalog, counts and available actions on successful mutations. Provide localized loading, empty, validation, error and retry states.
- Use the approved Lovable design handoff, reference category marks, semantic colors, icon library, settings navigation and existing form and list patterns. The reference Settings route is a placeholder, so build the Category management screen using those established visual patterns. Follow the reference's responsive shell, accessibility, English LTR and Arabic RTL layout, typography, spacing and component styling. Use the reference as read-only design guidance and adapt components to the current production architecture.
- Replace static picker choices with the appropriate current active catalog in both record and Correction forms. Preserve current labels for an existing archived assignment in a Correction form and make that assignment retainable until the member changes it. Make pickers searchable and keep the category icon and color treatment consistent with the ledger and Home.
- Show an Owner-only Add category action within the Expense and Income forms, with the type determined by the form. On successful creation, refresh the choices, select the new Category, and return to the unfinished Transaction with all draft details intact. On cancellation, retain the previous Category choice and draft. Apply the same Owner-only management permission on the server. If a chosen Category becomes unavailable while a form is open, reject the invalid assignment, refresh the choices and let the member correct the selection without losing the draft.

### Expense recognition

- Extend the existing typed and spoken Expense recognition to match the current English and Arabic names of active Expense Categories, including custom names. Preserve the existing predefined keyword recognition for unchanged starter Categories. When a starter Category is renamed, use its current names and discontinue its old predefined keyword mappings, so that renaming Groceries to Pets cannot cause the old supermarket keyword to suggest Pets.
- Exclude archived and deleted Categories from suggestions. Preserve the existing behavior of leaving Category unselected when matches are ambiguous and requiring the member to review and apply a suggestion. Preserve existing recognition of amounts, currencies and Lebanese Arabic expressions and use the same Category validation at save time as manual entry.

### Financial history and reporting

- Reuse the shared Transaction read model and existing authoritative Expense, Payment and Income records. Expose stable type-qualified Category identities and the Workspace's current Category metadata through the existing read and filter contracts. Keep current and historical Categories resolvable for details, ledger rows, Correction history, Category marks and summaries. The All Transactions filter groups Category choices by type, including labels that are identical across the two catalogs.
- Preserve the existing ledger filters, pagination, source-specific mutations, navigation context, legacy Void treatment and exact conversion and total calculations. Apply Category filters using identity and type, with counts and summaries covering the complete matching set. A catalog rename, appearance change, archive or restore updates presentation and availability without changing the transactions, the selected reporting period or financial totals. An individual Transaction Correction that changes Category updates spending groupings and matching filter results through the existing shared read model.
- Keep Home's monthly Expense Category breakdown grouped by stable Category identity, using the current localized Category metadata. Archived Categories with spending in the selected month remain in the breakdown. Preserve the existing monthly Income, spending and Net Cash Flow calculations, exact rounding, saved rates, recent records and historical review behavior.
- Preserve the Category identities for future Category-based budgets and financial reports. The budget limits, rollover and treatment of existing budget references will be specified when the Monthly Budgets feature is discussed.

## Testing Decisions

- Use the approved existing local Worker request boundary against migrated D1 for catalog persistence, initialization, permissions, transaction operations and financial reads. Exercise observable request responses, saved and returned financial records, available actions and reported results. The existing Workspace, Expense, Income, Transaction Ledger and monthly Net Cash Flow integration tests provide prior art. Extend the existing Expense recognition tests at their suggestion input/output boundary and use the normal browser entry points for the management and record-form workflows.
- Migrate a Workspace with existing Income and Expenses, USD and LBP rates, a Category Correction and a legacy Void. Verify the seeded catalogs, preserved identifiers, labels and appearance, previous references and identical financial records and totals. Open a new Workspace through the Pilot Invitation flow and verify it receives the starter catalog once and can immediately record both kinds of Transaction.
- Test both Owner and non-Owner requests across the catalog lifecycle. Verify that Owners can manage their own catalogs, Editors can assign valid Categories, and Viewers can read relevant Category data but cannot mutate Transactions or catalogs. Reject cross-Workspace access and assignment attempts, wrong-type Categories and requests after a Membership or role change. Check that changes to one catalog do not affect another Workspace.
- Cover creation with English-only, Arabic-only and bilingual names, current-language fallback, icon and color choices, blank or invalid input, duplicates within the same type including archived Categories, and equal names across the two types. Exercise editing current labels and appearance without replacing the Category identity or changing associated records or amounts.
- Exercise archiving a used Category, excluding it from new assignments, retaining it on a Correction of other fields, restoring it, and reassigning a Transaction to an active Category with previous identity retained in Correction history. Test deletion of an unused predefined and custom Category, rejection for both current assignments and retained historical references, legacy Voids, and deletion after the last reference has been permanently removed. Verify that the last active Category of each type cannot be archived or deleted.
- Cover competing Category creation, archive, deletion and Transaction assignment operations where eligibility could change between reads and writes. Verify the catalog and Transaction records remain consistent on rejected or retried operations and the existing stale Transaction revision checks continue to work.
- Record and correct Income and Expenses using custom Categories in both currencies. Verify that current names and appearances are visible in details, the three ledgers, Correction history and Home. Exercise historical and active Category filters, identical names across types, combined filters, complete matching counts and summaries, archived Categories, legacy Uncategorized Income and Voided Expenses. Compare totals before and after catalog-only changes and after an individual Category Correction, preserving the exact saved-rate and rounding rules.
- Extend typed and spoken Expense suggestion cases for custom English and Arabic names, multiword names, unchanged starter keywords, renamed starter Categories, archived and deleted Categories, and ambiguous matches. Retain coverage of existing amount and currency recognition. Verify through the form that a suggestion can be reviewed and applied and cannot save an unavailable Category.
- Walk through Settings → Categories on desktop and mobile as Owner, Editor and Viewer. Exercise both tabs, search, creation, editing, archive, restoration, association counts, disabled deletion explanations, cancellation and confirmed deletion. Verify quick creation from both Expense and Income forms and preservation of drafts on success, cancellation and validation failure. Exercise a stale Category selection and request failure through the UI. Check English LTR and Arabic RTL, including fallback names, labels of varied lengths, icon colors and navigation. Compare shared UI surfaces and Category presentation with the Lovable handoff, reference and saved screenshots.
- Run the established automated tests, type checking and production build, and verify the complete feature through its normal application entry points.

## Out of Scope

- Hierarchical or nested Categories and multiple Categories assigned to one Transaction.
- Bulk reassignment or merging of Categories.
- A wider Workspace settings redesign or frontend migration.
- Monthly Budget limits, budget rollover, Wallet balances, transfers, recurring obligations, expanded analytics, report exports and AI-driven classification.
- A new Income voice-entry workflow or changes to the underlying money, rate, date, attribution and Correction rules beyond integrating the Category Catalog.

## Further Notes

- [Product roadmap](../../docs/ROADMAP.md) · [Domain glossary](../../GLOSSARY.md)
- [ADR 0007 — Preserve Category identities and historical references](../../docs/adr/0007-preserve-category-identities-and-references.md) · [ADR 0004 — Preserve previous values on Correction](../../docs/adr/0004-preserve-values-on-correction.md) · [ADR 0006 — Shared Transaction read model](../../docs/adr/0006-share-transaction-read-model.md)
- [Workspace and permissions spec](../workspace-and-permissions/spec.md) · [Expense entry spec](../expense-entry/spec.md) · [Transaction Ledgers spec](../transaction-ledgers/spec.md) · [Monthly Net Cash Flow spec](../monthly-net-cash-flow/spec.md)
- [Approved design handoff](../../docs/design/DESIGN_HANDOFF.md) · [Lovable reference](../../docs/design/lovable-reference/) · [Expense popup reference](../../docs/design/screenshots/expense_popup.png) · [Expenses ledger reference](../../docs/design/screenshots/expenses_page.png)
