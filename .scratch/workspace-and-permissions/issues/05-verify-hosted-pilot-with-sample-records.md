# 05: Verify the hosted pilot with sample records

**What to build:** Rehearse the complete hosted pilot with sample records so a solo user can open a private Workspace, an Owner can invite people to share it, and everyone gets the intended access before real financial records are introduced.

**Blocked by:** 04: Change a member's role or remove access.

**Status:** needs-info

- [x] Verify hosted sign-in and Pilot Invitation acceptance for a sample address outside the original two-address setup. Record and review an Expense in the new solo Workspace.
- [ ] From Members, invite sample Editor and Viewer accounts. Confirm recipients can sign in with their invited emails and reach the right Workspace. Verify that an uninvited account and an account from another Workspace cannot read its records or totals.
- [ ] Change the Editor to Viewer and remove access during an active session. Verify that the next request reflects each change and that the Owner can still see historical Expenses and attribution.
- [ ] Verify that migrated sample records for the existing household still show the same USD and LBP amounts, Payment Rates, totals, and history for the assigned Owner and Editor.
- [ ] Walk through onboarding, Members, and invitation acceptance on desktop and mobile in English LTR and Arabic RTL. Compare the shared shell and interaction patterns with Lovable. Record the hosted results and any open issues before real records are introduced.

## Comments

December 15, 2026. The authenticated deployment CLI found the original sample D1 database and its separate rehearsal restore. Before migration, both held identical application rows for the two parent identities, three Expenses and Payments, one Correction, and one Void. Applied migrations `0004` through `0007` to the sample database and assigned the documented sample roles by stable ID, with Mom as Owner and Dad as Editor.

The post-migration D1 query matched all pre-existing application columns and rows. The active November sample still contains 20 USD and 900,000 LBP at the saved rate of 90,000 LBP per USD, for a combined 30.00 USD. The separate restore remains available as the pre-migration baseline. Live reads as the Owner and Editor still need verification.

All 45 local tests, TypeScript, and the production build passed. The bilingual Members, invitation, and role-management browser checks from Tickets 03 and 04 serve as local evidence. [Invitation walkthrough](../../../docs/tickets/workspace-and-permissions/03-invite-editor-or-viewer-from-members.md#5-verification) · [Member access walkthrough](../../../docs/tickets/workspace-and-permissions/04-change-member-role-or-remove-access.md#5-verification)

The Cloudflare inventory found no deployed Masroufna Worker, Masroufna Access application, or email one-time PIN provider. Automatic approval review blocked the PIN provider creation because it is a persistent account-level sign-in setting. The hosted walkthrough awaits explicit Access configuration approval and three sample addresses that can receive PINs. All hosted sign-in and in-app acceptance checks remain open. [Cloudflare email one-time PIN setup](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/)

December 15, 2026. The owner approved enabling email PIN and configuring the restricted Masroufna Access application. Cloudflare returned `403 Forbidden` on the approved PIN-provider request. The current deployment profile has Workers and D1 write permission. The Access setup now awaits a Cloudflare authorization with Access Identity Providers Write and Apps and Policies Write. The three sample addresses are still pending. [Cloudflare email PIN permissions](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/#set-up-otp)

December 15, 2026. The owner completed Cloudflare browser authorization for the restricted Access profile. Created the email one-time PIN provider and verified it by reading the provider list in the same account as the sample D1 database. The pilot uses two Gmail plus aliases and the supplied Viewer address. The three identities have no conflicts with existing active Memberships. PIN delivery and acceptance still need hosted verification.

The older deployment profile can read the account and Worker inventory. Cloudflare returned `403 Forbidden` for its Workers hostname lookup. Automatic approval review blocked starting a separate Workers Scripts Write and D1 Read authorization pending explicit deployment approval. The Access application and Worker are still pending. [Workers hostname permissions](https://developers.cloudflare.com/api/workers/subdomains/methods/get/)

December 15, 2026. The owner approved the deployment permissions and completed Cloudflare consent for the separate deployment profile. The Cloudflare deployment dry run passed using the hosted sample D1 binding and a placeholder Access audience. Cloudflare confirmed the account has no `workers.dev` subdomain (code `10007`) and that the proposed name `masroufna-pilot` is available. Initial hostname registration returned HTTP `500` with code `10013`, and a retry after opening Workers onboarding returned the same error. The deployment and Access application await first-time hostname setup in Workers & Pages. [Cloudflare Workers hostname setup](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/#configure-workersdev)

December 15, 2026. Workers & Pages initialized the account hostname, which the CLI verified. Created the Masroufna Access application for `/app`, `/api`, and `/api/*` with email PIN and the five approved sample identities. Deployed Worker version `7d21090a-d658-4c69-ae33-6b2ace318657` with the hosted sample D1 binding and the real Access audience. The live landing page returned 200. Signed-out requests to the private routes redirected to Cloudflare Access, and the Worker subdomain settings confirmed preview URLs are disabled.

Issued the sample Pilot Invitation and opened its live sign-in flow. The invitation page rendered in English LTR and Arabic RTL at phone and desktop widths. The authenticated checks await the pilot recipients’ email PIN sign-ins. [Hosted Masroufna landing page](https://masroufna.bilalkoubar014.workers.dev/)

December 16, 2026. The sample Pilot Owner signed in with a Gmail plus alias, accepted the invitation in the hosted app, and opened a solo Workspace. The browser recorded a USD 12.00 Expense and confirmed the same monthly total through the hosted API. The Owner created the Editor and Viewer invitations from Members.

December 16, 2026. Before accepting the invitation, the signed-in sample Viewer received 403 responses for the session, a known pilot Expense, and the pilot’s monthly totals. After accepting, the Viewer entered the issuing Workspace, could read its Expense, and received 403 when attempting to record an Expense. The Editor invitation rendered at phone and desktop widths in both languages. The browser closed during the Editor’s email PIN step.

December 16, 2026. Reopened the deployed Members page as the sample Owner and verified the Owner and Viewer roster. The Members shell rendered at 360 and 1440 pixels in English LTR and Arabic RTL without horizontal overflow. Reissued the sample Editor invitation through Members after the earlier test window closed. Editor acceptance and the existing household Editor check await access to the original Editor’s inbox.

December 16, 2026. The original household Owner signed in through the hosted Access flow. The November API returned 20.00 USD and 900,000 LBP at the stored rate of 90,000 LBP per USD, for a 30.00 USD total. All three sample Expenses matched D1 amounts, currencies, rates, and attribution. The API preserved the Correction and Void and their attribution. The same signed-in account received 404 for a known Expense in the separate pilot Workspace. The history search for that pilot Expense returned zero matches and a 0.00 USD subtotal.

The Owner’s browser showed the same November totals, the removed Expense section, and the LBP Expense’s 10.00 USD equivalent. The Correction form opened with the stored rate of 90,000 LBP per USD. The walkthrough did not save a Correction.

The loaded Members page showed the assigned Owner and Editor roles and responded to the invitation role selector at 360 and 1440 pixels in English LTR and Arabic RTL. The desktop sidebar followed the leading edge, and the mobile navigation retained the raised Add expense button from the Lovable shell. The existing household received no new invitation during these checks.
