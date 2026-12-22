# Ticket 03 — Record and correct Wallet-linked Income

## 1. What this ticket delivers

An Owner or Editor in a tracking-active Workspace can record Income into a matching USD or LBP Wallet. The form suggests the Default Wallet or the sole eligible Wallet, retains the draft when a matching Wallet is missing, and lets an Owner create one and return to the same Income form. On the Wallet's Opening Date, the member specifies whether the receipt was included in the Opening Balance.

Members can review Income in their Wallet details, Income ledger and All Transactions. A Correction releases the previous Wallet impact and applies the corrected impact while preserving the original Recorder, confirmed rate and previous values. The form previews both affected Wallet Balances. A Correction or Delete that causes or worsens a negative balance requires explicit confirmation.

The implementation is based on `78e73e3`. The implementation commit is `cbf3f44` and the review fixes are in `cde855c`. [Ticket 03](../../../.scratch/wallets-and-balances/issues/03-record-and-correct-wallet-linked-income.md) · [Feature spec](../../../.scratch/wallets-and-balances/spec.md) · [ADR 0008](../../adr/0008-start-wallet-tracking-with-opening-balances.md) · [ADR 0012](../../adr/0012-derive-wallet-balances-from-authoritative-movements.md)

## 2. Files changed

| Area | Files | What changed |
| --- | --- | --- |
| Database | `db/migrations/0021-income-wallets.sql` | Adds the nullable Wallet reference and Opening Balance inclusion flag to Income and indexes Wallet references. Existing records keep their identities and remain unlinked. |
| Domain | `shared/income.ts`, `shared/wallets.ts`, `shared/money.ts`, `shared/request-errors.ts` | Defines Wallet assignment, historical inclusion, previous assignment values, projected balances and errors. Native amounts are summed using exact minor units. |
| Worker | `server/wallet-balances.ts`, `server/workspace-income.ts`, `server/workspace-wallets.ts` | Computes Wallet Balances from Opening Balances and applicable Income, checks assignments and projected results, and guards mutations with the reviewed state. Reads Wallet Income history from the authoritative source. |
| Read and HTTP contracts | `server/transaction-sources.ts`, `server/http.ts`, `src/api.ts` | Carries the current Wallet association into Income and the shared Transaction read model. Returns the projected balances when negative-balance confirmation is required. |
| Income forms and feedback | `src/IncomeForm.tsx`, `src/WalletSelection.tsx`, `src/WalletForm.tsx`, `src/WalletBalanceReview.tsx`, `src/DeleteIncomeAction.tsx`, `src/DeleteRecordAction.tsx` | Adds Wallet selection, same-day inclusion, draft-preserving Wallet creation, before-save balance preview and shared warning confirmation. |
| History and navigation | `src/IncomeScreen.tsx`, `src/CorrectionHistory.tsx`, `src/HistoryLedger.tsx`, `src/ExpensesHistory.tsx`, `src/WalletsScreen.tsx`, `src/App.tsx` | Displays Wallet labels, historical records, prior assignment values and linked Income. Wallet history uses Load more, and opening an Income detail preserves the Wallet detail context on return. |
| Localization | `src/copy.ts` | Adds English and Arabic Wallet selection, balance projections, inclusion, restoration and negative-balance messages. |
| Verification | `test/household-expenses.test.ts` | Covers native balances, historical inclusion, cross-currency Corrections, replay, permissions, archive restoration and negative-balance review. Updates migration fixtures to check preserved source data and exercise the current Worker after the complete schema upgrade. |

## 3. How the pieces connect

Imagine a USD Wallet that opened with $100. Dad receives $25.25 after the opening count.

```text
Dad opens Add income
  -> Wallet selection loads the Workspace tracking state and active Wallets
  -> The USD Default Wallet is suggested
  -> Dad enters 25.25 USD and chooses Received after the opening count
  -> The form previews the Wallet Balance of 125.25 USD
  -> POST /api/income sends the draft, Wallet ID and opening inclusion
  -> Worker resolves Dad's active Membership and validates the Income and Wallet
  -> D1 inserts the Income with its Wallet association under the reviewed state guard
  -> The Wallet reads 100 + 25.25 = 125.25 USD
  -> The Income ledger includes 25.25 USD in the receipt month
```

If Dad corrects the receipt to 89,500 LBP in an LBP Wallet, the old USD Wallet returns to $100 and the selected LBP Wallet gains 89,500 LBP. The Correction records the previous amount, currency, date or Wallet inclusion when changed. The record's ID and original Recorder survive. Income reports use the confirmed Income Rate and the corrected receipt date.

The server reads the affected Wallets and their applicable Income amounts together. The mutation requires those reviewed Wallet states to still match when D1 executes the write. A changed state produces a conflict or a new negative-balance review. The Correction history and source update are a single batch. The balance follows the saved source records. [Income operations](../../../server/workspace-income.ts) · [Wallet balance review](../../../server/wallet-balances.ts) · [Shared projection](../../../shared/wallets.ts)

## 4. Decisions made

| Choice | Reason and evidence |
| --- | --- |
| Store a Wallet reference on the existing Income row. | ADR 0006 preserves the authoritative Income record and ADR 0012 derives Wallet Balances from those source records. |
| Keep legacy Income unlinked and mark earlier linked receipts historical. | ADR 0008 establishes the Opening Balance cutoff and same-day inclusion choice. Cash-flow reporting still follows the receipt date. |
| Preview native-currency effects and use an authoritative server warning for negative balances. | The feature spec requires both review of Corrections and explicit confirmation when a balance becomes or grows more negative. |
| Compare the affected Wallet states in the write itself. | **Inferred:** the guarded amounts protect the confirmed result against intervening writes without persisting a second editable balance. |
| Let the Owner create the missing Wallet from a nested form. | The ticket requires access to Wallet management and draft preservation. **Inferred:** sharing the existing Wallet creation form keeps the Income draft in its current dialog. |
| Share the assignment requirement, historical-date rule and signed projection between browser and Worker. | Review found duplication. The common projection uses exact native amounts, while the Worker validates current membership and Wallet eligibility before saving. |

