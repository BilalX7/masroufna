# 05: Verify the private hosted release and recovery

**What to build:** Verify that both parents can privately use the hosted v1 on their own phones and that sample household records can be recovered from an export.

**Blocked by:** 02: Review monthly spending in USD, 03: Correct an Expense and preserve its history, and 04: Void a duplicate Expense.

**Status:** needs-info

- [ ] Obtain approval for any required hosting setup before provisioning. For the proposed Cloudflare setup, confirm the owner accepts the payment-details step for Access Free and keep the deployment on the agreed $0 plans.
- [ ] On both parents' phones, verify the app-owned bilingual landing screen, separate sign-ins, and access to the same sample household. Check the hosted sign-in experience with Arabic users.
- [ ] Verify that an unapproved identity cannot access Expense details or monthly totals. Protect or disable preview URLs. Confirm server-side identity verification and household authorization through the hosted path.
- [ ] Walk through the USD groceries and LBP electricity bill examples in English and Arabic, including the combined monthly total, a Correction, and a Void.
- [ ] Export sample data and restore it into a separate database. Confirm the recovered Expense, Payment, rate, Correction history, and Void information. Document how to keep a private export outside the provider before the household starts entering real data.

## Comments

December 11, 2026. The owner approved the payment-details step for Zero Trust Free and authorized the CLI for Workers and D1. The two parent addresses were supplied privately. The account’s Workers Free status and Cloudflare Access team hostname are still pending.

Local preparation passed 14 integration tests and a production build. Tests verified Access token and household authorization against sample identities. A 360 px browser rehearsal verified the bilingual public landing, recovery from a simulated expired Access session, and sign-out after denied membership. The configured build disables Cloudflare preview URLs.

A Wrangler SQL export restored into a separate local D1 database. Verification covered three sample Expenses and Payments, the saved Payment Rate and Billing Months, a Correction, and a Void. The recovery guide documents how to keep a private export outside Cloudflare. Hosted provisioning, the two-phone walkthrough, and hosted restore verification remain open.
