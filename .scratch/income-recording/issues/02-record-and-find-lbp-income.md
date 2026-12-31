# 02: Record and find LBP Income

[Feature spec](../spec.md)

**What to build:** An Owner or Editor can record LBP Income with a confirmed Income Rate. Members can find the original LBP amount in the relevant month and review the saved rate.

**Blocked by:** 01 — Record and find USD Income.

**Status:** ready-for-agent

Implementation requires separate product owner approval.

## Acceptance Criteria

- [ ] Selecting LBP displays an editable Income Rate in LBP per USD, initially suggested at 90,000. Saving confirms the displayed rate. A missing or invalid rate blocks saving in the form and is rejected by the server.
- [ ] An LBP entry preserves the original amount, currency, Income Date, and exact confirmed Income Rate. The month list shows the original LBP amount. Entry details show the saved rate, including after navigating away and reloading.
- [ ] Local Worker tests against D1 cover both the suggested rate and an override such as 89,500 on a 895,000 LBP entry. They verify the original values after rereading, date-based month selection, and USD entries without a rate.
- [ ] On phone and desktop in English LTR and Arabic RTL, verify switching between USD and LBP, confirming an overridden rate, and reading the saved amount, date, and rate.
