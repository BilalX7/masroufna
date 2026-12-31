# Ticket 01 — Open Masroufna and record an Expense

## 1. What this ticket delivers

A parent can open Masroufna in English or Arabic, choose a local demo identity, and record an Expense in USD or LBP. They enter one amount, choose a Category and Payer, and set the Payment Date. For LBP, the form previews the USD equivalent using the rate the parent confirms. Either parent can open the saved Expense, and it appears in the month it was paid.

The reviewed Ticket 01 is the diff from `f3a66c3` to `597c902`. It contains the implementation commit `c5b830f` and review fixes in `597c902`. The original form opened as a screen and offered optional Billing Months. The later Lovable follow-up is in the local working tree against `4cdbc81`. It opens the form as a dialog and adds voice and typed suggestions, an optional Note in place of visible Billing Months, and five Categories with Lovable icons. Use the ticket for the original acceptance criteria and the design notes for those follow-up choices. [Ticket 01](../../../.scratch/expense-entry/issues/01-open-and-record-expense.md) · [V1 spec](../../../.scratch/expense-entry/spec.md) · [Follow-up design notes](../../../.scratch/expense-entry/design-notes.md)

## 2. Files changed

Paths below are relative to the repository root. A file marked **Follow-up** was added or changed by the uncommitted Lovable work.

