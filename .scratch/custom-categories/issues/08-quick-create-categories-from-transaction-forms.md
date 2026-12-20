# 08: Quick-create Categories from Transaction forms

[Feature spec](../spec.md)

**What to build:** While recording or correcting an Expense or Income entry, an Owner can create a new Category of the appropriate type, select it automatically and continue the unfinished Transaction. Editors retain the existing selection workflow.

**Blocked by:** 03 — Create and use custom Income Categories.
**Status:** ready-for-agent

## Acceptance Criteria

- [ ] Add an Owner-only Add category action to the Expense and Income create and Correction forms. Open the shared Category creation experience with the type set by the originating form and reuse existing bilingual name, duplicate, fallback, color and icon validation and Workspace-scoped Owner creation operation.
- [ ] Saving a new Category refreshes the originating picker's choices and selects the new stable Category identity automatically. Keep every unfinished Transaction detail, including amount, currency, confirmed rate, date, Note and applicable Expense Payer and Billing Months fields, as well as the originating record and navigation context.
- [ ] Cancelling quick creation returns to the unchanged draft and previous Category selection. Validation and request failures give localized feedback without losing draft information or creating duplicate Categories when the operation is retried.
- [ ] The new Category appears in Settings and can be used by other authorized members through the normal Workspace catalog reads. Continue to enforce the Owner-only mutation permission on the server, including when the member's access or role changes after opening the form. Editors can search and select active Categories, and Viewers retain read-only access.
- [ ] Exercise quick creation from both record and Correction forms, in both types and currencies, including successful save, automatic selection, cancellation, duplicate or invalid name, request failure and permission change. Verify the saved Transaction and its Category through the existing request and financial review boundaries. Check the complete interaction on desktop and mobile in English LTR and Arabic RTL against approved form, modal and Category mark patterns. Run the established tests, type checking and production build.
