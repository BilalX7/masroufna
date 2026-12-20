# Custom Categories Ticket 04 — Recognize custom Expense Categories

## 1. What this ticket delivers

An Owner or Editor typing or dictating an Expense receives suggestions based on the Workspace's active Expense Categories. Custom names can be recognized in English and Arabic, including multiword names. The preview shows the current localized Category name and icon in its selected color. The member reviews and applies the suggested fields, then saves using the existing Expense form.

The reviewed diff runs from `55eee20` to `ede0f5e`. The implementation is in `61a1d22`, and the review refinements are in `ede0f5e`. [Ticket 04](../../../.scratch/custom-categories/issues/04-recognize-custom-expense-categories.md) · [Feature spec](../../../.scratch/custom-categories/spec.md) · [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md)

## 2. Files changed

| Role | File | What changed |
| --- | --- | --- |
| Recognizer | `src/expense-suggestions.ts` | Accepts the Workspace catalog alongside the entered text. Matches current names, retains the existing preset keywords for unchanged starter names, excludes unavailable Categories and returns a stable Category ID only when a single Category matches. Preserves significant punctuation and keeps monetary-looking words inside matched names from obscuring the payment amount. |
| Quick entry | `src/ExpenseQuickEntry.tsx` | Shares the same catalog-aware preview for typed text, browser speech and transcribed audio. Refreshes the catalog before offering suggestions and renders the proposed Category using the existing mark and localized label. |
| Catalog provider | `src/WorkspaceCategories.tsx` | Exposes the catalog loading state so the preview waits for the refreshed catalog and can recover amount and currency suggestions if the Category request fails. |
| Tests | `test/expense-suggestions.test.ts` | Supplies catalog fixtures at the existing recognizer input/output seam and covers custom names, ambiguity, punctuation, numeric names, renamed and archived starters, deleted and foreign Categories, and amount and currency regressions. |

## 3. How the pieces connect

For example, the Owner creates **Pet Grooming**, called **العناية بالحيوانات الأليفة** in Arabic, with a paw print icon. An Editor types `I paid $25 for Pet Grooming`, or says `دفعت ٩٠٠٠٠٠ ليرة عالعناية بالحيوانات الأليفة`.

```text
Typed sentence or speech transcription
  -> ExpenseQuickEntry stores the text for review and refreshes the Workspace catalog
  -> suggestExpense(text, catalog) normalizes the text
  -> Only active Expense Categories contribute name or preset keyword matches
  -> The unique matching Category supplies its stable ID
  -> The existing amount and currency parser supplies monetary suggestions
  -> CategoryLabel resolves the current localized name, icon and color
  -> Use this applies the fields to the Expense draft
  -> Save expense uses the existing validation and Worker request
```

The English sentence suggests amount `25`, currency USD and the Pet Grooming Category ID. The Arabic sentence suggests `900000`, currency LBP and the same Category ID. With a confirmed rate of 90,000 LBP per USD, the form displays a 10.00 USD equivalent. The record operation verifies the authenticated Workspace, active Expense Category and writer role again at save time. [Recognizer](../../../src/expense-suggestions.ts) · [Quick entry](../../../src/ExpenseQuickEntry.tsx) · [Expense form](../../../src/ExpenseForm.tsx) · [Server validation](../../../server/household-expenses.ts)

If a sentence mentions both Pet Grooming and Fuel, two Categories match. The preview still offers any unambiguous amount and currency. The member can choose the intended Category manually. If the chosen Category becomes unavailable before the save, the Worker rejects the write and the form retains the amount, currency, date and Note while refreshing the available choices.

## 4. Decisions made

| Choice | Alternative considered | Reason and evidence |
| --- | --- | --- |
| Require the current Workspace catalog as a recognizer input. | Maintain a global list of assignable starter Categories. **Inferred.** | Category eligibility and stable identities are scoped to the authenticated Workspace. The seam can exercise archived, deleted or renamed Categories using catalog fixtures. [Feature spec](../../../.scratch/custom-categories/spec.md) · [ADR 0007](../../adr/0007-preserve-category-identities-and-references.md) |
| Match both supplied names and retain preset keyword mappings only when both stored starter names are unchanged. | Keep the preset keywords after a rename. | The approved Groceries-to-Pets example requires an old supermarket keyword to stop suggesting Pets. Changing appearance alone retains matching. [Ticket 04](../../../.scratch/custom-categories/issues/04-recognize-custom-expense-categories.md) |
| Match contiguous word sequences and attached Arabic prefixes, preserving meaningful punctuation and symbol runs. | Match substrings or erase punctuation globally. **Inferred.** | Whole-name matching avoids a Pet Category matching the word carpet. It distinguishes typed `Food/Drink` from `Food-Drink` while permitting a spoken `food drink` phrase to match either and leaving ambiguous results unselected. Sentence punctuation remains separate from names such as C++. |
| Identify the ranges of matched multiword names before parsing monetary fields. | Treat every number within the sentence as a payment candidate. **Inferred.** | A label such as Formula 1 must remain recognizable while the separately stated $25 remains the suggested amount. A matched name containing only a monetary expression retains the existing amount and currency behavior. |
| Wait for the catalog refresh before offering the reviewed suggestion. | Immediately offer suggestions from the cached catalog while the request completes. **Inferred.** | An Editor may have an open draft while an Owner makes catalog changes. The current catalog should inform the suggestion, and the existing save validation handles any later change. |
| Apply the stable Category ID through the existing Expense form. | Write a transaction directly from a transcript. | The specification requires member review before applying fields and the same authorization and validation as manual entry. [Feature spec](../../../.scratch/custom-categories/spec.md) |

