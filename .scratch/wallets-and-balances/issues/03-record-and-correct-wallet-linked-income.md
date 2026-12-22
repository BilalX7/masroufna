# 03: Record and correct Wallet-linked Income

[Feature spec](../spec.md)

**What to build:** An Owner or Editor in a tracking-active Workspace can receive USD or LBP Income into a matching Wallet and review, correct or delete the entry while the affected Wallet Balances and Income history remain consistent. Verify the complete Income path using the local tracking-active Workspace.

**Blocked by:** 02 — Set up Wallets and view Opening Balances.
**Status:** ready-for-agent

Complete and reviewed.

## Acceptance Criteria

- [x] New Income in an active Workspace requires a currency-matching active Wallet. Select the currency's Default Wallet, otherwise the sole eligible Wallet, and allow the member to choose another. If no matching Wallet exists, preserve the draft and explain the Owner action needed; an Owner can access Wallet management and return to the draft.
- [x] Derive each Wallet Balance from its Opening Balance and current applicable Income entries in their original currency. Preserve the Income entry's authoritative identity, Category, Income Date, Recorder, original amount, confirmed rate and Note. Keep pre-activation Income readable and unlinked.
- [x] Link earlier Income for historical context while excluding it from Wallet calculations when dated before the Wallet's Opening Date. On the Opening Date, distinguish money already counted in the Opening Balance from later receipts. Later Income adds to the selected Wallet. Preserve Income and Net Cash Flow reporting for Historical Transactions.
- [x] Review the Wallet assignment and historical inclusion when an Income Correction changes currency or date. Release the old impact and apply the new impact together, including reassignment between Wallets. Preserve the previous values, original Recorder and Correction history. Keep previously unlinked Income unlinked when correcting unrelated details.
- [x] Confirm permanent deletion and reverse the current Income impact through the existing deletion operation. When a Correction or deletion causes or worsens a negative Wallet Balance, show the projected amount, require explicit confirmation and revalidate against current balances before committing. Cancellation preserves the entry and balances.
- [x] Show each linked Income entry in the appropriate Wallet details/history and existing Income and All Transactions views. Identify historical inclusion and unlinked records; show current original-currency effects and retain the existing Income total and rate calculations.
- [x] Enforce Workspace, role, valid date, Wallet currency and status, revision and retry safeguards on all reads and mutations. Preserve existing pre-activation Income entry and Correction behavior. Reuse the shared Wallet-selection, projected-balance review and financial feedback experience for the subsequent Expense slice.
- [x] Verify both currencies, default selection, missing or changed Wallet, same-day and earlier Income, legacy entries, corrections across dates and currencies, deletion, negative confirmation, concurrency, preserved reports and permissions at the local Worker/D1 integration boundary. Exercise the normal Income forms and histories in the active test Workspace on desktop and mobile in English and Arabic; run tests, type checking and build.

## Comments

Implemented in `cbf3f44`, with standards and specification review fixes in `cde855c`. All 110 tests, type checking and production build passed. The disposable local tracking-active Workspace was exercised in both languages at 360 px and 1440 px, with missing Wallet creation and retained draft, Default Wallet selection, linked history, cross-currency Correction and balance projections, deletion, and Viewer access. The integration tests verified the actual negative-balance and stale-confirmation safeguards using a controlled outgoing-impact fixture because Payment linkage is scheduled for Ticket 04. The browser warning interaction used a controlled response. [Learning note](../../../docs/tickets/wallets-and-balances/03-record-and-correct-wallet-linked-income.md)