| Role | File | What it does and why it changed |
| --- | --- | --- |
| Screen | `src/App.tsx` | Added the landing, monthly list, and details screens, then wired a successful save to open the saved Expense. **Follow-up** keeps the monthly screen mounted behind the dialog and displays Note. |
| Screen | `src/ExpenseForm.tsx` | Added the amount-first form, LBP preview, validation feedback, and save action. **Follow-up** adds the dialog, suggestion preview integration, Note input, and icon picker. |
| Screen | `src/ExpenseQuickEntry.tsx` | **Follow-up** takes a typed sentence or browser transcript, previews suggestions, and applies them after **Use this**. |
| Screen | `src/components/CategoryPicker.tsx` | **Follow-up** renders each production Category with the matching icon and applies the selected ID to the form. |
| Screen | `src/CorrectionHistory.tsx` | **Follow-up** displays previous Notes and hides old Billing Months entries from the visible history. Ticket 03 originally added this file. |
| Screen | `src/copy.ts` | Added English and Arabic labels, localized errors, and date formatting. **Follow-up** adds Note and microphone copy. |
| Screen | `src/components/ui.tsx` | Added reusable buttons and form controls. Review adapted their variants and class merging to the shadcn/ui conventions used in the app. |
| Screen | `src/lib/utils.ts` | Added the class-name merge helper used by the UI controls. |
| Screen | `src/main.tsx` | Mounted React and loaded the IBM Plex font files and stylesheet. **Follow-up** adds Inter for the Lovable dialog. |
| Screen | `src/styles.css` | Added the landing and form styles, layout rules, and responsive spacing. **Follow-up** styles the dialog and category menu. |
| Screen | `index.html` | Added the Vite HTML entry point with the viewport definition and the React mount element. |
| Module interface | `shared/expenses.ts` | Defined the Expense, Payment, Session, and input shapes shared by the browser and Worker. **Follow-up** adds Note, its length limit, and the new Category IDs. |
| Module interface | `src/api.ts` | Added the typed browser calls for session, record, lookup, and month, plus a way for the UI to read server errors. |
| Module interface | `server/http.ts` | Exposed the Expense routes and converted HTTP requests and domain errors into JSON responses. |
| Module interface | `server/local.ts` | Added the loopback-only demo sign-in adapter. Review repaired the case where an inactive parent had a stale local cookie. |
| Module interface | `server/index.ts` | Added a hosted Worker entry point that served assets and denied protected API requests until hosted identity was configured. Ticket 05 later added that identity path. |
| Rules | `server/household-expenses.ts` | Added parent checks, Expense validation, recording, lookup, and month selection. **Follow-up** stores Note and preserves its previous value when corrected. |
| Rules | `shared/money.ts` | Added decimal parsing and the USD equivalent calculation. Review gave Amount and Payment Rate separate parser functions shared by the form and Worker. |
| Rules | `src/expense-suggestions.ts` | **Follow-up** interprets English and Lebanese Arabic text and returns the amount, currency, and Category it can recognize. |
| Database | `db/migrations/0001-household-expenses.sql` | Created the household member, Expense, and Payment tables, their links, and indexes used for lookup and month queries. |
| Database | `db/local-parents.sql` | Seeded demo identities so the local environment could exercise two approved parents and a child account. |
| Database | `db/migrations/0004-expense-notes.sql` | **Follow-up** adds a nullable `note` column to `expenses`. |
| Tests | `test/household-expenses.test.ts` | Added integration tests using local D1. Review added stale-cookie recovery. **Follow-up** covers Notes, legacy data preservation, and the new Categories. |
| Tests | `test/expense-suggestions.test.ts` | **Follow-up** covers English and Lebanese Arabic parser output, ambiguous input, and the expanded Category list. |
| Config | `.gitignore` | Excluded local dependencies, database state, and build outputs from version control. |
| Config | `package.json` | Added development, database, build, type-check, and test commands. **Follow-up** adds Inter and the Radix Select dependency and includes the parser tests in `npm test`. |
| Config | `package-lock.json` | Records exact dependency resolutions for repeatable installs. **Follow-up** updates it with the dialog font and picker dependencies. |
| Config | `vite.config.ts` | Joined React, Tailwind, and the Worker build. Its dev-server branch selects the local Worker and database binding. |
| Config | `cloudflare.config.ts` | Set the hosted Worker entry point and asset handling for the production build. |
| Config | `wrangler.local.json` | Defines the local D1 binding and entry point. Review renamed the file from `wrangler.local.jsonc` and switched Vite to a JSON import. |
| Config | `components.json` | Configures the shadcn/ui style, aliases, RTL support, and icon library. |
| Config | `tsconfig.json` | Sets TypeScript checking for the browser, Worker, and tests. |
| Documentation | `README.md` | Added the local setup, verification commands, and a two-Expense walkthrough. |
| Documentation | `public/licenses/ibm-plex-sans.txt` | Ships the license for the self-hosted English IBM Plex font. |
| Documentation | `public/licenses/ibm-plex-sans-arabic.txt` | Ships the license for the self-hosted Arabic IBM Plex font. |
| Documentation | `public/licenses/shadcn-ui.txt` | Added the license for the shadcn/ui code adapted in review. |
| Documentation | `.scratch/expense-entry/issues/01-open-and-record-expense.md` | Records the acceptance criteria, completion, and checks reported after review. |
| Documentation | `.scratch/expense-entry/design-notes.md` | **Follow-up** records the approved popup, suggestions, Note, and Category decisions. |
| Documentation | `.scratch/expense-entry/spec.md` | **Follow-up** points readers to the newer Note and Billing Months decision. |
| Documentation | `AGENTS.md` | **Follow-up** makes Lovable the visual reference for approved UI work. |
| Documentation | `GLOSSARY.md` | **Follow-up** defines Note as optional free text on an Expense. |

## 3. How the pieces connect

Use the grocery test as a concrete example. Mom records 20 USD of groceries paid by Dad on November 18, 2026. She opens **Add Expense**, enters the amount, chooses Groceries and Dad, sets the Payment Date, and taps **Save expense**. The reviewed ticket used a screen at that first step. The current local build uses a dialog and follows the same save path. [Grocery test](../../../test/household-expenses.test.ts) · [Form](../../../src/ExpenseForm.tsx)

```text
Phone: Mom taps Save expense
  -> ExpenseForm validates the draft and calls api.record(input)
  -> POST /api/expenses sends amount, currency, Category, Payer, and Payment Date
  -> Local Worker resolves Mom's identity from the demo session
  -> HTTP handler checks the request origin and calls householdExpenses.record
  -> Module checks Mom's membership, validates the input, and checks Dad as Payer
  -> D1 batch inserts Expense (Groceries, Recorder Mom) and Payment (20 USD, Payer Dad)
  -> Module joins both rows and returns the saved Expense with HTTP 201
  -> App selects November and opens the saved ID
  -> Expense details call GET /api/expenses/:id and render the saved values
```

