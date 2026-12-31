# Masroufna

A private, mobile-first household expense app for USD and LBP. The app has an English and Arabic RTL landing page, manual expense entry, and a monthly dashboard with a combined USD total and breakdowns by original currency and Category.

## Run locally

Use Node.js 24 LTS or newer. From the project directory:

```sh
npm ci
npm run db:local
npm run dev
```

On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`. Open `http://127.0.0.1:5173` and choose **Sign in**. **Mom** is the demo Workspace Owner, **Dad** is its Editor, and **Demo Viewer** can read the same records and totals. For a quick walkthrough, use an empty month and record a 20 USD grocery purchase and a 900,000 LBP electricity bill paid in that month. The electricity form previews 10 USD at the suggested rate. Sign in as Demo Viewer and select that month to see both entries and the 30 USD combined total.

Use the pencil on an Expenses row to correct it. The edit form shows the original Recorder and Correction history in an expandable section. If you correct the Payment Date, the dashboard counts it in the corrected month.

For a duplicate or mistaken entry, choose **Delete expense** and confirm. This permanently removes the Expense, Payment, and Correction history from the live database. Older Voided Expenses remain available for review and can be deleted individually.

The local database and demo sign-in are for test data. The dev server binds to loopback. The hosted Worker uses Cloudflare Access and checks active Workspace Membership and its role on every Expense request.

## Frontend structure

- `src/app/` contains the app shell, route definitions, navigation, and sign-in.
- `src/features/` groups screens, forms, and hooks by feature. Shared ledger behavior lives in `src/features/transactions/`, while Expense and Income entry have their own folders.
- `src/components/` contains reusable UI such as buttons, amount displays, and action feedback.
- `src/i18n/` contains English and Arabic copy and formatting. `src/lib/` contains the browser API client and general helpers.

The browser entry point is `src/main.tsx`. The Worker remains in `server/`, and types and logic shared by the browser and Worker remain in `shared/`.

## Pilot Invitations

Run `npm run db:local` before issuing a local invitation. Use the origin printed by Vite if its port differs from the example.

```sh
npm run pilot:invite -- issue pilot@example.test http://127.0.0.1:5173
npm run pilot:invite -- withdraw <invitation-id>
```

The issue command prints a private link, its invitation ID, and its expiry time seven days from issue. Send the link only to the intended recipient. Keep the ID if you need to withdraw the invitation before acceptance. For a local walkthrough, open the link and choose **Pilot recipient**. **Other test account** exercises recovery from choosing the wrong email. Both are loopback-only identities.

For a hosted invitation, apply the migrations to the hosted `masroufna` D1 database and add the approved recipient's exact email to the Cloudflare Access application policy. Run the issue command from an authenticated Wrangler shell with the real email and hosted HTTPS origin, adding `--remote` as the last argument. Use `--remote` for withdrawal from that database as well. Withdrawal revokes an unused invitation. An accepted Owner retains their Workspace access.

## Workspace Invitations

As the Workspace Owner, open **Members**, enter the recipient’s email, and choose **Editor** or **Viewer**. Create the invitation and copy the private link from the confirmation. The link is shown when created and expires after seven days. Members lists current roles and pending invitations. Use **Withdraw** to cancel a pending invitation.

For a local walkthrough, sign in as **Mom** and invite `member-one@example.test` or `member-two@example.test`. Open the link in a separate browser profile and choose the matching demo recipient. For hosted sign-in, the invited address must also be allowed by the existing Cloudflare Access policy. The recipient signs in with that address and accepts the invitation to join the issuing Workspace.

## Voice entry

To enable OpenAI transcription locally, set `OPENAI_API_KEY` in the Git-ignored `.dev.vars` file at the project root and restart the dev server. The dev config declares the secret binding and Cloudflare loads its value from the file. Configure an `OPENAI_API_KEY` secret on the deployed Worker to enable transcription for signed-in parents on their phones. [Cloudflare local secrets](https://developers.cloudflare.com/workers/vite-plugin/v2-beta/#local-secrets-and-environment-variables)

The microphone records up to 12 seconds and sends the clip through Masroufna’s Worker to OpenAI for transcription. Masroufna does not store the audio. Review or edit the transcript, choose **Use this** to copy suggested values to the form, then choose **Save expense**. Without the secret, the app uses browser dictation where supported. Typed quick entry is always available. [OpenAI transcription](https://developers.openai.com/api/docs/guides/speech-to-text)

## Private release

Confirm the account is on Workers Free and the owner approves the payment-details step for Zero Trust Free before provisioning. Enable email one-time PIN in Zero Trust. Configure one self-hosted Access application for the Worker hostname at `/app`, `/app/*`, `/api`, and `/api/*`. Select **One-time PIN** as the application's only login method. Allow the two parents' exact email addresses and leave the landing page at `/` public. Keep the Access cookie path setting disabled so the same session covers the app and API. [Cloudflare Zero Trust setup](https://developers.cloudflare.com/cloudflare-one/setup/) · [Cloudflare Access for Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) · [One-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/)

Use a dedicated hosted D1 database and apply the migrations in `db/migrations`. For a fresh database, create two active members under one household ID, with `workspace_role` set to `owner` and `editor` respectively. Use stable member IDs and identity IDs of the form `access:<lowercase email>`. Keep the email addresses in Cloudflare and D1.

For an existing database, choose which parent is the Owner. After applying `0005-workspace-roles.sql` and before deploying the updated Worker, check the two existing rows and assign their roles using their current member IDs and household ID. The migration backfills Mom and Dad in `demo-household`. For a differently named household, replace the three placeholders below with the existing IDs. Verify one active Owner and one active Editor in that household before switching the Worker.

```sql
UPDATE household_members
SET workspace_role = CASE id WHEN '<owner member ID>' THEN 'owner' WHEN '<editor member ID>' THEN 'editor' END
WHERE household_id = '<existing household ID>' AND active = 1 AND role = 'parent'
  AND id IN ('<owner member ID>', '<editor member ID>');
```

Use Node.js 24.22 or a later 24.x LTS release for the Cloudflare CLI. Set `MASROUFNA_D1_ID`, `MASROUFNA_ACCESS_ISSUER` (the HTTPS Access team domain), and `MASROUFNA_ACCESS_AUDIENCE` (the application's AUD tag) together in the deployment shell. Deploy with `npm.cmd run deploy` on Windows, or `npm run deploy` elsewhere. Deployment requires all three settings and disables preview URLs. [Worker deployment](https://developers.cloudflare.com/workers/vite-plugin/v2-beta/) · [Access audience and identity validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)

Use sample records until both parents have verified separate sign-in on their phones, an unapproved address is denied, and a hosted export has been restored into a separate database. See [Masroufna data recovery](docs/recovery.md).

## Verify

```sh
npm run typecheck
npm test
npm run build
```

The integration tests use local D1 through the Worker request and Household Expenses interfaces. The font licenses are distributed with the app assets.
