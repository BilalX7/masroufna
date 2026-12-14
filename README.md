# Masroufna

A private, mobile-first household expense app for USD and LBP. The app has an English and Arabic RTL landing page, manual expense entry, and a monthly dashboard with a combined USD total and breakdowns by original currency and Category.

## Run locally

Use Node.js 24 LTS or newer. From the project directory:

```sh
npm ci
npm run db:local
npm run dev
```

On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`. Open `http://127.0.0.1:5173`, choose **Sign in**, then select **Mom** or **Dad**. For a quick walkthrough with an empty month, record a 20 USD grocery purchase and a 900,000 LBP electricity bill paid in that same month. The electricity form previews 10 USD at the suggested rate. Use the month selector to find both entries by Payment Date and see a 30 USD combined total.

Use the pencil on an Expenses row to correct it. The edit form shows the original Recorder and Correction history in an expandable section. If you correct the Payment Date, the dashboard counts it in the corrected month.

For a duplicate or mistaken entry, choose **Delete expense** and confirm. This permanently removes the Expense, Payment, and Correction history from the live database. Older Voided Expenses remain available for review and can be deleted individually.

The local database and demo sign-in are for test data. The dev server binds to loopback. The hosted Worker uses Cloudflare Access and checks active parent membership on every data request.

## Voice entry

To enable OpenAI transcription locally, set `OPENAI_API_KEY` in the Git-ignored `.dev.vars` file at the project root and restart the dev server. The dev config declares the secret binding and Cloudflare loads its value from the file. Configure an `OPENAI_API_KEY` secret on the deployed Worker to enable transcription for signed-in parents on their phones. [Cloudflare local secrets](https://developers.cloudflare.com/workers/vite-plugin/v2-beta/#local-secrets-and-environment-variables)

The microphone records up to 12 seconds and sends the clip through Masroufna’s Worker to OpenAI for transcription. Masroufna does not store the audio. Review or edit the transcript, choose **Use this** to copy suggested values to the form, then choose **Save expense**. Without the secret, the app uses browser dictation where supported. Typed quick entry is always available. [OpenAI transcription](https://developers.openai.com/api/docs/guides/speech-to-text)

## Private release

Confirm the account is on Workers Free and the owner approves the payment-details step for Zero Trust Free before provisioning. Enable email one-time PIN in Zero Trust. Configure one self-hosted Access application for the Worker hostname at `/app`, `/api`, and `/api/*`. Select **One-time PIN** as the application's only login method. Allow the two parents' exact email addresses and leave the landing page at `/` public. Keep the Access cookie path setting disabled so the same session covers the app and API. [Cloudflare Zero Trust setup](https://developers.cloudflare.com/cloudflare-one/setup/) · [Cloudflare Access for Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) · [One-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/)

Use a dedicated hosted D1 database and apply the migrations in `db/migrations`. Create two active parent memberships for the same household using stable member IDs and identity IDs of the form `access:<lowercase email>`. Keep those email addresses in Cloudflare and D1.

Use Node.js 24.22 or a later 24.x LTS release for the Cloudflare CLI. Set `MASROUFNA_D1_ID`, `MASROUFNA_ACCESS_ISSUER` (the HTTPS Access team domain), and `MASROUFNA_ACCESS_AUDIENCE` (the application's AUD tag) together in the deployment shell. Deploy with `npm.cmd run deploy` on Windows, or `npm run deploy` elsewhere. Deployment requires all three settings and disables preview URLs. [Worker deployment](https://developers.cloudflare.com/workers/vite-plugin/v2-beta/) · [Access audience and identity validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)

Use sample records until both parents have verified separate sign-in on their phones, an unapproved address is denied, and a hosted export has been restored into a separate database. See [Masroufna data recovery](docs/recovery.md).

## Verify

```sh
npm run typecheck
npm test
npm run build
```

The integration tests use a fresh local D1 database through the Household Expenses interface. The font licenses are distributed with the app assets.