## 5. Tests and their limits

| Test or check | Rule it demonstrates |
| --- | --- |
| Tracking-active Income in two currencies | USD receipt of 25.25 increases a USD Opening Balance of 100 to 125.25. LBP 89,500 increases the LBP Wallet by 89,500 regardless of the confirmed Income Rate. |
| Earlier, same-day and later receipts | An earlier linked receipt and a same-day receipt already counted in the Opening Balance remain available in financial reporting. A corrected later receipt counts in the Wallet. Previously unlinked Income remains unlinked when unrelated details change. |
| Corrections and Delete | A date and currency Correction reverses the previous Wallet effect and applies the new one, retaining Recorder and previous values. The Wallet and ledger reflect deletion; a stale revision is rejected. |
| Negative-balance review and race | A negative projected balance requires confirmation, and additional Income changes the required review. A write that reaches D1 after a concurrent movement disagrees with its reviewed state and fails safely. The test uses a controlled opening-balance fixture to represent an existing outgoing impact, since Payment linkage belongs to Ticket 04. |
| Access, status and replay | A Viewer cannot mutate Income. Foreign or newly archived Wallets cannot be assigned. Retaining an archived historical association is permitted, and a Correction that produces a nonzero balance restores the Wallet. Concurrent delivery of one Income submission produces a single receipt. |
| Browser walkthrough | Recorded USD and LBP Income through the normal forms in English and Arabic at 360 px and 1440 px. Created missing matching Wallets from retained drafts, reviewed the default selection, both ledgers and Wallet detail navigation, and corrected Income into another Wallet with both projected balances visible. Confirmed and cancelled the shared negative-balance dialog using a controlled warning response, then verified cancellation and permanent deletion through the local Worker. A controlled Wallet overview response verified sole-eligible selection and the required choice when multiple Wallets have no default. Viewers reviewed Income and Wallet details in English on desktop and Arabic on a phone. |

The browser walkthrough used a disposable local D1 Workspace with tracking explicitly enabled. The genuine negative-balance validation and concurrent update behavior were exercised at the Worker/D1 boundary. All 110 tests, production build and type checking passed after the review fixes. The build has the existing non-blocking client chunk-size warning.

## 6. Review

**Standards.** The review identified a missing monetary typography class on a historical zero effect, duplicated assignment and historical-date rules, and duplicated desktop/mobile Wallet labels. The fixes apply the `money` class, share the domain rules, and reuse the history label presentation.

**Spec.** The review found that ordinary Corrections needed a preview of the resulting balance of each affected Wallet. It also raised Wallet history pagination. The fixes add the before-save projection of both Wallets and Load more for the linked Income history. The combined movement history and server-side filtering belong to Ticket 11.

## 7. What this changes for later work

- **Ticket 04.** Reuse the Wallet assignment hook, signed projection and confirmation dialog for Expense Payments. A Payment contributes a negative signed amount, and its stable Wallet link belongs to the Payment. After both paths are ready, activation becomes available.
- **Wallet lifecycle.** Current and previous Income Wallet references must be considered when checking permanent Wallet deletion eligibility. Archived Wallets restored following a financial change are reported to the member through the shared feedback.
- **Ticket 11.** Extend the Wallet history to Payment, Transfer, Currency Exchange and Balance Adjustment sources, preserving the signed balance effect and the existing ledger totals.

## 8. Concepts to know

| Concept | Where to look |
| --- | --- |
| Authoritative Income | The Income row holds the original amount, confirmed rate, date, Category and Recorder. The new Wallet fields identify a linked receipt and its opening inclusion. [Income migration](../../../db/migrations/0021-income-wallets.sql) |
| Historical Transaction | A linked receipt before the Opening Date, or one already counted on that date, has zero Wallet impact and remains in Income reporting. [ADR 0008](../../adr/0008-start-wallet-tracking-with-opening-balances.md) |
| Native balance | The balance combines the Opening Balance and applicable original-currency movements. The Workspace Exchange Rate is used only for the Estimated Wallet Value. [ADR 0011](../../adr/0011-separate-wallet-valuation-from-confirmed-transaction-rates.md) |
| Reviewed balance state | The server checks membership, Income revision, matching Wallet currency/status, Opening Date and the applicable amounts at the mutation boundary. [Wallet review](../../../server/wallet-balances.ts) |
| Negative confirmation | The server returns the affected projected balances and checks the confirmed values against a fresh calculation before saving. [Warning dialog](../../../src/WalletBalanceReview.tsx) |

## 9. Quiz

1. A Wallet opens with $100. A $25 receipt is already included in the opening count. What balance does it show, and does the receipt count in Income reporting?
2. How does correcting a $25 Wallet-linked receipt to 89,500 LBP affect the two Wallets?
3. Why can the server return another negative-balance warning after a member confirms the first one?

### Answers

1. The balance stays at $100. The receipt counts in Income reporting for its receipt month.
2. The old USD Wallet releases $25. The LBP Wallet gains 89,500 LBP if the corrected receipt is balance-affecting. Its USD equivalent in the ledger still uses the confirmed Income Rate.
3. Other financial writes may have changed an affected Wallet since review. The server recalculates the result using current authoritative records and requires confirmation of a changed negative projection.