## 5. Tests and their limits

| Test or check | Rule it demonstrates |
| --- | --- |
| Custom English and Arabic names | Multiword names, attached Arabic articles and prefixes, one-language names, whole-word boundaries and stable Category IDs. |
| Ambiguous matches | Several matching Categories leave the proposed Category empty while preserving unambiguous monetary fields. |
| Punctuation and numerals | Distinct punctuation and symbol names remain distinguishable even at sentence endings. Category names such as Formula 1 and Dollar Store preserve the separately stated monetary expression. |
| Starter keywords and lifecycle fixtures | Appearance-only changes retain preset keywords. Renamed starters lose their original keyword mappings. The matcher excludes archived, absent and Income Categories, and the supplying Workspace determines eligible IDs. |
| Existing parser regression cases | Arabic digits, compound English and Lebanese Arabic numbers, half-million expressions, currencies and ambiguous amount behavior continue to work. |
| Browser walkthrough | Chromium desktop and phone layouts in English and Arabic. Typed and speech-derived suggestions show the correct mark, keep the draft empty until applied, and allow cancellation. Real local Worker saves confirm USD and LBP values and Category IDs. |
| Stale Category and refresh | A simulated stale catalog response cannot bypass the actual Worker Category validation through recognition or manual selection. The real draft survives rejection. A delayed refresh of an unavailable Category suppresses that suggestion while retaining the amount and currency. |

All 85 automated tests, TypeScript and the production build passed. Both independent reviews passed after sharing the word normalization, handling punctuation and monetary tokens in names, and waiting for catalog freshness. Browser verification used a disposable migrated D1 database, browser speech events and a test transcription response with a simulated microphone device. The rendered preview was compared with the approved Expense popup and speech preview patterns. The preview environment was removed after the walkthrough.

## 6. What this changes for later work

- Ticket 05 can update Category names, icons and colors. The recognizer already uses the current names and stops using preset mappings on a rename. The preview resolves current appearance through the shared Category mark.
- Tickets 06 and 07 can archive, restore or delete Categories. The matcher uses active catalog entries, so the same boundary determines availability when those lifecycle operations are introduced.
- Ticket 08 can add Category quick creation to transaction forms. Refreshing the same catalog will expose new names and active choices to the recognizer.

## 7. Risks, shortcuts and uncertainties

- Recognition remains a set of explicit language rules. Unfamiliar pronunciation, transliteration and ambiguous phrases may require a manual Category selection.
- Why each original predefined keyword and Arabic prefix was selected is `reason not recorded`. The existing regression tests verify the established behavior.
- The browser walkthrough used simulated browser speech and a synthetic transcription response. Actual speech quality and microphone permission behavior on a member's phone depend on the speech adapter and device.

## 8. Concepts to know before changing the code

| Concept | What to look for |
| --- | --- |
| Catalog scope | `activeCatalogCategories` supplies only the active entries of the requested Category type from the authenticated Workspace's catalog. [Shared catalog](../../../shared/categories.ts) |
| Name tokenization | Unicode normalization and word forms preserve English case-insensitive matching, Arabic prefix handling and significant symbols. [Recognizer](../../../src/expense-suggestions.ts) |
| Preset keyword mapping | Existing starter names retain their approved recognition terms. A name change makes recognition depend on current names. [Recognizer](../../../src/expense-suggestions.ts) |
| Suggestion versus draft | The Quick Entry preview represents the proposed fields. `Use this` applies them, while the Save action goes through the normal request and server validation. [Quick entry](../../../src/ExpenseQuickEntry.tsx) · [Expense form](../../../src/ExpenseForm.tsx) |
| Catalog freshness | The provider reports in-flight refreshes. The preview waits for the current data and the save path checks eligibility again. [Catalog provider](../../../src/WorkspaceCategories.tsx) · [Server rules](../../../server/household-expenses.ts) |

## 9. Quiz

1. The Owner changes the Groceries icon to a paw print while keeping both current names. Will the old supermarket keyword continue to work? What happens after renaming Groceries to Pets?
2. An Editor types `Paid $25 for Formula 1`, where Formula 1 is an active custom Expense Category. Which amount and Category should the preview show?
3. A recognized Category becomes archived between applying the suggestion and saving the Expense. What happens to the request and draft?

### Answers

1. The preset keyword continues to match after an appearance-only change. Renaming the Category disables old predefined keyword mappings and the current names determine recognition.
2. The preview suggests the 25 USD amount and Formula 1's stable Category ID. The number in the Category name belongs to its classification.
3. The Worker rejects the unavailable assignment. The form refreshes the catalog and retains the entered draft so the member can select an active Category.