The browser sends the chosen **Payer** ID. The Worker sets the **Recorder** from the signed-in identity. The USD Payment stores a `null` rate. For the EDL variation, `900000` LBP divided by its saved `90000` LBP-per-USD rate yields `10.00` USD. The November Payment Date puts it in November spending. [HTTP handler](../../../server/http.ts) · [Household Expenses module](../../../server/household-expenses.ts) · [Money rules](../../../shared/money.ts)

### How speech turns into an Expense draft

```text
Tap microphone -> Browser speech service -> Transcript in the dialog
                                               |
Type a sentence -> Understand -----------------+
                                               v
                           suggestExpense(text) -> Preview -> Use this
                                                               |
                                                               v
                                            Expense draft -> Save expense
```

1. **Speech to text.** `toggleMicrophone` in `ExpenseQuickEntry.tsx` requests the browser's `SpeechRecognition` or `webkitSpeechRecognition`. It requests `ar-LB` for Arabic and `en-US` for English. `onresult` updates the transcript as the browser returns it. `onend` sends that text to `preview`. A second tap stops listening, and closing the dialog aborts an active session. If the browser is unsupported or permission is denied, the dialog shows feedback and the parent can type the sentence. [Microphone code](../../../src/ExpenseQuickEntry.tsx#L43) · [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)
2. **Text to fields.** `suggestExpense` runs JavaScript rules in the browser for both speech and typing. It normalizes Arabic digits, looks for one amount and any scale word, and matches currency and Category terms. For “دفعت ٣ ملايين ليرة على البنزين” it suggests amount `3000000`, currency `LBP`, and Category `fuel`. [Parser](../../../src/expense-suggestions.ts#L51) · [Parser tests](../../../test/expense-suggestions.test.ts)
3. **Fields to storage.** **Use this** calls `applySuggestion` and updates the draft. The parent checks the values, enters a Note separately if desired, and taps **Save expense**. The request sends the form fields. The transcript stays in the dialog, and some browsers send audio to their own speech service to recognize it. [Form](../../../src/ExpenseForm.tsx#L83) · [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)

## 4. Decisions made

| Choice | Alternative set aside | Reason and evidence |
| --- | --- | --- |
| One original amount and one currency per Payment. Store the confirmed rate for LBP. | Multiple currencies in a single v1 Expense. Recomputing historical payments using today's rate is an **inferred** alternative. | Keeping the input rate with the Payment makes the historical conversion reproducible when the suggested rate changes. [V1 spec](../../../.scratch/expense-entry/spec.md) · [ADR 0001](../../adr/0001-preserve-payment-amounts-and-rate.md) |
| Store one Expense and one linked Payment with stable identities. Save them in an atomic batch. | A single combined record is an **inferred** alternative. | The join costs a lookup. A future wallet link can point to the Payment while the Expense keeps its identity. [ADR 0003](../../adr/0003-store-expenses-and-payments-separately.md) |
| Group by Payment Date and let the parent describe the bill's coverage separately. | Group EDL spending by the months the bill covered. | The monthly figure shows when money actually went out. The original form stored Billing Months. The follow-up uses Note for new descriptions and preserves legacy data. [V1 spec](../../../.scratch/expense-entry/spec.md) · [Follow-up design notes](../../../.scratch/expense-entry/design-notes.md) |
| Require a verified identity and active parent membership on the server. Resolve the Recorder from that identity. | Trust a Recorder value supplied by the browser. | The spec requires private household access and accurate attribution even if the other parent paid. [V1 spec](../../../.scratch/expense-entry/spec.md) |
| Start with an amount-first layout. | The prototype explored two other layouts. | Design notes record approval of layout A and that all three layouts fit a 360 px Arabic viewport. Why layout A won is `reason not recorded`. [Design notes](../../../.scratch/expense-entry/design-notes.md) |
| Offer a preview for voice and typed suggestions. Require **Use this** to apply them and a separate Save tap. | Copy the prototype's sample speech fallback or silently choose a currency. | The follow-up records real browser speech, typed fallback, and an explicit currency choice when a suggested amount has no recognized currency. **Inferred:** Previewing the fields gives the parent a chance to catch a parser mistake before saving. Why each keyword and the 300-character Note limit were chosen is `reason not recorded`. [Follow-up design notes](../../../.scratch/expense-entry/design-notes.md) |
| Store the previous Note when a parent edits or clears it through Correction. | Overwrite the Note without keeping its prior value. | The existing Correction decision preserves a traceable record of previous values, editor, and time. [ADR 0004](../../adr/0004-preserve-values-on-correction.md) · [Follow-up design notes](../../../.scratch/expense-entry/design-notes.md) |

## 5. Tests and their limits

| Test or check | Rule it demonstrates |
| --- | --- |
| USD groceries | Dad can look up what Mom recorded. `20.00` becomes the stored amount `20`, and the displayed equivalent is `20.00`. Payer and Recorder are distinct. |
| LBP EDL | Arabic digits and grouping separators parse correctly. The original LBP amount and rate survive lookup, the USD equivalent is `10.00`, and the Expense appears in November. The March query returns an empty list. |
| Signed-out visitor, unapproved identity, and child | The Household Expenses interface denies record, lookup, and month review to each identity. |
| Invalid Expense | Zero or invalid rate, invalid currency, Category, Payer, date, or Billing Months are rejected, and the month stays empty. |
| Inactive local parent | A stale cookie is cleared, and the still-active parent can sign in. This is the fifth test added through review. |
| Follow-up Notes and categories | Both parents can save, correct, or clear an optional Note. Previous Notes remain in history, omitted legacy data survives Correction, and all five added Categories contribute to monthly totals. |
| Follow-up parser | English and Lebanese Arabic phrases can produce suggestions. Ambiguous amounts or currencies are left for the parent, and broad Education can coexist with School bus. |

The ticket records a manual 360 px Chrome walkthrough for both languages and both demo parents. The latest local check passed 22 tests, type checking, and the build. The browser walkthroughs for the follow-up used simulated speech results and fixture API responses. Real speech on a parent's phone, browser microphone permission in the hosted app, and a full browser-to-hosted-D1 save were outside those checks. The original ticket also had no test that deliberately failed the second create insert to show rollback of the first insert. [Tests](../../../test/household-expenses.test.ts) · [Parser tests](../../../test/expense-suggestions.test.ts) · [Ticket review notes](../../../.scratch/expense-entry/issues/01-open-and-record-expense.md)

## 6. What this changes for later work

- **Ticket 02 and the Expenses page.** Ticket 01 created lookup and a month-scoped read. Ticket 02 added the combined USD total and currency and Category breakdowns. **Inferred:** The separate Expenses page can reuse the record shape and formatting. Its all-month view, Note search, and filters need a broader read interface than the existing month query. [Ticket 02](../../../.scratch/expense-entry/issues/02-review-monthly-spending-in-usd.md)
- **Correction and Void.** Later tickets build on the same Expense and Payment IDs. A Correction updates the existing pair and records the prior values. Void keeps the record for review and excludes its Payment from spending. [Ticket 03](../../../.scratch/expense-entry/issues/03-correct-expense-and-preserve-history.md) · [Ticket 04](../../../.scratch/expense-entry/issues/04-void-duplicate-expense.md)
- **Wallets.** A wallet link can reference a Payment ID. Supporting installments or several currencies on one Expense would require revisiting the v1 one-Payment relationship and its database constraint. [ADR 0003](../../adr/0003-store-expenses-and-payments-separately.md) · [V1 spec](../../../.scratch/expense-entry/spec.md)
- **Voice.** The follow-up feeds browser speech and text into the same form. **Inferred:** A future speech provider could supply text at that boundary and reuse the validation and save path. [Quick entry component](../../../src/ExpenseQuickEntry.tsx) · [Expense form](../../../src/ExpenseForm.tsx)
- **Advisor.** Saved original amounts and rates make past conversions traceable. For questions such as “Can we travel to Turkey next year?” or “When can I buy this phone?”, the advisor needs inputs such as cost, available savings, future income, commitments, and the protected reserve. ADR 0002 assigns the numbers to a calculation and gives AI the job of interpreting the question and explaining the result. [ADR 0002](../../adr/0002-calculate-advisor-affordability.md) · [Glossary](../../../GLOSSARY.md)

## 7. Risks, shortcuts, and uncertainties

- **Local demo sign-in.** The demo cookie represents a selected test identity. Keep this adapter on loopback and use the separate hosted identity path for a release. Ticket 05 documents that later work. [Local Worker](../../../server/local.ts) · [Ticket 05](../../../.scratch/expense-entry/issues/05-verify-private-release-and-recovery.md)
- **Retries.** The form disables Save while a request is in flight. **Inferred:** A save that succeeds but loses its response could produce a second Expense if the parent retries. The create path generates fresh IDs for each call. [Expense form](../../../src/ExpenseForm.tsx) · [Create operation](../../../server/household-expenses.ts)
- **Browser speech.** Real dictation depends on the browser, microphone permission, and language support. The parser uses rules and can miss a phrase. The preview lets a parent check its output before applying it. [Quick entry component](../../../src/ExpenseQuickEntry.tsx) · [Expense suggestions](../../../src/expense-suggestions.ts)
- **Legacy data and rollout.** Billing Months are hidden in the current UI and retained in storage. The Note column is additive. The local migration was applied and checked against the local API. The hosted migration belongs to the release of the follow-up. [Note migration](../../../db/migrations/0004-expense-notes.sql) · [Follow-up design notes](../../../.scratch/expense-entry/design-notes.md)

## 8. Concepts to know before changing the code

| Concept | What to look for |
| --- | --- |
| Expense and Payment | The Expense holds what the household spent money on and who recorded it. The linked Payment holds how much was paid, in which currency, by whom, and when. [Types](../../../shared/expenses.ts) · [Initial schema](../../../db/migrations/0001-household-expenses.sql) |
| React form state | `draft` is the parent's unsubmitted input. Fields update it and `save` validates it before creating the request. `busy` controls the form while that request is in flight. [Expense form](../../../src/ExpenseForm.tsx) |
| TypeScript and validation | `ExpenseInput` documents what the browser sends. The Worker receives `unknown` and checks it at runtime because anyone can construct an HTTP request without TypeScript. [Shared types](../../../shared/expenses.ts) · [Server validation](../../../server/household-expenses.ts) |
| Authorization | Knowing who signed in is the first check. The server then verifies the person is an active parent in the household and scopes reads and writes to that household. [Household Expenses module](../../../server/household-expenses.ts) |
| Atomic batch and foreign key | The two inserts belong to one operation. The Payment's `expense_id` references its Expense, and its unique constraint permits one Payment per Expense in v1. [Create operation](../../../server/household-expenses.ts) · [Initial schema](../../../db/migrations/0001-household-expenses.sql) |
| Decimal strings | Money arrives as text such as `"٩٠٠٬٠٠٠"`. The parser normalizes the digits and separators, then uses decimal arithmetic to calculate the USD equivalent without binary float conversion. [Money rules](../../../shared/money.ts) |
| Correction history and revision | The revision is the saved version of the Expense. The server checks it before a Correction and writes the old values in the same batch as the edit. [Correction operation](../../../server/household-expenses.ts) · [ADR 0004](../../adr/0004-preserve-values-on-correction.md) |
| Integration test boundary | The tests call the Household Expenses interface against a fresh local D1 database loaded with migrations. This exercises validation and SQL together while keeping test data separate from real records. [Test setup](../../../test/household-expenses.test.ts) |

## 9. Quiz

1. Mom records 20 USD of groceries that Dad paid for. Who is the Payer, who is the Recorder, and where does each identity come from?
2. An EDL bill covers January through March and is paid in November. The Payment is 900,000 LBP at 90,000 LBP per USD. Which month includes the Payment, and what USD equivalent appears?
3. A parent says “300 for fuel.” What can **Use this** fill, and what must still happen before the app records an Expense?

### Answers

1. Dad is the Payer selected in the form. Mom is the Recorder because the server resolves the signed-in parent and records her ID.
2. November includes it because the Payment Date is in November. The equivalent is 10.00 USD, using the rate saved on that Payment.
3. The suggestion can fill amount `300` and Category **Fuel**. The parent must choose USD or LBP, check the form, and tap **Save expense**. Fill in **Note** separately if needed.
