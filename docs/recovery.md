# Masroufna data recovery

Cloudflare D1 Time Travel on Workers Free restores the existing database in place to a minute in the previous seven days. Keep a SQL export outside Cloudflare for recovery beyond that window. Use an empty database for a restore rehearsal. [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)

## Keep a private export

From an authenticated Wrangler session, export the hosted D1 database to an existing private, encrypted location outside the repository. The SQL file contains expenses, membership data, and audit history.

```powershell
$database = '<production D1 database name>'
$snapshot = 'E:\Private\Masroufna\masroufna-2026-12-11.sql'
npx.cmd wrangler d1 export $database --remote --output $snapshot
```

Keep a dated copy before changing the database. Choose a regular export interval based on how many records you would be comfortable re-entering. Keep the file out of Git and public or shared locations. [D1 export and import](https://developers.cloudflare.com/d1/best-practices/import-export-data/)

## Test a restore

Create a separate empty D1 database in the same Free account and note its name. Import the full SQL export, which contains schema and data.

```powershell
$restoreDatabase = '<separate empty D1 database name>'
npx.cmd wrangler d1 execute $restoreDatabase --remote --file $snapshot
```

Keep the live Worker bound to the production database during the rehearsal. In the separate database, verify that each Expense is linked to its Payment, the original currency and saved Payment Rate are present, and Correction and Void records retain their actor, timestamp, and previous values or reason. Use sample data for the first hosted rehearsal. [D1 export and import](https://developers.cloudflare.com/d1/best-practices/import-export-data/)

On December 11, 2026, a local rehearsal restored three sample Expenses and Payments into a separate local D1 database. Verification covered the original LBP amount, saved Payment Rate, Billing Months, a Correction, and a Void.

The same day, a hosted rehearsal used the D1 query API to export the sample database's application schema and rows to an off-provider SQL file. The restore into a separate hosted D1 database matched the source schema and rows, including the Payment Rate, Correction, and Void.
