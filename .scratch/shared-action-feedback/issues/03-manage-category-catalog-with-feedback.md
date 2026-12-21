# 03 — Manage the Category Catalog with shared feedback

[Feature spec](../spec.md)

**What to build:** Integrate consistent success, error and centered confirmation experiences with ordinary Category Catalog management in Settings.

**Blocked by:** [02 — Correct, record and delete Transactions with shared feedback](02-correct-record-and-delete-transactions.md).

**Status:** ready-for-agent

Product owner approved the feature and ticket breakdown.

## Acceptance Criteria

- [ ] Show action-specific top-center success after confirmed create, rename, customization, Archive, Restore and permanent Delete for both Expense and Income Categories. Refresh the catalog, counts, visible Category metadata and available actions through the existing workflows.
- [ ] Require a centered warning with the Category name and relevant consequences before Archive or eligible permanent Delete. Explain that Archive prevents new assignments while preserving historical references. Explain the permanent removal effect for an eligible Delete. Restore and saves proceed directly. Cancelling a confirmation leaves the Category and its assignments unchanged.
- [ ] Retain the existing stable identities, language fallback, names, icons, colors, uniqueness, references, minimum active count and Owner-only management rules. Use existing atomic checks at write time, including a reference or eligibility change occurring after a confirmation opens.
- [ ] Show contextual centered errors and recovery when Category operations fail, retaining unfinished authorized form values and existing field validation. Handle unsafe or uncertain retries through the shared review path and avoid duplicate creation or lifecycle changes. Prevent duplicate feedback when an operation is handled in both a confirmation and the catalog.
- [ ] Verify Expense and Income management, successful and failed creation/customization, Archive cancellation and confirmation, Restore, eligible and blocked Delete, conflict or concurrent eligibility changes, and relevant role changes through normal Settings interactions and the existing Worker/D1 boundary. Compare rendered feedback with prototype C and the handoff at desktop and phone widths in both languages. Run the established tests, TypeScript and production build.
