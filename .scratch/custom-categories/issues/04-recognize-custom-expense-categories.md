# 04: Recognize custom Expense Categories

[Feature spec](../spec.md)

**What to build:** Owners and Editors using typed or spoken Expense entry receive suggestions for the current Workspace's active Expense Categories, including custom English and Arabic names, and can review and apply those suggestions to their forms.

**Blocked by:** 02 — Create and use custom Expense Categories.
**Status:** ready-for-agent

## Acceptance Criteria

- [ ] Recognize matching current Expense Category names in both languages, including custom and multiword names, from the Workspace's supplied catalog. Resolve the proposed stable Category identity, current localized label and mark correctly in the review UI. Keep the existing typed and spoken entry workflows.
- [ ] Preserve predefined keyword recognition for unchanged starter Category names and preserve amount, currency, English and Lebanese Arabic expression recognition. Use current names and suppress the original preset keyword mappings when a starter's name changes, including the Groceries-to-Pets scenario. Changes to icons or colors alone preserve matching behavior.
- [ ] Suggest only active Expense Categories from the current Workspace. An archived or deleted Category, another Workspace's custom Category or an Income Category is unavailable to the matcher. Verify the matcher with catalog inputs representing these states so later lifecycle operations can use the same recognition boundary.
- [ ] When several Categories match, leave Category unselected and preserve other unambiguous suggestions. A member must review and apply the suggestion. An unavailable Category cannot be saved through recognition or manual entry, and stale suggestions are handled using the record form's Category validation behavior.
- [ ] Extend existing Expense recognition input/output tests for English and Arabic names, multiword and ambiguous matches, unchanged starter keywords, renamed starters, archived and deleted Categories, and existing amount and currency regressions. Verify typing and speech-derived suggestions through the existing Expense form, including applying and cancelling suggestions in English and Arabic. Run the established tests, type checking and production build.
