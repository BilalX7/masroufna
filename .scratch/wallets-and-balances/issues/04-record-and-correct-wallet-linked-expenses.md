# 04: Record and correct Wallet-linked Expenses

[Feature spec](../spec.md)

**What to build:** An Owner can complete initial Wallet setup and activate tracking. From that point, Owners and Editors can record and correct both Income and Expense Payments in matching Wallets, with accurate current balances and preserved historical cash flow.

**Blocked by:** 03 — Record and correct Wallet-linked Income.
**Status:** ready-for-agent

Complete and reviewed.

## Acceptance Criteria

- [x] Complete the Owner's initial setup in one successful operation that creates one or more configured Wallets with their counted Opening Balances and Opening Dates and activates the Workspace. Activation remains enabled thereafter. A failed or retried setup preserves consistent state and avoids duplicates. Verify new and existing Workspace activation, role restrictions and drafts.
- [x] Require an active, matching Wallet when recording an Expense Payment after activation. Reuse the income Wallet-selection behavior, defaults, missing-currency explanation, preserved draft and Wallet-management return flow. The stable link belongs to the Payment and preserves the Expense's independent identity under ADR 0003.
- [x] An active Payment deducts its original amount from the selected Wallet. Earlier linked Payments and same-day Payments already included in the Opening Balance remain Historical Transactions. Existing pre-activation records remain unlinked; legacy Voided Payments make zero Wallet contribution. Preserve Expense details, Payer, Recorder, Billing Months, confirmed rate and original amount.
- [x] Enforce actual Payment dates today or earlier at the server boundary. Keep legacy future-dated Payments readable under existing history rules and validate new or changed effective dates before linkage.
- [x] Correct dates, currencies, historical inclusion, Wallet assignments and amounts using the existing Expense and Payment Correction operation. Reverse the previous impact and reflect the corrected impact together; retain prior values, original Recorder and revision safeguards. Confirm permanent deletion and remove the Expense, Payment and related history consistently.
- [x] Apply the shared negative-balance confirmation to new Payments, Corrections and deletions that produce or worsen a negative result, including effects on multiple Wallets. Display resulting balances and revalidate when intervening records change the result.
- [x] Show linked Payments with their Wallet, signed effect and historical status in Wallet details and existing Expenses and All Transactions views. Preserve current voice and manual entry, Category behavior, navigation context, expense and reporting totals and existing legacy Void presentation.
- [x] Revalidate Wallet status, dates, currency, roles and Workspace on each mutation, including stale forms, failed writes, repeated submissions and concurrent changes. Use shared feedback and refresh relevant Wallet and history views after success.
- [x] Verify migrated history, atomic activation, both Income and Expense linkage, default and missing Wallets, historical cutoff, currency and date Corrections, voids, future dates, deletion, negative confirmation, Workspace roles and duplicate submissions through the local Worker/D1 boundary. Check the full setup and both entry flows in the browser on desktop and mobile in English and Arabic; run tests, type checking and build.

## Comments

Implemented in `2213b3e`, with review fixes in `4730433`. The focused Worker/D1 tests, type checking and production build passed. The disposable Workspace walkthrough exercised setup activation, retained drafts after an activation conflict, linked USD and LBP entry, negative-balance review, Correction and Wallet history at 360 px and 1440 px in English and Arabic. The full suite was skipped at the user's request. [Learning note](../../../docs/tickets/wallets-and-balances/04-record-and-correct-wallet-linked-expenses.md)
