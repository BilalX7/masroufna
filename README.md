# Masroufna

A private, mobile-first household expense app for USD and LBP. The first working slice has an English and Arabic RTL landing page, manual expense entry, and a list and details view grouped by Payment Date.

## Run locally

Use Node.js 24 LTS or newer. From the project directory:

```sh
npm ci
npm run db:local
npm run dev
```

On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`. Open `http://127.0.0.1:5173`, choose **Sign in**, then select **Mom** or **Dad**. For a quick walkthrough, record a 20 USD grocery purchase and a 900,000 LBP electricity bill. The electricity form previews 10 USD at the suggested rate. Use the month selector to find entries by Payment Date.

The local database and demo sign-in are for test data. The dev server binds to loopback, and production builds use a separate Worker entry point. Hosted identity setup, the combined USD monthly summary, corrections, and voids are separate tickets.

## Verify

```sh
npm run typecheck
npm test
npm run build
```

The integration tests use a fresh local D1 database through the Household Expenses interface. The font licenses are distributed with the app assets.
