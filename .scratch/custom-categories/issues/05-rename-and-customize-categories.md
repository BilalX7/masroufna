# 05: Rename and customize Categories

[Feature spec](../spec.md)

**What to build:** Owners can change the English and Arabic names, icon and color of predefined and custom Categories, and all members see the current appearance throughout existing financial records and entry suggestions.

**Blocked by:** 03 — Create and use custom Income Categories; 04 — Recognize custom Expense Categories.
**Status:** ready-for-agent

Product owner approved implementation. Complete and reviewed.

## Acceptance Criteria

- [x] The Owner can open an existing predefined or custom Expense or Income Category in Settings, edit its names, icon and color, and save the changes. Use the same required-name, fallback, supported-choice and within-type uniqueness rules as creation, excluding the edited Category itself from duplicate checks. The Category's identity, Workspace and type remain stable. Apply validation atomically and enforce the Owner role and Workspace boundary on the server.
- [x] Existing Expenses, Income, ledger filters, details, Correction history, recent Expenses, Home spending breakdown and entry pickers resolve the Category's current name and appearance after the catalog update. Previously recorded Category references retain their identity, including references to historical assignments in Correction records. Catalog changes preserve amount, rate, date, revision, attribution, financial grouping and totals without adding per-Transaction Corrections.
- [x] Category usage counts and filtering continue to refer to the same stable identity after renaming. Identically named Categories from distinct types remain distinguishable in All Transactions, and duplicate names within the same type, including archived Categories where present, are rejected.
- [x] Typed and spoken Expense entry recognizes updated active names and excludes obsolete preset keywords for renamed starter Categories. Verify that renaming Groceries to Pets makes supermarket alone unavailable as a suggestion for Pets. Changing the icon or color alone preserves the Category's recognition behavior.
- [x] The management screen refreshes the edited Category and relevant financial views on the next read, with validation, failure, retry and cancellation states that preserve consistent saved data. Unauthorized updates and competing updates cannot create duplicate names or alter another Workspace's catalog.
- [x] Exercise updates through the existing Worker and D1 request boundary, including historical Correction references, unchanged financial summaries, Workspace and role enforcement and duplicate validation. Verify the edit form, refreshed presentation, picker, history and suggestions on desktop and mobile in English and Arabic against approved visual patterns. Run the established tests, type checking and production build.

## Comments

Implemented in `4a2bbfb`, with review fixes in `d1e8df2` and `1496866`. Standards review identified duplicate route matching and test read code. Spec review identified financial reads with stale Category metadata in another member's active Home or ledger, followed by Expense detail retry after a stale Delete conflict. The fixes share the path predicate and test read helper, and refresh the catalog with those financial reads. Independent re-reviews found no remaining material issues. The full suite passed 88 tests, TypeScript and the production build. Headless Edge walkthroughs used the built client, actual local Worker requests and disposable in-memory D1, across English and Arabic at desktop and phone widths. Verified edit, appearance preview, duplicate validation, cancellation, request failure and retry, financial and Correction history presentation, type-qualified filters, typed and simulated speech suggestions, role access and separate member refresh after month/filter changes and stale Delete conflict. The supplied Lovable screenshots and handoff guided the rendered comparison. The temporary browser test harness was removed. [Learning note](../../../docs/tickets/custom-categories/05-rename-and-customize-categories.md)
