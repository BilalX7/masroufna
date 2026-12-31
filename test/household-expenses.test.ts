import assert from "node:assert/strict";
import { debtDeletionReview, repaymentDeletionReview, type Debt } from "../shared/debts.ts";
import { readdir, readFile } from "node:fs/promises";
import { test, type TestContext } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import type { Expense, ExpenseDetails, ExpenseHistoryPage, MonthReview, Session } from "../shared/expenses.ts";
import type { Income, IncomeDetails } from "../shared/income.ts";
import type { TransactionHistoryPage } from "../shared/transactions.ts";
import { catalogCategoryName, type CatalogCategory, type CategoryCatalog } from "../shared/categories.ts";
import { suggestExpense } from "../src/features/expenses/expense-suggestions.ts";
import { householdExpenses } from "../server/household-expenses.ts";
import hostedWorker from "../server/index.ts";
import localWorker from "../server/local.ts";

const workspaceMigration = "db/migrations/0005-workspace-roles.sql";
const pilotMigration = "db/migrations/0006-pilot-invitations.sql";
const workspaceInvitationMigration = "db/migrations/0007-workspace-invitations.sql";
const incomeRateMigration = "db/migrations/0009-lbp-income.sql";
const incomeCorrectionsMigration = "db/migrations/0010-income-corrections.sql";
const incomeCategoriesMigration = "db/migrations/0011-income-categories.sql";
const customIncomeMigration = "db/migrations/0016-custom-income-categories.sql";

async function applySqlFile(db: D1Database, path: string) {
  const sql = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
  if (sql.trimStart().startsWith("CREATE TRIGGER")) {
    await db.prepare(sql).run();
    return;
  }
  await db.batch(sql.split(";").map(statement => statement.trim()).filter(Boolean).map(statement => db.prepare(statement)));
}

async function applyMigrationsFrom(db: D1Database, first: string) {
  const migrations = (await readdir(new URL("../db/migrations/", import.meta.url))).filter(file => file.endsWith(".sql")).sort();
  for (const path of migrations.map(file => `db/migrations/${file}`).filter(path => path >= first)) await applySqlFile(db, path);
}

// Compare source values across schema upgrades before running the current Worker against the fully migrated database.
async function financialSourceSnapshot(db: D1Database) {
  return Promise.all([
    "SELECT id, household_id, category, recorder_id, billing_from, billing_through, created_at, revision, note FROM expenses ORDER BY id",
    "SELECT id, expense_id, payer_id, paid_on, original_amount, currency, rate FROM payments ORDER BY id",
    "SELECT * FROM expense_corrections ORDER BY id",
    "SELECT * FROM expense_voids ORDER BY expense_id",
    "SELECT id, household_id, recorder_id, original_amount, currency, received_on, note, created_at, rate, revision, category FROM income ORDER BY id",
    "SELECT * FROM income_corrections ORDER BY id",
  ].map(async sql => (await db.prepare(sql).all()).results));
}

async function testHousehold(t: TestContext, { legacy = false, migrateBefore }: { legacy?: boolean; migrateBefore?: string } = {}) {
  const worker = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    d1Databases: ["DB"],
  }));
  t.after(() => worker.dispose());
  const db = await worker.getD1Database("DB") as unknown as D1Database;
  const migrations = (await readdir(new URL("../db/migrations/", import.meta.url))).filter(file => file.endsWith(".sql")).sort();
  for (const path of migrations.map(file => `db/migrations/${file}`)) {
    if (path === (legacy ? workspaceMigration : migrateBefore)) break;
    await applySqlFile(db, path);
  }
  if (!legacy) await applySqlFile(db, "db/local-parents.sql");
  return db;
}

function seedLegacyVoid(db: D1Database, id: string, reason: string) {
  return db.prepare("INSERT INTO expense_voids (expense_id, voided_by, voided_at, reason) VALUES (?, 'dad', ?, ?)")
    .bind(id, "2026-12-01T12:00:00.000Z", reason).run();
}

function localRequests(db: D1Database) {
  const origin = "http://localhost:5173";
  const env = {
    DB: db,
    OPENAI_API_KEY: "test-key",
    ASSETS: {
      async fetch() { assert.fail("Session requests must go to the Worker"); },
      connect() { assert.fail("Session requests should not open sockets"); },
    },
  };
  return (path: string, { member, method = "GET", body, submissionId }: { member?: string; method?: string; body?: unknown; submissionId?: string } = {}) =>
    localWorker.fetch(new Request(`${origin}/api/${path}`, {
      method,
      headers: {
        ...(member && { Cookie: `masroufna-local=${member}` }),
        ...(body !== undefined && { Origin: origin, "Content-Type": "application/json" }),
        ...(submissionId && { "Idempotency-Key": submissionId }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), env);
}

test("Workspace members can review an Overall Budget Limit and only the Owner can change it", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const april = "monthly-budgets?month=2026-04";
  const may = "monthly-budgets?month=2026-05";
  const read = async (path: string, member: string) => {
    const response = await request(path, { member });
    assert.equal(response.status, 200);
    return response.json();
  };
  const save = (member: string, overallLimit: string, revision: number, path = april) =>
    request(path, { member, method: "PATCH", body: { overallLimit, revision } });

  assert.deepEqual(await read(april, "viewer"), { overallLimit: null, categoryLimits: {}, revision: 0 });
  assert.equal((await save("dad", "100", 0)).status, 403);
  assert.equal((await save("viewer", "100", 0)).status, 403);
  assert.equal((await save("mom", "100.25", 0)).status, 200);
  assert.deepEqual(await read(april, "dad"), { overallLimit: "100.25", categoryLimits: {}, revision: 1 });
  assert.deepEqual(await read(may, "viewer"), { overallLimit: null, categoryLimits: {}, revision: 0 });
  assert.equal((await request(april)).status, 401);
  assert.equal((await request("monthly-budgets?month=2026-13", { member: "mom" })).status, 400);

  for (const invalid of ["0", "-1", "100.001", "1e2"]) {
    const response = await save("mom", invalid, 1);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "amount" });
  }
  const concurrent = await Promise.all([save("mom", "125", 1), save("mom", "150", 1)]);
  assert.deepEqual(concurrent.map(response => response.status).sort(), [200, 409]);
  assert.equal((await save("mom", "", 2)).status, 200);
  assert.deepEqual(await read(april, "viewer"), { overallLimit: null, categoryLimits: {}, revision: 3 });
  assert.equal((await save("mom", "100", 0)).status, 409);
  assert.equal((await save("mom", "٢٥٠٫٠٥", 0, may)).status, 200);
  assert.deepEqual(await read(may, "viewer"), { overallLimit: "250.05", categoryLimits: {}, revision: 1 });

  const token = "60".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).status, 200);
  assert.deepEqual(await read(may, "pilot-other"), { overallLimit: null, categoryLimits: {}, revision: 0 });
  assert.equal((await save("pilot-other", "75", 0, may)).status, 200);
  assert.deepEqual(await read(may, "viewer"), { overallLimit: "250.05", categoryLimits: {}, revision: 1 });
  await db.prepare("UPDATE household_members SET workspace_role = 'editor' WHERE id = 'mom'").run();
  assert.equal((await save("mom", "300", 1, may)).status, 403);
  assert.deepEqual(await read(may, "mom"), { overallLimit: "250.05", categoryLimits: {}, revision: 1 });
});

test("The Owner can save independent Category Budget Limits as one Monthly Budget", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const path = "monthly-budgets?month=2026-04";
  const save = (member: string, overallLimit: string, categoryLimits: Record<string, string>, revision: number) =>
    request(path, { member, method: "PATCH", body: { overallLimit, categoryLimits, revision } });
  const read = async (member = "viewer") => (await request(path, { member })).json();

  assert.equal((await save("dad", "", { groceries: "25" }, 0)).status, 403);
  assert.equal((await save("mom", "", { groceries: "50.01", rent: "75" }, 0)).status, 200);
  assert.deepEqual(await read(), { overallLimit: null, categoryLimits: { groceries: "50.01", rent: "75" }, revision: 1 });
  assert.equal((await save("mom", "100", { groceries: "60", rent: "75" }, 1)).status, 200);
  assert.deepEqual(await read("dad"), { overallLimit: "100", categoryLimits: { groceries: "60", rent: "75" }, revision: 2 });
  const invalid = await save("mom", "150", { groceries: "60.001", rent: "" }, 2);
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { error: "amount", categoryIds: ["groceries"] });
  assert.equal((await save("mom", "150", { "income-salary": "20" }, 2)).status, 409);
  const token = "61".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).status, 200);
  const foreign = await request("categories", { member: "pilot-other", method: "POST",
    body: { type: "expense", nameEn: "Other Workspace", icon: "Home", color: "cat-2" } });
  assert.equal(foreign.status, 201);
  const category = await foreign.json() as CatalogCategory;
  assert.equal((await save("mom", "150", { [category.id]: "20" }, 2)).status, 409);
  assert.deepEqual(await read(), { overallLimit: "100", categoryLimits: { groceries: "60", rent: "75" }, revision: 2 });
  assert.equal((await save("mom", "", { groceries: "60", rent: "" }, 2)).status, 200);
  assert.deepEqual(await read(), { overallLimit: null, categoryLimits: { groceries: "60" }, revision: 3 });
  const legacy = await request(path, { member: "mom", method: "PATCH", body: { overallLimit: "120", revision: 3 } });
  assert.deepEqual(await legacy.json(), { overallLimit: "120", categoryLimits: { groceries: "60" }, revision: 4 });
});

test("An Owner can copy eligible limits across a year boundary without saving either month", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const path = (month: string) => `monthly-budgets?month=${month}`;
  const copy = (month: string, member = "mom") => request(`${path(month)}&copy=previous`, { member });
  const save = (month: string, overallLimit: string, categoryLimits: Record<string, string>, revision = 0) =>
    request(path(month), { member: "mom", method: "PATCH", body: { overallLimit, categoryLimits, revision } });
  assert.equal((await copy("2027-01", "dad")).status, 403);
  assert.equal((await copy("2027-01", "viewer")).status, 403);
  assert.equal((await copy("2027-00")).status, 400);
  assert.deepEqual(await (await copy("0001-01")).json(), { status: "earliest" });
  assert.deepEqual(await (await copy("2027-01")).json(), { status: "empty" });

  assert.equal((await save("2026-12", "125", { groceries: "50.25", rent: "75" })).status, 200);
  assert.equal((await request("categories/rent/archive", { member: "mom", method: "PATCH", body: { archived: true } })).status, 200);
  const source = { overallLimit: "125", categoryLimits: { groceries: "50.25", rent: "75" }, revision: 1 };
  const offer = await copy("2027-01");
  assert.equal(offer.status, 200);
  assert.deepEqual(await offer.json(), {
    status: "ready", sourceMonth: "2026-12", limits: { overallLimit: "125", categoryLimits: { groceries: "50.25" } },
  });
  assert.deepEqual(await (await request(path("2027-01"), { member: "mom" })).json(), { overallLimit: null, categoryLimits: {}, revision: 0 });
  assert.deepEqual(await (await request(path("2026-12"), { member: "mom" })).json(), source);
  const token = "62".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).status, 200);
  assert.deepEqual(await (await copy("2027-01", "pilot-other")).json(), { status: "empty" });

  assert.equal((await save("2027-01", "140", { groceries: "50.25" })).status, 200);
  assert.deepEqual(await (await copy("2027-01")).json(), { status: "planned" });
  assert.deepEqual(await (await request(path("2026-12"), { member: "mom" })).json(), source);
  assert.equal((await save("2027-01", "", {}, 1)).status, 200);
  assert.equal((await save("2026-12", "", { rent: "75" }, 1)).status, 200);
  assert.deepEqual(await (await copy("2027-01")).json(), { status: "empty" });
  assert.equal((await save("2027-01", "", { groceries: "30" }, 2)).status, 200);
  assert.equal((await request("categories/groceries/archive", { member: "mom", method: "PATCH", body: { archived: true } })).status, 200);
  assert.deepEqual(await (await copy("2027-01")).json(), { status: "planned" });
});

test("An archived Category keeps its saved limit and permanent deletion cannot orphan a Category Budget Limit", async t => {
  const request = localRequests(await testHousehold(t));
  const path = "monthly-budgets?month=2026-04";
  const save = (categoryLimits: Record<string, string>, revision: number) =>
    request(path, { member: "mom", method: "PATCH", body: { overallLimit: "", categoryLimits, revision } });
  const archive = (id: string, archived: boolean) =>
    request(`categories/${id}/archive`, { method: "PATCH", member: "mom", body: { archived } });
  const remove = (id: string) => request(`categories/${id}`, { method: "DELETE", member: "mom", body: {} });

  assert.equal((await save({ groceries: "50" }, 0)).status, 200);
  assert.equal((await archive("groceries", true)).status, 200);
  assert.equal((await save({ groceries: "50.00", rent: "75" }, 1)).status, 200);
  const changeArchived = await save({ groceries: "80", rent: "" }, 2);
  assert.equal(changeArchived.status, 409);
  assert.deepEqual(await changeArchived.json(), { error: "budget-category-unavailable", categoryIds: ["groceries"] });

  const catalog = await (await request("categories", { member: "mom" })).json() as CategoryCatalog;
  const archived = catalog.categories.find(category => category.id === "groceries");
  assert.equal(archived?.associationCount, 0);
  assert.equal(archived?.deletionBlock, "category-budget-reference");
  const blocked = await remove("groceries");
  assert.equal(blocked.status, 409);
  assert.deepEqual(await blocked.json(), { error: "category-budget-reference" });
  assert.equal((await archive("groceries", false)).status, 200);
  assert.equal((await save({ groceries: "80" }, 2)).status, 200);
  assert.equal((await archive("groceries", true)).status, 200);
  assert.equal((await save({}, 3)).status, 200);
  assert.equal((await remove("groceries")).status, 200);

  const [saving, deleting] = await Promise.all([save({ water: "30" }, 4), remove("water")]);
  assert.deepEqual([saving.status, deleting.status].sort(), [200, 409]);
  const result = await (await request(path, { member: "viewer" })).json() as import("../shared/monthly-budgets.ts").MonthlyBudget;
  assert.deepEqual(result.categoryLimits, saving.status === 200 ? { water: "30" } : {});

  const [archiving, proposing] = await Promise.all([archive("rent", true), save({ ...result.categoryLimits, rent: "15" }, result.revision)]);
  assert.equal(archiving.status, 200);
  assert.ok(proposing.status === 200 || proposing.status === 409);
  const afterArchive = await (await request(path, { member: "viewer" })).json() as import("../shared/monthly-budgets.ts").MonthlyBudget;
  assert.deepEqual(afterArchive.categoryLimits, proposing.status === 200 ? { ...result.categoryLimits, rent: "15" } : result.categoryLimits);
});

test("Deleting a Wallet removes its current movements and preserves Wallet references in surviving Corrections", async t => {
  const request = localRequests(await testHousehold(t));
  const record = (path: string, body: object, member = "dad") =>
    request(path, { member, method: "POST", body, submissionId: crypto.randomUUID() });
  const setup = await record("wallets/activate", [
    { name: "Bank", currency: "USD", type: "bank", openingBalance: "20", isDefault: true },
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "50", isDefault: false },
    { name: "Lira", currency: "LBP", type: "cash", openingBalance: "0", isDefault: true },
  ], "mom");
  assert.equal(setup.status, 200);
  const { wallets: [bank, cash, lira] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const date = cash.openingDate;
  const income = { walletId: cash.id, amount: "7", currency: "USD", receivedOn: date, category: "income-salary", includedInOpeningBalance: false };
  const surviving = await record("income", income);
  assert.equal(surviving.status, 201);
  const survives = await surviving.json() as Income;
  assert.equal((await request(`income/${survives.id}`, { method: "PATCH", member: "dad",
    body: { ...income, walletId: bank.id, revision: 0 } })).status, 200);
  assert.equal((await record("income", income)).status, 201);
  assert.equal((await record("expenses", { walletId: cash.id, amount: "2", currency: "USD", paidOn: date, category: "groceries",
    payerId: "dad", includedInOpeningBalance: false })).status, 201);
  const sent = { fromWalletId: cash.id, toWalletId: bank.id, amount: "5", effectiveDate: date, afterOpeningCounts: true, note: null };
  const transfer = await record("transfers", sent);
  assert.equal(transfer.status, 201);
  const exchange = { ...sent, toWalletId: lira.id, sentCurrency: "USD", receivedCurrency: "LBP", receivedAmount: "447500" };
  const savedExchange = await record("exchanges", exchange);
  assert.equal(savedExchange.status, 201);
  const survivingExchange = await record("exchanges", exchange);
  assert.equal(survivingExchange.status, 201);
  const survivor = await survivingExchange.json() as import("../shared/transfers.ts").Transfer;
  assert.equal((await request(`exchanges/${survivor.id}`, { method: "PATCH", member: "dad",
    body: { ...exchange, fromWalletId: bank.id, revision: 0 } })).status, 200);
  assert.equal((await record("adjustments", { walletId: cash.id, currency: "USD", reviewedBalance: "45", reviewedOn: date,
    countedAmount: "40", reason: "Counted cash" })).status, 201);
  const path = `wallets/${cash.id}/deletion`;
  assert.equal((await request(path, { member: "dad" })).status, 403);
  const preview = async () => {
    const response = await request(path, { member: "mom" });
    assert.equal(response.status, 200);
    return await response.json() as { reviewToken: string; counts: Record<string, number>; balances: { id: string; balance: string }[] };
  };
  const first = await preview();
  assert.deepEqual(first.counts, { income: 1, expense: 1, transfer: 1, exchange: 1, adjustment: 1 });
  assert.deepEqual(Object.fromEntries(first.balances.map(wallet => [wallet.id, wallet.balance])), { [bank.id]: "22", [lira.id]: "447500" });
  const key = crypto.randomUUID();
  const remove = (reviewToken: string) => request(path, { member: "mom", method: "DELETE", submissionId: key, body: { reviewToken } });
  assert.equal((await record("income", { ...income, includedInOpeningBalance: true })).status, 201);
  assert.equal((await remove(first.reviewToken)).status, 409);
  const next = await preview();
  assert.equal(next.counts.income, 2);
  assert.equal((await remove(next.reviewToken)).status, 200);
  assert.equal((await remove(next.reviewToken)).status, 200);
  assert.equal((await request(`wallets/${cash.id}`, { member: "viewer" })).status, 404);
  const incomeAfter = await (await request(`income/${survives.id}`, { member: "viewer" })).json() as IncomeDetails;
  assert.equal(incomeAfter.wallet?.id, bank.id);
  assert.equal(incomeAfter.corrections[0].previousValues.wallet?.name, cash.name);
  const exchangeAfter = await (await request(`exchanges/${survivor.id}`, { member: "viewer" })).json() as import("../shared/transfers.ts").TransferDetails;
  assert.equal(exchangeAfter.from.id, bank.id);
  assert.equal(exchangeAfter.corrections[0].previous.from.name, cash.name);
  const history = await (await request("transactions", { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(history.summary.matchCount, 2);
  assert.equal(history.summary.netCashFlow, "7.00");
});

test("Wallet deletion rechecks warnings and rolls back if a linked transaction arrives during confirmation", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const record = (path: string, body: object, member = "dad") =>
    request(path, { member, method: "POST", body, submissionId: crypto.randomUUID() });
  const setup = await record("wallets/activate", [
    { name: "Bank", currency: "USD", type: "bank", openingBalance: "0", isDefault: false },
    { name: "Test cash", currency: "USD", type: "cash", openingBalance: "20", isDefault: true },
  ], "mom");
  const { wallets: [bank, cash] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const date = cash.openingDate;
  const move = await record("transfers", { fromWalletId: cash.id, toWalletId: bank.id, amount: "20", effectiveDate: date, afterOpeningCounts: true, note: null });
  assert.equal(move.status, 201);
  assert.equal((await record("expenses", { walletId: bank.id, amount: "20", currency: "USD", paidOn: date,
    category: "groceries", payerId: "dad", includedInOpeningBalance: false })).status, 201);
  assert.equal((await request(`wallets/${bank.id}/archive`, { member: "mom", method: "PATCH", submissionId: crypto.randomUUID(),
    body: { archived: true, revision: 0 } })).status, 200);
  const path = `wallets/${cash.id}/deletion`;
  const readPreview = async () => {
    const response = await request(path, { member: "mom" });
    assert.equal(response.status, 200);
    return await response.json() as import("../shared/wallets.ts").WalletDeletionPreview;
  };
  const first = await readPreview();
  assert.equal(first.requiresNegativeConfirmation, true);
  assert.deepEqual(first.balances.map(wallet => wallet.balance), ["-20"]);
  const key = crypto.randomUUID();
  const remove = (send: typeof request, body: object, member = "mom") =>
    send(path, { member, method: "DELETE", submissionId: key, body });
  assert.equal((await remove(request, { reviewToken: first.reviewToken, confirmedBalances: first.balances }, "dad")).status, 403);
  const unconfirmed = await remove(request, { reviewToken: first.reviewToken });
  assert.equal(unconfirmed.status, 409);
  assert.equal((await unconfirmed.json() as { error: string }).error, "wallet-negative-balance");
  const stale = await duringBatchWrite(db, delayed => remove(delayed, { reviewToken: first.reviewToken, confirmedBalances: first.balances }),
    () => record("income", { walletId: cash.id, amount: "1", currency: "USD", receivedOn: date, category: "income-salary",
      includedInOpeningBalance: true }), { changeStatus: 201 });
  assert.equal(stale.status, 409);
  const next = await readPreview();
  assert.equal(next.counts.income, 1);
  assert.equal(next.counts.transfer, 1);
  const deleted = await remove(request, { reviewToken: next.reviewToken, confirmedBalances: next.balances });
  assert.equal(deleted.status, 200);
  assert.deepEqual(await deleted.json(), { applied: true, restoredWallets: ["Bank"] });
  const remaining = await (await request(`wallets/${bank.id}`, { member: "viewer" })).json() as import("../shared/wallets.ts").Wallet;
  assert.deepEqual([remaining.archived, remaining.balance, remaining.expenses?.length], [false, "-20", 1]);
});

test("All Transactions combines Wallet and movement filters with exact totals across pages", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-28T10:00:00Z") });
  const date = "2026-12-28";
  const member = "dad";
  const note = "Décembre Wallet";
  const incomeInput = { amount: "1", currency: "USD", receivedOn: date, category: "income-salary", note };
  const record = (path: string, body: object, recorder = member) =>
    request(path, { member: recorder, method: "POST", body, submissionId: crypto.randomUUID() });
  const legacy = await record("income", { ...incomeInput, amount: "9" });
  assert.equal(legacy.status, 201);
  const setup = await record("wallets/activate", [
    { name: "Bank", currency: "USD", type: "bank", openingBalance: "100", isDefault: false },
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "0", isDefault: false },
    { name: "Lira", currency: "LBP", type: "cash", openingBalance: "0", isDefault: false },
  ], "mom");
  assert.equal(setup.status, 200);
  const { wallets: [bank, cash, lira] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const included = { ...incomeInput, includedInOpeningBalance: true, walletId: bank.id };
  for (let count = 0; count < 24; count++) assert.equal((await record("income", included)).status, 201);
  t.mock.timers.setTime(Date.parse("2026-12-28T11:00:00Z"));
  const movement = { fromWalletId: bank.id, effectiveDate: date, afterOpeningCounts: true, note };
  const transfer = await record("transfers", { ...movement, toWalletId: cash.id, amount: "10" });
  const exchange = await record("exchanges", { ...movement, toWalletId: lira.id, amount: "20", receivedAmount: "1790000",
    sentCurrency: "USD", receivedCurrency: "LBP" });
  assert.deepEqual([transfer.status, exchange.status], [201, 201]);
  const fee = { amount: "2", currency: "USD", paidOn: date, category: "groceries", payerId: member, note, walletId: bank.id, includedInOpeningBalance: false };
  const paidFee = await record("expenses", fee);
  assert.equal(paidFee.status, 201);
  const { id: feeId } = await paidFee.json() as Expense;
  const voided = await record("expenses", { ...fee, includedInOpeningBalance: true });
  assert.equal(voided.status, 201);
  await seedLegacyVoid(db, (await voided.json() as Expense).id, "Legacy duplicate");
  t.mock.timers.setTime(Date.parse("2026-12-28T12:00:00Z"));
  assert.equal((await record("adjustments", { walletId: bank.id, currency: "USD", reviewedBalance: "68", reviewedOn: date,
    countedAmount: "0", reason: note })).status, 201);
  t.mock.timers.setTime(Date.parse("2026-12-28T13:00:00Z"));
  assert.equal((await record("income", { ...included, receivedOn: "2026-12-27" })).status, 201);
  const archive = await request(`wallets/${bank.id}/archive`, { member: "mom", method: "PATCH", submissionId: crypto.randomUUID(),
    body: { archived: true, revision: 0 } });
  assert.equal(archive.status, 200);
  const history = async (params: Record<string, string>, reader = "viewer") => {
    const response = await request(`transactions?${new URLSearchParams(params)}`, { member: reader });
    assert.equal(response.status, 200);
    return await response.json() as TransactionHistoryPage;
  };
  const filters = { wallet: bank.id, month: date.slice(0, 7), recorder: member, status: "active", note: "DÉCEMBRE" };
  const first = await history(filters);
  assert.deepEqual(first.wallets?.map(wallet => [wallet.name, wallet.archived]), [["Cash", false], ["Lira", false], ["Bank", true]]);
  assert.equal(first.transactions.length, 25);
  assert.equal(first.summary.matchCount, 29);
  assert.equal(first.summary.cashFlowMatchCount, 26);
  assert.equal(first.summary.received.convertedTotal, "25.00");
  assert.equal(first.summary.spent.convertedTotal, "2.00");
  assert.equal(first.summary.netCashFlow, "23.00");
  assert.equal(first.transactions[0].type, "adjustment");
  assert.ok(first.nextCursor);
  const second = await history({ ...filters, after: first.nextCursor });
  assert.deepEqual(second.summary, first.summary);
  assert.equal(second.nextCursor, null);
  assert.equal(second.transactions.at(-1)?.effectiveDate, "2026-12-27");
  assert.equal(new Set([...first.transactions, ...second.transactions].map(row => row.id)).size, 29);
  assert.ok(second.transactions.every(row => row.type === "income" && row.source.wallet?.includedInOpeningBalance));
  assert.equal((await history({ ...filters, status: "voided" })).summary.matchCount, 1);
  assert.equal((await history({ ...filters, type: "adjustment", category: "groceries" })).summary.matchCount, 0);
  assert.equal((await history({ ...filters, type: "income", category: "income-salary" })).summary.matchCount, 25);
  assert.equal((await history({ wallet: "unlinked" })).summary.received.convertedTotal, "9.00");
  for (const [wallet, type] of [[cash, "transfer"], [lira, "exchange"]] as const) {
    const incoming = await history({ wallet: wallet.id, type }, "mom");
    const outgoing = await history({ wallet: bank.id, type }, "dad");
    assert.equal(incoming.summary.netCashFlow, "0.00");
    assert.equal(incoming.transactions.length, 1);
    assert.deepEqual(incoming.transactions[0], outgoing.transactions[0]);
    const row = incoming.transactions[0];
    assert.ok(row.type === "transfer" || row.type === "exchange");
    assert.deepEqual([row.source.from.id, row.source.to.id, row.originalAmount, row.currency],
      [bank.id, wallet.id, type === "transfer" ? "10" : "20", "USD"]);
    if (type === "exchange") assert.deepEqual(row.source.exchange, { receivedAmount: "1790000", receivedCurrency: "LBP", effectiveRate: "89500" });
  }
  const metadata = await (await request(`wallets/${bank.id}?view=opening`, { member: "viewer" })).json() as import("../shared/wallets.ts").Wallet;
  assert.equal(metadata.openingBalance, "100");
  assert.equal(metadata.archived, true);
  assert.equal(metadata.income, undefined);
  const changed = await request(`expenses/${feeId}`, { member, method: "PATCH", body: { ...fee, amount: "1", revision: 0 } });
  assert.equal(changed.status, 200);
  assert.equal((await history(filters)).summary.netCashFlow, "24.00");
  const deleted = await request(`expenses/${feeId}`, { member, method: "DELETE", body: { revision: 1 } });
  assert.equal(deleted.status, 200);
  const refreshed = await history(filters);
  assert.equal(refreshed.summary.netCashFlow, "25.00");
  assert.equal(refreshed.summary.matchCount, 28);

  const token = "7a".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test", Date.parse("2099-01-01T00:00:00Z"));
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).status, 200);
  const foreign = await history({ wallet: bank.id }, "pilot-other");
  assert.equal(foreign.summary.matchCount, 0);
  assert.ok(!foreign.wallets?.some(wallet => wallet.id === bank.id));
  const stale = await duringBatchWrite(db, delayed => delayed(`transactions?wallet=${bank.id}`, { member: "viewer" }),
    () => request("members/viewer", { member: "mom", method: "DELETE", body: {} }));
  assert.equal(stale.status, 403);
});

test("Wallet lifecycle requires the Owner and atomically hands off a Default Wallet before archiving", async t => {
  const request = localRequests(await testHousehold(t));
  const base = { currency: "USD", type: "cash", openingBalance: "0", isDefault: false };
  const setup = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { ...base, name: "Bank", isDefault: true },
    { ...base, name: "Cash" },
    { ...base, name: "Lira", currency: "LBP", isDefault: true },
    { ...base, name: "Savings", openingBalance: "500" },
  ] });
  assert.equal(setup.status, 200);
  const { wallets: [bank, cash, lira, savings] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const key = crypto.randomUUID();
  const archive = (id: string, body: object, member = "mom", submissionId = key) => request(`wallets/${id}/archive`, { member, method: "PATCH", body, submissionId });
  const payload = { archived: true, revision: bank.revision, replacement: { id: cash.id, revision: cash.revision } };
  assert.equal((await archive(bank.id, payload, "dad")).status, 403);
  const required = await archive(bank.id, { archived: true, revision: bank.revision });
  assert.deepEqual(await required.json(), { error: "wallet-replacement-required" });
  const nonzero = await archive(savings.id, { archived: true, revision: savings.revision });
  assert.deepEqual(await nonzero.json(), { error: "wallet-archive-nonzero" });
  const responses = await Promise.all([archive(bank.id, payload), archive(bank.id, payload)]);
  assert.deepEqual(responses.map(response => response.status), [200, 200]);
  const submissionPath = `wallets/lifecycle-submissions/${key}`;
  assert.deepEqual(await (await request(submissionPath, { member: "mom" })).json(), { applied: true });
  assert.equal((await request(submissionPath, { member: "viewer" })).status, 403);
  assert.equal((await request(`wallets/lifecycle-submissions/${crypto.randomUUID()}`, { member: "mom" })).status, 404);
  const overview = async () => await (await request("wallets", { member: "viewer" })).json() as import("../shared/wallets.ts").WalletOverview;
  const archived = await overview();
  assert.deepEqual(archived.wallets.map(wallet => [wallet.id, wallet.isDefault]), [[cash.id, true], [lira.id, true], [savings.id, false]]);
  const archivedBank = archived.archivedWallets?.[0];
  assert.deepEqual([archivedBank?.id, archivedBank?.archived, archivedBank?.balance, archivedBank?.isDefault], [bank.id, true, "0", false]);
  const restore = await archive(bank.id, { archived: false, revision: bank.revision + 1 }, "mom", crypto.randomUUID());
  assert.equal(restore.status, 200);
  assert.equal((await archive(bank.id, payload)).status, 200);
  assert.equal((await overview()).wallets.find(wallet => wallet.id === bank.id)?.archived, false);
  assert.equal((await overview()).wallets.find(wallet => wallet.isDefault)?.id, cash.id);
  assert.equal((await archive(lira.id, { archived: true, revision: lira.revision }, "mom", crypto.randomUUID())).status, 200);
  const withoutLira = await overview();
  assert.equal(withoutLira.trackingActive, true);
  assert.ok(!withoutLira.wallets.some(wallet => wallet.currency === "LBP"));
  assert.equal(withoutLira.archivedWallets?.find(wallet => wallet.id === lira.id)?.isDefault, false);
});

test("Wallet deletion protects historical references and delayed retries while removing an unused Opening Balance", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const base = { currency: "USD", type: "cash", openingBalance: "0", isDefault: false };
  const setup = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { ...base, name: "Historical cash" }, { ...base, name: "New cash" },
  ] });
  assert.equal(setup.status, 200);
  const { wallets: [old, next] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const creationKey = crypto.randomUUID();
  const create = () => request("wallets", { member: "mom", method: "POST", submissionId: creationKey,
    body: { ...base, name: "Unused cash", openingBalance: "500" } });
  const created = await create();
  assert.equal(created.status, 201);
  const unused = await created.json() as import("../shared/wallets.ts").Wallet;
  const remove = (id: string, revision: number, member = "mom", submissionId = crypto.randomUUID()) =>
    request(`wallets/${id}`, { member, method: "DELETE", body: { revision }, submissionId });
  const expenseInput = { amount: "5", currency: "USD", category: "groceries", payerId: "dad",
    paidOn: old.openingDate, walletId: old.id, includedInOpeningBalance: true };
  const linked = await request("expenses", { member: "dad", method: "POST", submissionId: crypto.randomUUID(), body: expenseInput });
  assert.equal(linked.status, 201);
  assert.deepEqual(await (await remove(old.id, old.revision)).json(), { error: "wallet-delete-referenced" });
  const expense = await linked.json() as Expense;
  const corrected = await request(`expenses/${expense.id}`, { member: "dad", method: "PATCH",
    body: { ...expenseInput, walletId: next.id, revision: expense.revision } });
  assert.equal(corrected.status, 200);
  assert.deepEqual(await (await remove(old.id, old.revision)).json(), { error: "wallet-delete-referenced" });
  await seedLegacyVoid(db, expense.id, "Legacy duplicate");
  assert.deepEqual(await (await remove(next.id, next.revision)).json(), { error: "wallet-delete-referenced" });
  assert.equal((await remove(unused.id, unused.revision, "viewer")).status, 403);
  const deletionKey = crypto.randomUUID();
  const results = await Promise.all([remove(unused.id, unused.revision, "mom", deletionKey), remove(unused.id, unused.revision, "mom", deletionKey)]);
  assert.deepEqual(results.map(response => response.status), [200, 200]);
  assert.equal((await create()).status, 410);
  assert.equal((await request(`wallets/${unused.id}`, { member: "viewer" })).status, 404);
  const after = await (await request("wallets", { member: "viewer" })).json() as import("../shared/wallets.ts").WalletOverview;
  assert.equal(after.trackingActive, true);
  assert.equal(after.originalTotals.USD, "0.00");
});

test("Wallet lifecycle revalidates concurrent balance, reference and default changes", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const base = { currency: "USD", type: "cash", openingBalance: "0", isDefault: false };
  const setup = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { ...base, name: "Archive race" }, { ...base, name: "Default race", currency: "LBP", isDefault: true }, { ...base, name: "Delete race" },
  ] });
  assert.equal(setup.status, 200);
  const { wallets: [archiveTarget, defaultTarget, deleteTarget] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const income = (wallet: typeof archiveTarget, historical = false) => ({
    walletId: wallet.id, amount: "5", currency: "USD", receivedOn: wallet.openingDate, category: "income-salary",
    includedInOpeningBalance: historical,
  });
  const addIncome = (send: typeof request, wallet: typeof archiveTarget, historical = false) => send("income", {
    member: "dad", method: "POST", body: income(wallet, historical), submissionId: crypto.randomUUID(),
  });
  const archive = (send: typeof request, wallet: typeof archiveTarget) => send(`wallets/${wallet.id}/archive`, {
    member: "mom", method: "PATCH", body: { archived: true, revision: wallet.revision }, submissionId: crypto.randomUUID(),
  });
  const remove = (send: typeof request) => send(`wallets/${deleteTarget.id}`, {
    member: "mom", method: "DELETE", body: { revision: deleteTarget.revision }, submissionId: crypto.randomUUID(),
  });
  const balanceRace = await duringBatchWrite(db, delayed => archive(delayed, archiveTarget), () => addIncome(request, archiveTarget),
    { readBatches: 1, changeStatus: 201 });
  assert.equal(balanceRace.status, 409);
  const referenceRace = await duringBatchWrite(db, delayed => remove(delayed), () => addIncome(request, deleteTarget, true),
    { readBatches: 1, changeStatus: 201 });
  assert.equal(referenceRace.status, 409);
  const defaultRace = await duringBatchWrite(db, delayed => archive(delayed, defaultTarget), () => request("wallets", {
    member: "mom", method: "POST", body: { ...base, name: "New LBP Wallet", currency: "LBP" }, submissionId: crypto.randomUUID(),
  }), { readBatches: 1, changeStatus: 201 });
  assert.equal(defaultRace.status, 409);
  const current = await (await request("wallets", { member: "viewer" })).json() as import("../shared/wallets.ts").WalletOverview;
  assert.equal(current.wallets.find(wallet => wallet.id === archiveTarget.id)?.balance, "5");
  assert.equal(current.wallets.find(wallet => wallet.id === deleteTarget.id)?.hasFinancialReferences, true);
  assert.equal(current.wallets.find(wallet => wallet.id === defaultTarget.id)?.isDefault, true);

  const spending = { walletId: deleteTarget.id, amount: "1", currency: "USD", paidOn: deleteTarget.openingDate,
    category: "groceries", payerId: "dad", includedInOpeningBalance: false };
  const spendKey = crypto.randomUUID();
  const spend = (body: object) => request("expenses", { member: "dad", method: "POST", body, submissionId: spendKey });
  const warning = await spend(spending);
  assert.equal(warning.status, 409);
  const { balances } = await warning.json() as { balances: { balance: string }[] };
  assert.equal(balances[0].balance, "-1");
  assert.equal((await spend({ ...spending, confirmedBalances: balances })).status, 201);
  assert.deepEqual(await (await archive(request, deleteTarget)).json(), { error: "wallet-archive-nonzero" });
});

test("Financial Corrections and deletion restore archived Wallets and keep the active default", async t => {
  const request = localRequests(await testHousehold(t));
  const base = { currency: "USD", type: "cash", openingBalance: "25", isDefault: false };
  const setup = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { ...base, name: "Adjustment cash" }, { ...base, name: "Default cash", isDefault: true },
    { ...base, name: "Exchange cash" }, { ...base, name: "Expense cash" }, { ...base, name: "Income cash" },
    { ...base, name: "Lira cash", currency: "LBP", openingBalance: "0" }, { ...base, name: "Transfer cash" },
  ] });
  assert.equal(setup.status, 200);
  const { wallets: [adjustment, main, exchange, expense, income, lira, transfer] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const read = async (id: string) => await (await request(`wallets/${id}`, { member: "viewer" })).json() as import("../shared/wallets.ts").Wallet;
  const record = (path: string, body: object) => request(path, { member: "dad", method: "POST", submissionId: crypto.randomUUID(), body });
  const archive = (wallet: import("../shared/wallets.ts").Wallet) => request(`wallets/${wallet.id}/archive`, { member: "mom", method: "PATCH",
    submissionId: crypto.randomUUID(), body: { archived: true, revision: wallet.revision } });
  const corrected = async (path: string, method: "PATCH" | "DELETE", body: object, wallet: import("../shared/wallets.ts").Wallet, balance: string) => {
    const response = await request(path, { member: "dad", method, body: { revision: 0, ...body } });
    assert.equal(response.status, 200, await response.clone().text());
    assert.deepEqual((await response.json() as { restoredWallets: string[] }).restoredWallets, [wallet.name]);
    const restored = await read(wallet.id);
    assert.deepEqual([restored.archived, restored.balance, restored.isDefault], [false, balance, false]);
    assert.equal((await read(main.id)).isDefault, true);
  };
  const date = main.openingDate;
  const adjustmentInput = { walletId: adjustment.id, currency: "USD", countedAmount: "0", reason: "Empty drawer", reviewedBalance: "25", reviewedOn: date };
  const expenseInput = { walletId: expense.id, amount: "25", currency: "USD", paidOn: date, category: "groceries", payerId: "dad", includedInOpeningBalance: false };
  const incomeInput = { walletId: income.id, amount: "10", currency: "USD", receivedOn: date, category: "income-salary", includedInOpeningBalance: true };
  const between = { effectiveDate: date, afterOpeningCounts: true, amount: "25", note: null };
  const exchangeInput = { ...between, fromWalletId: exchange.id, toWalletId: lira.id, sentCurrency: "USD", receivedCurrency: "LBP", receivedAmount: "2250000" };
  const transferInput = { ...between, fromWalletId: transfer.id, toWalletId: main.id };
  const attempts = [
    ["adjustments", adjustmentInput, adjustment], ["expenses", expenseInput, expense], ["income", incomeInput, income],
    ["exchanges", exchangeInput, exchange], ["transfers", transferInput, transfer],
  ] as const;
  assert.equal((await record("expenses", { ...expenseInput, walletId: income.id })).status, 201);
  const ids = new Map<string, string>();
  for (const [path, input, wallet] of attempts) {
    const response = await record(path, input);
    assert.equal(response.status, 201, await response.clone().text());
    ids.set(path, (await response.json() as { id: string }).id);
    assert.equal((await read(wallet.id)).balance, "0");
    assert.equal((await archive(wallet)).status, 200);
    const unavailable = await record(path, input);
    assert.equal(unavailable.status, 409);
    assert.deepEqual(await unavailable.json(), { error: "wallet-unavailable" });
  }
  await corrected(`adjustments/${ids.get("adjustments")}`, "PATCH", { countedAmount: "5", reason: "Recovered coin" }, adjustment, "5");
  await corrected(`expenses/${ids.get("expenses")}`, "DELETE", {}, expense, "25");
  await corrected(`income/${ids.get("income")}`, "PATCH", { ...incomeInput, includedInOpeningBalance: false }, income, "10");
  await corrected(`exchanges/${ids.get("exchanges")}`, "PATCH", { ...exchangeInput, amount: "20" }, exchange, "5");
  await corrected(`transfers/${ids.get("transfers")}`, "DELETE", {}, transfer, "25");
});

test("Balance Adjustments record today's fixed difference once and stay out of cash flow", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const setup = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { name: "Cash count", currency: "USD", type: "cash", openingBalance: "500", isDefault: true },
  ] });
  assert.equal(setup.status, 200);
  const { wallets: [wallet] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const key = crypto.randomUUID();
  const body = { walletId: wallet.id, currency: "USD", reviewedBalance: "500", reviewedOn: wallet.openingDate, countedAmount: "480", reason: "Cash count" };
  const record = () => request("adjustments", { member: "dad", method: "POST", body, submissionId: key });
  const [first, replay] = await Promise.all([record(), record()]);
  assert.equal(first.status, 201);
  const saved = await first.json() as { id: string; originalAmount: string; effectiveDate: string; priorBalance: string };
  assert.equal(saved.originalAmount, "-20");
  assert.equal(saved.effectiveDate, wallet.openingDate);
  assert.equal(saved.priorBalance, "500");
  assert.equal(replay.status, 201);
  assert.equal((await replay.json() as typeof saved).id, saved.id);
  const history = await (await request("transactions", { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(history.transactions.filter(row => row.id === `adjustment:${saved.id}`).length, 1);
  assert.equal(history.summary.netCashFlow, "0.00");
  assert.equal(history.summary.cashFlowMatchCount, 0);
  const detail = await (await request(`wallets/${wallet.id}`, { member: "viewer" })).json() as { balance: string; adjustments: { id: string }[] };
  assert.equal(detail.balance, "480");
  assert.deepEqual(detail.adjustments.map(entry => entry.id), [saved.id]);
  const token = "79".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).status, 200);
  assert.equal((await request("wallets/activate", { member: "pilot-other", method: "POST", submissionId: crypto.randomUUID(), body: [
    { name: "Other cash", currency: "USD", type: "cash", openingBalance: "500", isDefault: true },
  ] })).status, 200);
  assert.equal((await request(`adjustments/${saved.id}`, { member: "pilot-other" })).status, 404);
  assert.equal((await request("adjustments", { member: "pilot-other", method: "POST", body, submissionId: crypto.randomUUID() })).status, 409);
});

test("Balance Adjustment revalidation preserves the count, and later Payments preserve the fixed difference", async t => {
  const request = localRequests(await testHousehold(t));
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-27T23:30:00Z") });
  const setup = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { name: "Cash count", currency: "USD", type: "cash", openingBalance: "100", isDefault: true },
  ] });
  assert.equal(setup.status, 200);
  const { wallets: [wallet] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  assert.equal(wallet.openingDate, "2026-12-28");
  t.mock.timers.setTime(Date.parse("2026-12-28T22:30:00Z"));
  const countDate = "2026-12-29";
  const key = crypto.randomUUID();
  const input = { walletId: wallet.id, currency: "USD", reviewedBalance: "100", reviewedOn: countDate,
    countedAmount: "130", reason: "Cash count" };
  const record = (body: object, member = "dad") => request("adjustments", { member, method: "POST", body, submissionId: key });
  const expenseInput = (amount: string) => ({
    amount, currency: "USD", category: "groceries", payerId: "dad", paidOn: wallet.openingDate,
    walletId: wallet.id, includedInOpeningBalance: false,
  });
  const spend = (amount: string) => request("expenses", {
    member: "dad", method: "POST", submissionId: crypto.randomUUID(), body: expenseInput(amount),
  });
  assert.equal((await record(input, "viewer")).status, 403);
  assert.equal((await record(input, "unknown")).status, 401);
  for (const [body, error] of [
    [{ ...input, reason: " " }, "adjustment-reason"],
    [{ ...input, countedAmount: "-1" }, "adjustment-count"],
    [{ ...input, countedAmount: "100" }, "adjustment-zero"],
  ] as const) {
    const invalid = await record(body);
    assert.equal(invalid.status, 400);
    assert.deepEqual(await invalid.json(), { error });
  }
  const previousDay = await record({ ...input, reviewedOn: wallet.openingDate });
  assert.equal(previousDay.status, 409);
  assert.deepEqual(await previousDay.json(), { error: "adjustment-stale", preview: { balance: "100", currency: "USD", date: countDate } });
  assert.equal((await spend("20")).status, 201);
  const stale = await record({ ...input, countedAmount: input.reviewedBalance });
  assert.equal(stale.status, 409);
  assert.deepEqual(await stale.json(), { error: "adjustment-stale", preview: { balance: "80", currency: "USD", date: countDate } });
  const recovered = await record({ ...input, reviewedBalance: "80" });
  assert.equal(recovered.status, 201);
  const { id, originalAmount, recorder, effectiveDate } = await recovered.json() as import("../shared/adjustments.ts").Adjustment;
  assert.equal(originalAmount, "50");
  assert.equal(recorder.id, "dad");
  assert.equal(effectiveDate, countDate);
  assert.equal((await request(`adjustments/submissions/${key}`, { member: "dad" })).status, 200);
  const missedPayment = await spend("111");
  assert.equal(missedPayment.status, 201);
  const expense = await missedPayment.json() as Expense;
  const readWallet = async () => await (await request(`wallets/${wallet.id}`, { member: "viewer" })).json() as import("../shared/wallets.ts").Wallet;
  assert.equal((await readWallet()).balance, "19");
  const correctedPayment = await request(`expenses/${expense.id}`, {
    member: "dad", method: "PATCH", body: { ...expenseInput("110"), revision: expense.revision },
  });
  assert.equal(correctedPayment.status, 200);
  assert.equal((await readWallet()).balance, "20");
  const path = `adjustments/${id}`;
  const readAdjustment = async () => await (await request(path, { member: "viewer" })).json() as import("../shared/adjustments.ts").AdjustmentDetails;
  assert.equal((await readAdjustment()).originalAmount, "50");
  const history = await (await request("transactions", { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(history.summary.spent.convertedTotal, "130.00");
  assert.equal(history.summary.netCashFlow, "-130.00");
  const correct = (body: object, member = "mom") => request(path, { member, method: "PATCH", body });
  const correction = { countedAmount: "100", reason: "Corrected count", revision: 0 };
  assert.equal((await correct(correction, "viewer")).status, 403);
  const warning = await correct(correction);
  assert.equal(warning.status, 409);
  const projected = await warning.json() as { error: string; balances: { balance: string }[] };
  assert.equal(projected.error, "wallet-negative-balance");
  assert.equal(projected.balances[0].balance, "-10");
  assert.equal((await readWallet()).balance, "20");
  assert.equal((await correct({ ...correction, confirmedBalances: projected.balances })).status, 200);
  const revised = await readAdjustment();
  assert.equal(revised.originalAmount, "20");
  assert.equal(revised.recorder.id, "dad");
  assert.equal(revised.corrections[0].previous.countedAmount, "130");
  assert.equal(revised.corrections[0].correctedBy.id, "mom");
  assert.equal((await correct(correction)).status, 409);
  const remove = (body: object, member = "dad") => request(path, { member, method: "DELETE", body });
  assert.equal((await remove({ revision: 1 }, "viewer")).status, 403);
  assert.equal((await remove({ revision: 0 })).status, 409);
  const deletionWarning = await remove({ revision: 1 });
  assert.equal(deletionWarning.status, 409);
  const deletion = await deletionWarning.json() as typeof projected;
  assert.equal(deletion.balances[0].balance, "-30");
  assert.equal((await remove({ revision: 1, confirmedBalances: deletion.balances })).status, 200);
  assert.equal((await readWallet()).balance, "-30");
  assert.equal((await request(path, { member: "viewer" })).status, 404);
  assert.equal((await record({ ...input, reviewedBalance: "80" })).status, 410);
});

test("Currency Exchanges preserve both native amounts and stay out of cash flow", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const setup = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { name: "Dollar", currency: "USD", type: "cash", openingBalance: "200", isDefault: false },
    { name: "Lira", currency: "LBP", type: "cash", openingBalance: "0", isDefault: false },
    { name: "Spare", currency: "USD", type: "cash", openingBalance: "0", isDefault: false },
  ] });
  assert.equal(setup.status, 200);
  const { wallets: [usd, lbp, spare] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const input = { fromWalletId: usd.id, toWalletId: lbp.id, amount: "100", receivedAmount: "8950000", sentCurrency: "USD", receivedCurrency: "LBP",
    effectiveDate: usd.openingDate, afterOpeningCounts: true, note: "Exchange cash" };
  const record = (body: object, member = "dad", submissionId = crypto.randomUUID()) => request("exchanges", { member, method: "POST", body, submissionId });
  assert.equal((await record(input, "viewer")).status, 403);
  for (const invalid of [{ ...input, receivedAmount: "0" }, { ...input, amount: "0" }, { ...input, toWalletId: spare.id, receivedCurrency: "USD" },
    { ...input, afterOpeningCounts: false }, { ...input, effectiveDate: "2000-01-01" }, { ...input, effectiveDate: "9999-12-31" }]) {
    assert.equal((await record(invalid)).status, 400);
  }
  await db.prepare("UPDATE wallets SET archived = 1 WHERE id = ?").bind(lbp.id).run();
  assert.equal((await record(input)).status, 409);
  await db.prepare("UPDATE wallets SET archived = 0 WHERE id = ?").bind(lbp.id).run();
  const key = crypto.randomUUID();
  const responses = await Promise.all([record(input, "dad", key), record(input, "dad", key)]);
  for (const response of responses) assert.equal(response.status, 201);
  const exchange = await responses[0].json() as import("../shared/transfers.ts").Transfer;
  assert.equal((await responses[1].json() as typeof exchange).id, exchange.id);
  assert.deepEqual(exchange.exchange, { receivedAmount: "8950000", receivedCurrency: "LBP", effectiveRate: "89500" });
  assert.equal((await record({ ...input, toWalletId: spare.id })).status, 409);
  assert.equal((await record({ ...input, sentCurrency: "LBP", receivedCurrency: "USD" })).status, 409);
  const reverse = await record({ ...input, fromWalletId: lbp.id, toWalletId: usd.id, amount: "4475000", receivedAmount: "50",
    sentCurrency: "LBP", receivedCurrency: "USD" });
  assert.equal(reverse.status, 201);
  const readWallet = async (id: string) => (await (await request(`wallets/${id}`, { member: "viewer" })).json()) as import("../shared/wallets.ts").Wallet;
  assert.equal((await readWallet(usd.id)).balance, "150");
  assert.equal((await readWallet(lbp.id)).balance, "4475000");
  for (const wallet of [usd, lbp]) assert.ok((await readWallet(wallet.id)).transfers?.some(entry => entry.id === exchange.id));
  const ledger = await (await request("transactions?type=exchange", { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(ledger.summary.matchCount, 2);
  assert.equal(ledger.summary.cashFlowMatchCount, 0);
  assert.equal(ledger.summary.netCashFlow, "0.00");
  assert.equal(ledger.transactions.filter(row => row.id === `exchange:${exchange.id}`).length, 1);
  assert.equal((await request("workspace-exchange-rate", { member: "mom", method: "PATCH", body: { rate: "100000" } })).status, 200);
  const overview = await (await request("wallets", { member: "viewer" })).json() as import("../shared/wallets.ts").WalletOverview;
  assert.equal(overview.estimatedValue, "194.75");
  const path = `exchanges/${exchange.id}`;
  const afterRate = await (await request(path, { member: "viewer" })).json() as typeof exchange;
  assert.deepEqual(afterRate.exchange, exchange.exchange);
  assert.equal((await request(`transfers/${exchange.id}`, { member: "viewer" })).status, 404);
  const fee = await request("expenses", { member: "dad", method: "POST", submissionId: crypto.randomUUID(), body: {
    amount: "89500", currency: "LBP", rate: "89500", category: "groceries", payerId: "dad", paidOn: lbp.openingDate,
    walletId: lbp.id, includedInOpeningBalance: false,
  } });
  assert.equal(fee.status, 201);
  const cashFlow = await (await request("transactions", { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(cashFlow.summary.matchCount, 3);
  assert.equal(cashFlow.summary.cashFlowMatchCount, 1);
  assert.equal(cashFlow.summary.spent.convertedTotal, "1.00");
  assert.equal(cashFlow.summary.netCashFlow, "-1.00");
  assert.equal((await request(path, { member: "viewer", method: "PATCH", body: { ...input, revision: 0 } })).status, 403);
  const corrected = await request(path, { member: "mom", method: "PATCH", body: { ...input, receivedAmount: "8900000", revision: 0 } });
  assert.equal(corrected.status, 200);
  assert.equal((await request(path, { member: "mom", method: "PATCH", body: { ...input, revision: 0 } })).status, 409);
  const detail = await (await request(path, { member: "viewer" })).json() as import("../shared/transfers.ts").TransferDetails;
  assert.equal(detail.exchange?.effectiveRate, "89000");
  assert.equal(detail.corrections[0].previous.exchange?.receivedAmount, "8950000");
  assert.equal(detail.recorder.id, "dad");
  const remove = (body: object) => request(path, { member: "dad", method: "DELETE", body });
  const warning = await remove({ revision: 1 });
  assert.equal(warning.status, 409);
  const { balances } = await warning.json() as { balances: import("../shared/wallets.ts").ProjectedWalletBalance[] };
  assert.equal((await readWallet(lbp.id)).balance, "4335500");
  assert.equal(balances.find(wallet => wallet.id === lbp.id)?.balance, "-4564500");
  assert.equal((await remove({ revision: 1, confirmedBalances: balances })).status, 200);
  assert.equal((await readWallet(lbp.id)).balance, "-4564500");
  assert.equal((await readWallet(usd.id)).balance, "250");
  assert.equal((await record(input, "dad", key)).status, 410);
});

test("same-currency Transfers use one record in both Wallets and stay out of cash flow", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const base = { currency: "USD", type: "cash", openingBalance: "100", isDefault: false };
  const setup = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { ...base, name: "Bank" }, { ...base, name: "Cash", openingBalance: "0" },
    { ...base, currency: "LBP", name: "Lira Bank", openingBalance: "100000" },
    { ...base, currency: "LBP", name: "Lira Cash", openingBalance: "0" },
  ] });
  assert.equal(setup.status, 200);
  const { wallets: [bank, cash, liraBank, liraCash] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const key = crypto.randomUUID();
  const input = { fromWalletId: bank.id, toWalletId: cash.id, amount: "20.25", effectiveDate: bank.openingDate, afterOpeningCounts: true, note: "ATM withdrawal" };
  const record = (body: object, member = "dad", submissionId = crypto.randomUUID()) => request("transfers", { member, method: "POST", body, submissionId });
  assert.equal((await record(input, "viewer")).status, 403);
  for (const body of [
    { ...input, toWalletId: bank.id }, { ...input, toWalletId: liraBank.id },
    { ...input, afterOpeningCounts: false }, { ...input, effectiveDate: "2000-01-01" },
    { ...input, effectiveDate: "9999-12-31" }, { ...input, amount: "0" },
  ]) assert.equal((await record(body)).status, 400);
  const [saved, replay] = await Promise.all([record(input, "dad", key), record(input, "dad", key)]);
  assert.equal(saved.status, 201);
  const transfer = await saved.json() as { id: string };
  assert.equal(replay.status, 201);
  assert.equal((await replay.json() as typeof transfer).id, transfer.id);
  assert.equal((await record({ ...input, amount: "40" }, "dad", key)).status, 409);
  const token = "77".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).status, 200);
  const foreignSetup = await request("wallets/activate", { member: "pilot-other", method: "POST",
    submissionId: crypto.randomUUID(), body: [{ ...base, name: "Foreign bank" }] });
  assert.equal(foreignSetup.status, 200);
  const { wallets: [foreign] } = await foreignSetup.json() as import("../shared/wallets.ts").WalletOverview;
  assert.equal((await record({ ...input, toWalletId: foreign.id })).status, 409);
  assert.equal((await request(`transfers/${transfer.id}`, { member: "pilot-other" })).status, 404);
  const readWallet = async (id: string) => (await (await request(`wallets/${id}`, { member: "viewer" })).json()) as {
    balance: string; transfers: { id: string }[];
  };
  assert.equal((await readWallet(bank.id)).balance, "79.75");
  assert.equal((await readWallet(cash.id)).balance, "20.25");
  for (const wallet of [bank, cash]) assert.deepEqual((await readWallet(wallet.id)).transfers.map(entry => entry.id), [transfer.id]);
  const lira = await record({ ...input, fromWalletId: liraBank.id, toWalletId: liraCash.id, amount: "40000" });
  assert.equal(lira.status, 201);
  assert.equal((await readWallet(liraBank.id)).balance, "60000");
  assert.equal((await readWallet(liraCash.id)).balance, "40000");
  const history = async () => (await (await request(`transactions?month=${bank.openingDate.slice(0, 7)}&status=active`, { member: "viewer" })).json()) as TransactionHistoryPage;
  const before = await history();
  assert.equal(before.summary.matchCount, 2);
  assert.equal(before.summary.cashFlowMatchCount, 0);
  assert.equal(before.summary.netCashFlow, "0.00");
  assert.equal(before.transactions.filter(row => row.id === `transfer:${transfer.id}`).length, 1);
  const fee = await request("expenses", { member: "dad", method: "POST", submissionId: crypto.randomUUID(), body: {
    amount: "2", currency: "USD", category: "groceries", payerId: "dad", paidOn: bank.openingDate,
    walletId: bank.id, includedInOpeningBalance: false,
  } });
  assert.equal(fee.status, 201);
  const after = await history();
  assert.equal(after.summary.netCashFlow, "-2.00");
  assert.equal(after.summary.spent.convertedTotal, "2.00");
  assert.equal((await readWallet(bank.id)).balance, "77.75");
});

test("Transfer Corrections and deletion revalidate both Wallet effects and retain the Recorder", async t => {
  const request = localRequests(await testHousehold(t));
  const base = { currency: "USD", type: "cash", openingBalance: "0", isDefault: false };
  const setup = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { ...base, name: "Bank", openingBalance: "25" }, { ...base, name: "Cash" }, { ...base, name: "Other" },
  ] });
  assert.equal(setup.status, 200);
  const { wallets: [bank, cash, other] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const projected = async (response: Response) => {
    assert.equal(response.status, 409);
    const warning = await response.json() as { error: string; balances: import("../shared/wallets.ts").ProjectedWalletBalance[] };
    assert.equal(warning.error, "wallet-negative-balance");
    return warning.balances;
  };
  const input = { fromWalletId: bank.id, toWalletId: cash.id, amount: "30", effectiveDate: bank.openingDate, afterOpeningCounts: true, note: "Original note" };
  const key = crypto.randomUUID();
  const record = (body: object) => request("transfers", { member: "dad", method: "POST", body, submissionId: key });
  const spend = (walletId: string, amount: string) => request("expenses", { member: "dad", method: "POST", submissionId: crypto.randomUUID(), body: {
    amount, currency: "USD", category: "groceries", payerId: "dad", paidOn: bank.openingDate, walletId, includedInOpeningBalance: false,
  } });
  const read = async (id: string) => await (await request(`wallets/${id}`, { member: "viewer" })).json() as import("../shared/wallets.ts").Wallet;
  const first = await projected(await record(input));
  assert.equal(first.find(wallet => wallet.id === bank.id)?.balance, "-5");
  assert.equal((await read(bank.id)).balance, "25");
  assert.equal((await spend(bank.id, "2")).status, 201);
  const renewed = await projected(await record({ ...input, confirmedBalances: first }));
  assert.equal(renewed.find(wallet => wallet.id === bank.id)?.balance, "-7");
  const created = await record({ ...input, confirmedBalances: renewed });
  assert.equal(created.status, 201);
  const { id } = await created.json() as import("../shared/transfers.ts").Transfer;
  const path = `transfers/${id}`;
  const next = { ...input, fromWalletId: cash.id, toWalletId: other.id, amount: "10", note: "Corrected note", revision: 0 };
  const correct = (body: object, member = "mom") => request(path, { member, method: "PATCH", body });
  assert.equal((await correct(next, "viewer")).status, 403);
  const correctionWarning = await projected(await correct(next));
  assert.deepEqual(Object.fromEntries(correctionWarning.map(wallet => [wallet.name, wallet.balance])), { Bank: "23", Cash: "-10", Other: "10" });
  assert.equal((await correct({ ...next, confirmedBalances: correctionWarning })).status, 200);
  assert.equal((await correct({ ...next, confirmedBalances: correctionWarning })).status, 409);
  const detail = await (await request(path, { member: "viewer" })).json() as import("../shared/transfers.ts").TransferDetails;
  assert.equal(detail.recorder.id, "dad");
  assert.equal(detail.revision, 1);
  assert.equal(detail.corrections[0].correctedBy.id, "mom");
  assert.equal(detail.corrections[0].previous.from.id, bank.id);
  assert.equal(detail.corrections[0].previous.to.id, cash.id);
  assert.equal(detail.corrections[0].previous.originalAmount, "30");
  assert.equal(detail.corrections[0].previous.note, input.note);
  assert.equal((await read(bank.id)).hasFinancialReferences, true);
  assert.equal((await spend(other.id, "10")).status, 201);
  const remove = (body: object, member = "dad") => request(path, { member, method: "DELETE", body });
  assert.equal((await remove({ revision: 1 }, "viewer")).status, 403);
  const removalWarning = await projected(await remove({ revision: 1 }));
  assert.equal(removalWarning.find(wallet => wallet.id === other.id)?.balance, "-10");
  assert.equal((await remove({ revision: 1, confirmedBalances: removalWarning })).status, 200);
  assert.equal((await read(cash.id)).balance, "0");
  assert.equal((await read(other.id)).balance, "-10");
  assert.equal((await request(path, { member: "viewer" })).status, 404);
  const lateReplay = await record({ ...input, confirmedBalances: renewed });
  assert.equal(lateReplay.status, 410);
  assert.equal((await read(cash.id)).balance, "0");
});

test("Owner manages Wallet details and defaults with revision and submission protection", async t => {
  const request = localRequests(await testHousehold(t));
  const wallet = { name: "Cash", currency: "USD", type: "cash", openingBalance: "100", isDefault: true };
  const activation = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(),
    body: [wallet, { ...wallet, name: "Lebanese bank", currency: "LBP" }] });
  assert.equal(activation.status, 200);
  const { wallets: [cash, lbp] } = await activation.json() as import("../shared/wallets.ts").WalletOverview;
  const createKey = crypto.randomUUID();
  const create = (name = "Spare") => request("wallets", { member: "mom", method: "POST", submissionId: createKey, body: { ...wallet, name, isDefault: false } });
  const created = await create();
  assert.equal(created.status, 201);
  const spare = await created.json() as import("../shared/wallets.ts").Wallet;
  const submissionId = crypto.randomUUID();
  const body = { ...wallet, name: "  Bank  ", type: "bank", revision: 0 };
  const edit = (member = "mom", input = body, key = submissionId) =>
    request(`wallets/${spare.id}`, { member, method: "PATCH", body: input, submissionId: key });
  assert.equal((await edit("dad")).status, 403);
  assert.equal((await edit("viewer")).status, 403);
  assert.equal((await edit("mom", { ...body, name: " cash " }, crypto.randomUUID())).status, 409);
  const responses = await Promise.all([edit(), edit()]);
  for (const response of responses) assert.equal(response.status, 200);
  assert.equal((await edit("mom", { ...body, name: "Changed" })).status, 409);
  assert.equal((await edit("mom", { ...body, name: "Changed" }, crypto.randomUUID())).status, 409);
  const replay = await create();
  assert.equal(replay.status, 201);
  assert.equal((await replay.json() as import("../shared/wallets.ts").Wallet).id, spare.id);
  assert.equal((await create("Bank")).status, 409);
  const overview = await (await request("wallets", { member: "viewer" })).json() as import("../shared/wallets.ts").WalletOverview;
  assert.deepEqual(overview.wallets.map(({ id, name, type, isDefault }) => ({ id, name, type, isDefault })), [
    { id: spare.id, name: "Bank", type: "bank", isDefault: true },
    { id: cash.id, name: "Cash", type: "cash", isDefault: false },
    { id: lbp.id, name: "Lebanese bank", type: "cash", isDefault: true },
  ]);
  assert.equal(overview.wallets[0].openingDate, spare.openingDate);
});

test("Wallet currency respects Correction references and Opening Balance Corrections preserve reporting", async t => {
  const request = localRequests(await testHousehold(t));
  const opening = { currency: "USD", type: "cash", openingBalance: "100", isDefault: false };
  const activation = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(),
    body: ["Cash", "Spare", "Unused"].map(name => ({ ...opening, name })) });
  assert.equal(activation.status, 200);
  const { wallets: [cash, spare, unused] } = await activation.json() as import("../shared/wallets.ts").WalletOverview;
  const edit = (id: string, body: object, submissionId = crypto.randomUUID()) =>
    request(`wallets/${id}`, { member: "mom", method: "PATCH", body, submissionId });
  const problem = async (response: Response) => await response.json() as {
    error: string; balances: import("../shared/wallets.ts").ProjectedWalletBalance[];
  };
  const currencyEdit = { ...opening, name: unused.name, currency: "LBP", revision: 0 };
  assert.equal((await problem(await edit(unused.id, currencyEdit))).error, "wallet-currency-review");
  const changed = await edit(unused.id, { ...currencyEdit, reviewedCurrency: true });
  assert.equal(changed.status, 200);
  assert.equal((await changed.json() as import("../shared/wallets.ts").Wallet).currency, "LBP");

  const payment = { amount: "80", currency: "USD", category: "groceries", payerId: "dad",
    paidOn: cash.openingDate, walletId: cash.id, includedInOpeningBalance: false };
  const record = (body: object) => request("expenses", { member: "dad", method: "POST", body, submissionId: crypto.randomUUID() });
  const recorded = await record(payment);
  assert.equal(recorded.status, 201);
  const { id } = await recorded.json() as Expense;
  assert.equal((await request(`expenses/${id}`, { member: "dad", method: "PATCH", body: { ...payment, walletId: spare.id, revision: 0 } })).status, 200);
  assert.equal((await problem(await edit(cash.id, { ...currencyEdit, name: cash.name, reviewedCurrency: true }))).error, "wallet-currency-referenced");
  assert.equal((await problem(await edit(spare.id, { ...currencyEdit, name: spare.name, reviewedCurrency: true }))).error, "wallet-currency-referenced");
  assert.equal((await edit(cash.id, { ...opening, name: "Renamed cash", revision: 0 })).status, 200);
  const expense = await (await request(`expenses/${id}`, { member: "viewer" })).json() as ExpenseDetails;
  assert.equal(expense.corrections[0].previousValues.wallet?.name, "Renamed cash");

  const input = { ...opening, name: spare.name, openingBalance: "50", revision: 0 };
  assert.equal((await problem(await edit(spare.id, input))).error, "wallet-opening-reason");
  const key = crypto.randomUUID();
  const correction = { ...input, reason: "Recounted opening cash" };
  const projected = await problem(await edit(spare.id, correction, key));
  assert.equal(projected.error, "wallet-negative-balance");
  assert.equal(projected.balances[0].balance, "-30");
  assert.equal((await record({ ...payment, amount: "5", walletId: spare.id })).status, 201);
  const renewed = await problem(await edit(spare.id, { ...correction, confirmedBalances: projected.balances }, key));
  assert.equal(renewed.balances[0].balance, "-35");
  const report = async () => (await (await request(`transactions?month=${cash.openingDate.slice(0, 7)}`, { member: "viewer" })).json() as TransactionHistoryPage).summary;
  const before = await report();
  assert.equal(before.netCashFlow, "-85.00");
  const confirmed = { ...correction, confirmedBalances: renewed.balances };
  assert.equal((await edit(spare.id, confirmed, key)).status, 200);
  assert.equal((await edit(spare.id, confirmed, key)).status, 200);
  assert.deepEqual(await report(), before);
  const result = await (await request(`wallets/${spare.id}`, { member: "viewer" })).json() as import("../shared/wallets.ts").Wallet;
  assert.equal(result.balance, "-35");
  assert.equal(result.openingBalanceCorrections?.length, 1);
  const [history] = result.openingBalanceCorrections!;
  assert.equal(history.previousBalance, "100");
  assert.equal(history.balance, "50");
  assert.equal(history.reason, correction.reason);
  assert.equal(history.correctedBy.id, "mom");
  assert.ok(Number.isFinite(Date.parse(history.correctedAt)));
});

test("an uncertain Workspace Invitation creation can be reviewed without issuing another link", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const submissionId = crypto.randomUUID();
  const create = () => request("workspace-invitations", { member: "mom", method: "POST", submissionId, body: { email: "member-one@example.test", role: "editor" } });
  const responses = await Promise.all([create(), create()]);
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
  const first = responses.find(response => response.status === 201)!;
  const invitation = await first.json() as { id: string; token: string; email: string; role: string; expiresAt: number };
  assert.equal((await create()).status, 409);
  const review = await request(`workspace-invitations/submissions/${submissionId}`, { member: "mom" });
  assert.equal(review.status, 200);
  assert.deepEqual(await review.json(), { status: "pending", invitation: { id: invitation.id, email: invitation.email, role: invitation.role, expiresAt: invitation.expiresAt } });
  assert.equal((await request(`workspace-invitations/submissions/${submissionId}`, { member: "dad" })).status, 403);
  const foreignToken = "51".repeat(32);
  // A separate Owner's lookup of the same submission key cannot find this Workspace's invitation.
  await addPilotInvitation(db, foreignToken, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token: foreignToken } })).status, 200);
  assert.deepEqual(await (await request(`workspace-invitations/submissions/${submissionId}`, { member: "pilot-other" })).json(), { status: "missing" });
  const roster = await (await request("members", { member: "mom" })).json() as { invitations: unknown[] };
  assert.equal(roster.invitations.length, 1);
  await request(`workspace-invitations/${invitation.id}`, { member: "mom", method: "DELETE", body: {} });
  assert.deepEqual(await (await request(`workspace-invitations/submissions/${submissionId}`, { member: "mom" })).json(), { status: "unavailable", id: invitation.id });
  assert.equal((await create()).status, 409);
});

test("a verified invitee can review pending or accepted invitation outcomes without accepting again", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const pilotToken = "52".repeat(32);
  await addPilotInvitation(db, pilotToken, "pilot@example.test");
  const workspace = await request("workspace-invitations", { member: "mom", method: "POST", body: { email: "member-one@example.test", role: "viewer" } });
  assert.equal(workspace.status, 201);
  const { token: workspaceToken } = await workspace.json() as { token: string };
  for (const [path, member, token] of [
    ["pilot-invitations", "pilot", pilotToken],
    ["workspace-invitations", "member-one", workspaceToken],
  ]) {
    const review = (account: string) => request(`${path}/review`, { member: account, method: "POST", body: { token } });
    assert.equal((await review("pilot-other")).status, 403);
    const pending = await review(member);
    assert.equal(pending.status, 200);
    assert.deepEqual(await pending.json(), { status: "pending" });
    const accepted = await request(`${path}/accept`, { member, method: "POST", body: { token } });
    assert.equal(accepted.status, 200);
    const session = await accepted.json() as Session;
    const recovered = await review(member);
    assert.equal(recovered.status, 200);
    assert.deepEqual(await recovered.json(), { status: "accepted", session });
    assert.deepEqual(await (await review(member)).json(), { status: "accepted", session });
  }
  const expiredToken = "53".repeat(32);
  await addPilotInvitation(db, expiredToken, "pilot-other@example.test", Date.now() - 60_000);
  assert.deepEqual(await (await request("pilot-invitations/review", { member: "pilot-other", method: "POST", body: { token: expiredToken } })).json(), { error: "invite-expired" });
  assert.deepEqual(await (await request("pilot-invitations/review", { member: "pilot-other", method: "POST", body: { token: "invalid" } })).json(), { error: "invite-invalid" });
  const replacement = await (await request("workspace-invitations", { member: "mom", method: "POST", body: { email: "member-one@example.test", role: "editor" } })).json() as { token: string; id: string };
  const reviewReplacement = () => request("workspace-invitations/review", { member: "member-one", method: "POST", body: { token: replacement.token } });
  assert.deepEqual(await (await reviewReplacement()).json(), { error: "already-in-workspace" });
  await request(`workspace-invitations/${replacement.id}`, { member: "mom", method: "DELETE", body: {} });
  assert.deepEqual(await (await reviewReplacement()).json(), { error: "invite-withdrawn" });
});

function readWorkspaceViews(request: ReturnType<typeof localRequests>, paths: string[]) {
  return Promise.all(paths.map(async path => {
    const response = await request(path, { member: "viewer" });
    assert.equal(response.status, 200);
    return response.json();
  }));
}

test("repeated delivery of one Income submission creates only one live Income entry", async t => {
  const db = await testHousehold(t);
  const origin = "http://localhost:5173";
  const submissionId = crypto.randomUUID();
  const input = { amount: "25", currency: "USD", category: "income-salary", receivedOn: "2026-11-12" };
  const submit = () => localWorker.fetch(new Request(`${origin}/api/income`, {
    method: "POST", headers: { Cookie: "masroufna-local=mom", Origin: origin, "Content-Type": "application/json", "Idempotency-Key": submissionId },
    body: JSON.stringify(input),
  }), { DB: db, ASSETS: { async fetch() { assert.fail("API expected"); }, connect() { assert.fail("API expected"); } } });
  const first = await submit();
  assert.equal(first.status, 201);
  const saved = await first.json() as Income;
  assert.equal((await submit()).status, 409);
  const request = localRequests(db);
  const recovered = await request(`income/submissions/${submissionId}`, { member: "mom" });
  assert.equal(recovered.status, 200);
  assert.equal((await recovered.json() as Income).id, saved.id);
  assert.equal((await request(`income/submissions/${submissionId}`, { member: "dad" })).status, 404);
  const list = await request("income?month=2026-11", { member: "mom" });
  assert.equal((await list.json() as Income[]).length, 1);
  const details = await request(`income/${saved.id}`, { member: "mom" });
  const revision = (await details.json() as IncomeDetails).revision;
  assert.equal((await request(`income/${saved.id}`, { member: "mom", method: "DELETE", body: { revision } })).status, 200);
  assert.equal((await submit()).status, 409);
  assert.equal((await (await request("income?month=2026-11", { member: "mom" })).json() as Income[]).length, 0);
});

test("repeated delivery of one Expense submission creates only one live Expense", async t => {
  const db = await testHousehold(t);
  const origin = "http://localhost:5173";
  const input = { amount: "24.50", currency: "USD", category: "groceries", payerId: "mom", paidOn: "2026-11-12", note: "Response lost" };
  const submissionId = crypto.randomUUID();
  const submit = () => localWorker.fetch(new Request(`${origin}/api/expenses`, {
    method: "POST", headers: { Cookie: "masroufna-local=mom", Origin: origin, "Content-Type": "application/json", "Idempotency-Key": submissionId },
    body: JSON.stringify(input),
  }), { DB: db, ASSETS: { async fetch() { assert.fail("API expected"); }, connect() { assert.fail("API expected"); } } });
  const first = await submit();
  assert.equal(first.status, 201);
  const saved = await first.json() as Expense;
  assert.equal((await submit()).status, 409);
  const recovered = await localRequests(db)(`expenses/submissions/${submissionId}`, { member: "mom" });
  assert.equal(recovered.status, 200);
  assert.equal((await recovered.json() as Expense).id, saved.id);
  assert.equal((await localRequests(db)(`expenses/submissions/${submissionId}`, { member: "dad" })).status, 404);
  const history = await localRequests(db)("expenses/history?month=2026-11", { member: "mom" });
  assert.equal(history.status, 200);
  const recorded = await history.json() as ExpenseHistoryPage;
  assert.equal(recorded.summary.matchCount, 1);
  assert.equal(recorded.expenses[0].payment.originalAmount, "24.5");
  const deleted = await localRequests(db)(`expenses/${saved.id}`, { member: "mom", method: "DELETE", body: { revision: saved.revision } });
  assert.equal(deleted.status, 200);
  assert.equal((await submit()).status, 409);
  const afterDeletion = await localRequests(db)("expenses/history?month=2026-11", { member: "mom" });
  assert.equal((await afterDeletion.json() as ExpenseHistoryPage).summary.matchCount, 0);
});

async function duringBatchWrite(db: D1Database, begin: (delayed: ReturnType<typeof localRequests>) => Promise<Response>, change: () => Promise<Response>,
  { readBatches = 0, changeStatus = 200 } = {}) {
  let signalWrite!: () => void;
  let resumeWrite!: () => void;
  const atWrite = new Promise<void>(resolve => { signalWrite = resolve; });
  const paused = new Promise<void>(resolve => { resumeWrite = resolve; });
  const delayedDb = new Proxy(db, {
    get(target, key) {
      if (key === "batch") return async (statements: D1PreparedStatement[]) => {
        if (readBatches > 0) { readBatches--; return target.batch(statements); }
        signalWrite();
        await paused;
        return target.batch(statements);
      };
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const response = begin(localRequests(delayedDb));
  await Promise.race([atWrite, response.then(() => assert.fail("Request ended before its batch write"))]);
  try {
    assert.equal((await change()).status, changeStatus);
  } finally {
    resumeWrite();
  }
  return response;
}

test("Workspace members can review the seeded Category Catalog and its associated records", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const expense = { category: "groceries", payerId: "dad", paidOn: "2026-11-18", currency: "USD", amount: "12" };
  const recorded = await request("expenses", { member: "mom", method: "POST", body: expense });
  assert.equal(recorded.status, 201);
  const voided = await request("expenses", { member: "dad", method: "POST", body: expense });
  assert.equal(voided.status, 201);
  await seedLegacyVoid(db, (await voided.json() as Expense).id, "Duplicate");
  assert.equal((await request("income", { member: "dad", method: "POST", body: {
    category: "income-salary", currency: "LBP", amount: "900000", rate: "90000", receivedOn: "2026-11-18",
  } })).status, 201);

  const catalog = await request("categories", { member: "mom" });
  assert.equal(catalog.status, 200);
  const entries = await catalog.json() as { categories: Array<{ id: string; type: string; associationCount: number }> };
  assert.deepEqual(entries.categories.filter(category => category.type === "expense").map(category => category.id).sort(), [
    "clothing", "eating-out", "education", "electricity", "family", "fuel", "groceries", "health", "home", "internet", "other", "rent", "savings", "school-bus", "school-fees", "tutoring", "water",
  ]);
  assert.deepEqual(entries.categories.filter(category => category.type === "income").map(category => category.id).sort(), [
    "income-business", "income-freelance", "income-gifts-support", "income-investment", "income-other", "income-rental", "income-salary",
  ]);
  assert.deepEqual(entries.categories.find(category => category.id === "groceries"), {
    id: "groceries", type: "expense", nameEn: "Groceries", nameAr: "مشتريات البقالة", icon: "ShoppingBasket", color: "cat-1", archived: false, associationCount: 2, deletionBlock: "category-current-reference",
  });
  assert.equal(entries.categories.find(category => category.id === "income-salary")?.associationCount, 1);
  assert.equal(entries.categories.find(category => category.id === "income-other")?.associationCount, 0);
  for (const member of ["dad", "viewer"]) {
    const response = await request("categories", { member });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), entries);
  }
  assert.equal((await request("categories")).status, 401);
  assert.equal((await request("categories", { member: "pilot" })).status, 403);
  assert.equal((await request("categories", { member: "mom", method: "POST", body: {} })).status, 400);
  assert.equal((await request("members/dad", { member: "mom", method: "PATCH", body: { role: "viewer" } })).status, 200);
  assert.deepEqual(await (await request("categories", { member: "dad" })).json(), entries);
  assert.equal((await request("members/dad", { member: "mom", method: "DELETE", body: {} })).status, 200);
  assert.equal((await request("categories", { member: "dad" })).status, 403);
});

test("the Owner creates an Expense Category and members record and review spending under its identity", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const categoryInput = { type: "expense", nameEn: "  Pet care  ", nameAr: "", icon: "PawPrint", color: "cat-7" };
  for (const member of ["dad", "viewer"]) {
    assert.equal((await request("categories", { member, method: "POST", body: categoryInput })).status, 403);
  }
  const created = await request("categories", { member: "mom", method: "POST", body: categoryInput });
  assert.equal(created.status, 201);
  const category = await created.json() as import("../shared/categories.ts").CatalogCategory;
  assert.deepEqual(category, { id: category.id, type: "expense", nameEn: "Pet care", nameAr: null, icon: "PawPrint", color: "cat-7", archived: false, associationCount: 0, deletionBlock: null });
  const input = { category: category.id, payerId: "dad", paidOn: "2026-11-18", currency: "USD", amount: "12", note: "Pet food" };
  const usd = await request("expenses", { member: "dad", method: "POST", body: input });
  assert.equal(usd.status, 201);
  const expense = await usd.json() as Expense;
  assert.equal(expense.category, category.id);
  const lbp = await request("expenses", { member: "mom", method: "POST", body: { ...input, currency: "LBP", amount: "900000", rate: "90000" } });
  assert.equal(lbp.status, 201);
  const voided = await request("expenses", { member: "mom", method: "POST", body: input });
  assert.equal(voided.status, 201);
  await seedLegacyVoid(db, (await voided.json() as Expense).id, "Duplicate");
  const ledger = await request(`expenses/history?category=${category.id}&month=2026-11`, { member: "viewer" });
  assert.equal(ledger.status, 200);
  assert.deepEqual((await ledger.json() as ExpenseHistoryPage).summary, { matchCount: 3, convertedTotal: "22.00", originalTotals: { USD: "12.00", LBP: "900000" } });
  const all = await request(`transactions?category=${category.id}&month=2026-11`, { member: "viewer" });
  assert.equal(all.status, 200);
  assert.equal((await all.json() as TransactionHistoryPage).summary.spent.convertedTotal, "22.00");
  const otherType = await request(`transactions?type=income&category=${category.id}`, { member: "viewer" });
  assert.equal(otherType.status, 200);
  assert.equal((await otherType.json() as TransactionHistoryPage).summary.matchCount, 0);
  assert.equal((await request(`expenses/${expense.id}`, { member: "mom", method: "PATCH", body: { ...input, category: "groceries", revision: 0 } })).status, 200);
  const details = await (await request(`expenses/${expense.id}`, { member: "viewer" })).json() as ExpenseDetails;
  assert.equal(details.category, "groceries");
  assert.equal(details.corrections[0].previousValues.category, category.id);
  const month = await (await request("expenses?month=2026-11", { member: "viewer" })).json() as MonthReview;
  assert.deepEqual(month.byCategory, [{ category: "groceries", convertedTotal: "12.00" }, { category: category.id, convertedTotal: "10.00" }]);
  const catalog = await (await request("categories", { member: "viewer" })).json() as import("../shared/categories.ts").CategoryCatalog;
  assert.equal(catalog.categories.find(entry => entry.id === category.id)?.associationCount, 2);
  assert.equal((await request(`expenses/${expense.id}`, { member: "mom", method: "PATCH", body: { ...input, revision: 0 } })).status, 409);

  // A populated history fixture verifies the complete filtered summary beyond the first page.
  const additional = Array.from({ length: 26 }, () => crypto.randomUUID());
  await db.batch(additional.flatMap(id => [
    db.prepare(`INSERT INTO expenses (id, household_id, category, recorder_id, note, created_at)
      VALUES (?, 'demo-household', ?, 'mom', 'Pet food', '2026-11-19T12:00:00Z')`).bind(id, category.id),
    db.prepare(`INSERT INTO payments (id, expense_id, payer_id, paid_on, original_amount, currency)
      VALUES (?, ?, 'dad', '2026-11-19', '1', 'USD')`).bind(crypto.randomUUID(), id),
  ]));
  const filteredPath = `transactions?type=expense&category=${category.id}&month=2026-11&note=Pet&recorder=mom&status=active`;
  const firstPage = await (await request(filteredPath, { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(firstPage.transactions.length, 25);
  assert.equal(firstPage.summary.matchCount, 27);
  assert.equal(firstPage.summary.spent.convertedTotal, "36.00");
  assert.ok(firstPage.nextCursor);
  const nextPage = await (await request(`${filteredPath}&after=${encodeURIComponent(firstPage.nextCursor)}`, { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(nextPage.transactions.length, 2);
  assert.deepEqual(nextPage.summary, firstPage.summary);
  assert.equal(nextPage.nextCursor, null);
  await db.prepare("UPDATE workspace_categories SET archived = 1 WHERE workspace_id = 'demo-household' AND id = ?").bind(category.id).run();
  assert.equal((await request("expenses", { member: "mom", method: "POST", body: input })).status, 400);
  assert.equal((await request(`expenses/history?category=${category.id}`, { member: "viewer" })).status, 200);
});

test("the Owner renames a Category without changing its financial references", async t => {
  const request = localRequests(await testHousehold(t));
  const input = { category: "groceries", payerId: "dad", paidOn: "2026-11-18", currency: "LBP", amount: "900000", rate: "90000" };
  const response = await request("expenses", { member: "dad", method: "POST", body: input });
  assert.equal(response.status, 201);
  const expense = await response.json() as Expense;
  const changed = await request("expenses", { member: "mom", method: "POST", body: { ...input, currency: "USD", amount: "12", rate: null } });
  assert.equal(changed.status, 201);
  const corrected = await changed.json() as Expense;
  assert.equal((await request(`expenses/${corrected.id}`, { member: "dad", method: "PATCH", body: { ...input, currency: "USD", amount: "12", rate: null, category: "fuel", revision: 0 } })).status, 200);
  const patch = { nameEn: " Pets ", nameAr: "الحيوانات الأليفة", icon: "PawPrint", color: "cat-7" };
  const paths = [`expenses/${expense.id}`, `expenses/${corrected.id}`, "expenses?month=2026-11", "expenses/history?category=groceries", "transactions?category=groceries"];
  const read = () => readWorkspaceViews(request, paths);
  const before = await read();
  const appearance = await request("categories/groceries", { member: "mom", method: "PATCH", body: { ...patch, nameEn: "Groceries", nameAr: "مشتريات البقالة" } });
  assert.equal(appearance.status, 200);
  const appearanceCatalog = await (await request("categories", { member: "dad" })).json() as CategoryCatalog;
  assert.equal(suggestExpense("$20 at the supermarket", appearanceCatalog).category, "groceries");
  const updated = await request("categories/groceries", { member: "mom", method: "PATCH", body: patch });
  assert.equal(updated.status, 200);
  const category = await updated.json() as CatalogCategory;
  assert.deepEqual(category, { id: "groceries", type: "expense", ...patch, nameEn: "Pets", archived: false, associationCount: 1, deletionBlock: "category-current-reference" });
  assert.deepEqual(await read(), before);
  const catalog = await (await request("categories", { member: "viewer" })).json() as CategoryCatalog;
  assert.deepEqual(catalog.categories.find(entry => entry.id === "groceries"), category);
  assert.deepEqual(suggestExpense("$20 at the supermarket", catalog), { amount: "20", currency: "USD" });
  assert.equal(suggestExpense("$20 for pets", catalog).category, "groceries");
  assert.equal(suggestExpense("٢٠ دولار عالحيوانات الأليفة", catalog).category, "groceries");
  assert.deepEqual((before[1] as ExpenseDetails).corrections[0].previousValues, { category: "groceries" });
  assert.equal((await request("expenses", { member: "dad", method: "POST", body: input })).status, 201);
});

test("the Owner customizes an Income Category used in current and previous assignments", async t => {
  const request = localRequests(await testHousehold(t));
  const created = await request("categories", { member: "mom", method: "POST", body: { type: "income", nameEn: "Consulting", icon: "Laptop", color: "cat-8" } });
  assert.equal(created.status, 201);
  const custom = await created.json() as CatalogCategory;
  const input = { category: custom.id, currency: "LBP", amount: "900000", rate: "90000", receivedOn: "2026-11-18", note: "Work" };
  const entries: Income[] = [];
  for (const member of ["dad", "mom"]) {
    const recorded = await request("income", { member, method: "POST", body: input });
    assert.equal(recorded.status, 201);
    entries.push(await recorded.json() as Income);
  }
  assert.equal((await request(`income/${entries[0].id}`, { member: "mom", method: "PATCH", body: { ...input, category: "income-salary", revision: 0 } })).status, 200);
  const paths = ["income?month=2026-11", `income/${entries[0].id}`, `income/${entries[1].id}`, `transactions?category=${custom.id}`, "transactions?month=2026-11"];
  const read = () => readWorkspaceViews(request, paths);
  const before = await read();
  const patch = { nameEn: "Groceries", nameAr: null, icon: "Wallet", color: "cat-3" };
  const updated = await request(`categories/${custom.id}`, { member: "mom", method: "PATCH", body: patch });
  assert.equal(updated.status, 200);
  const expected = { ...custom, ...patch, associationCount: 1, deletionBlock: "category-current-reference" };
  assert.deepEqual(await updated.json(), expected);
  assert.deepEqual(await read(), before);
  assert.deepEqual((before[1] as IncomeDetails).corrections[0].previousValues, { category: custom.id });
  for (const member of ["mom", "dad", "viewer"]) {
    const catalog = await (await request("categories", { member })).json() as CategoryCatalog;
    assert.deepEqual(catalog.categories.find(category => category.id === custom.id), expected);
    assert.equal(catalogCategoryName(catalog.categories.find(category => category.id === custom.id)!, "ar"), "Groceries");
    assert.equal(catalog.categories.find(category => category.id === "groceries")?.nameEn, "Groceries");
  }
  assert.equal((await request("income", { member: "dad", method: "POST", body: input })).status, 201);
});

test("the Owner archives and restores a Category while preserving financial history", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const input = { category: "groceries", payerId: "dad", paidOn: "2026-11-18", currency: "LBP", amount: "900000", rate: "90000" };
  const recorded = await request("expenses", { member: "dad", method: "POST", body: input });
  assert.equal(recorded.status, 201);
  const expense = await recorded.json() as Expense;
  const duplicate = await request("expenses", { member: "dad", method: "POST", body: input });
  await seedLegacyVoid(db, (await duplicate.json() as Expense).id, "Duplicate");
  const paths = [`expenses/${expense.id}`, "expenses?month=2026-11", "expenses/history?category=groceries", "transactions?category=groceries"];
  const before = await readWorkspaceViews(request, paths);
  const list = async () => (await (await request("categories", { member: "viewer" })).json() as CategoryCatalog);
  const original = (await list()).categories.find(category => category.id === "groceries")!;
  const lifecycle = (archived: boolean, member = "mom") => request("categories/groceries/archive", { member, method: "PATCH", body: { archived } });
  for (const member of ["dad", "viewer"]) assert.equal((await lifecycle(true, member)).status, 403);
  const archive = await lifecycle(true);
  assert.equal(archive.status, 200);
  assert.deepEqual(await archive.json(), { ...original, archived: true });
  assert.deepEqual(await readWorkspaceViews(request, paths), before);
  assert.equal(suggestExpense("$20 at the supermarket", await list()).category, undefined);
  assert.equal((await request("expenses", { member: "dad", method: "POST", body: input })).status, 400);
  assert.equal((await request(`expenses/${expense.id}`, { member: "dad", method: "PATCH", body: { ...input, note: "Updated note", revision: 0 } })).status, 200);
  const corrected = await (await request(`expenses/${expense.id}`, { member: "viewer" })).json() as ExpenseDetails;
  assert.equal(corrected.category, "groceries");
  assert.deepEqual(corrected.corrections[0].previousValues, { note: null });
  const restore = await lifecycle(false);
  assert.equal(restore.status, 200);
  assert.deepEqual(await restore.json(), original);
  assert.equal(suggestExpense("$20 at the supermarket", await list()).category, "groceries");
  assert.equal((await request("expenses", { member: "dad", method: "POST", body: input })).status, 201);
});

test("archived Income Categories remain retainable only on their existing entries", async t => {
  const request = localRequests(await testHousehold(t));
  const created = await request("categories", { member: "mom", method: "POST", body: { type: "income", nameEn: "Consulting", icon: "Laptop", color: "cat-8" } });
  const custom = await created.json() as CatalogCategory;
  const input = { category: custom.id, currency: "LBP", amount: "900000", rate: "90000", receivedOn: "2026-11-18" };
  const recorded = await request("income", { member: "dad", method: "POST", body: input });
  assert.equal(recorded.status, 201);
  const entry = await recorded.json() as Income;
  const other = await request("income", { member: "dad", method: "POST", body: { ...input, category: "income-salary" } });
  const otherId = (await other.json() as Income).id;
  const path = `income/${entry.id}`;
  const views = [path, "income?month=2026-11", `transactions?category=${custom.id}`, "transactions?month=2026-11"];
  const before = await readWorkspaceViews(request, views);
  const lifecycle = (archived: boolean) => request(`categories/${custom.id}/archive`, { member: "mom", method: "PATCH", body: { archived } });
  assert.equal((await lifecycle(true)).status, 200);
  assert.deepEqual(await readWorkspaceViews(request, views), before);
  assert.equal((await request("income", { member: "dad", method: "POST", body: input })).status, 400);
  assert.equal((await request(`income/${otherId}`, { member: "dad", method: "PATCH", body: { ...input, revision: 0 } })).status, 400);
  assert.equal((await request(path, { member: "dad", method: "PATCH", body: { ...input, note: "Retained", revision: 0 } })).status, 200);
  assert.equal((await request(path, { member: "dad", method: "PATCH", body: { ...input, revision: 0 } })).status, 409);
  assert.equal((await request(path, { member: "dad", method: "PATCH", body: { ...input, category: "income-salary", note: "Retained", revision: 1 } })).status, 200);
  const detail = await (await request(path, { member: "viewer" })).json() as IncomeDetails;
  assert.deepEqual(detail.corrections[0].previousValues, { category: custom.id });
  assert.equal((await request(path, { member: "dad", method: "PATCH", body: { ...input, revision: 2 } })).status, 400);
  assert.equal((await request("categories", { member: "mom", method: "POST", body: { type: "income", nameEn: "Consulting", icon: "Laptop", color: "cat-8" } })).status, 409);
  assert.equal((await lifecycle(false)).status, 200);
  assert.equal((await request(path, { member: "dad", method: "PATCH", body: { ...input, revision: 2 } })).status, 200);
});

test("competing archive requests preserve one active Category per type and Workspace", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const setArchived = (id: string, archived: boolean, member = "mom") => request(`categories/${id}/archive`, { member, method: "PATCH", body: { archived } });
  const list = async (member = "mom") => (await (await request("categories", { member })).json() as CategoryCatalog).categories;
  for (const type of ["expense", "income"]) {
    const active = (await list()).filter(category => category.type === type);
    for (const category of active.slice(2)) assert.equal((await setArchived(category.id, true)).status, 200);
    const responses = await Promise.all(active.slice(0, 2).map(category => setArchived(category.id, true)));
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
    assert.deepEqual(await responses.find(response => response.status === 409)!.json(), { error: "category-last-active" });
    const remaining = (await list()).filter(category => category.type === type && !category.archived);
    assert.equal(remaining.length, 1);
    assert.equal((await setArchived(remaining[0].id, true)).status, 409);
    const alreadyArchived = active.find(category => category.id !== remaining[0].id)!;
    assert.equal((await setArchived(alreadyArchived.id, true)).status, 200);
    assert.equal((await setArchived(alreadyArchived.id, false)).status, 200);
    assert.equal((await setArchived(alreadyArchived.id, false)).status, 200);
  }
  const token = "ab".repeat(32);
  await addPilotInvitation(db, token, "pilot@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot", method: "POST", body: { token } })).status, 200);
  const foreign = await request("categories", { member: "pilot", method: "POST", body: { type: "expense", nameEn: "Foreign", icon: "Shapes", color: "cat-3" } });
  const id = (await foreign.json() as CatalogCategory).id;
  assert.equal((await setArchived(id, true)).status, 404);
  const local = await list();
  assert.equal((await setArchived("groceries", true, "pilot")).status, 200);
  assert.deepEqual(await list(), local);
  assert.equal((await list("pilot")).find(category => category.id === id)?.archived, false);
});

test("archive reaching D1 first blocks new assignments but allows a retained Category", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const expense = { category: "groceries", payerId: "dad", paidOn: "2026-11-18", currency: "USD", amount: "20" };
  const income = { category: "income-salary", currency: "USD", amount: "20", receivedOn: "2026-11-18" };
  const postedExpense = await request("expenses", { member: "dad", method: "POST", body: expense });
  const postedIncome = await request("income", { member: "dad", method: "POST", body: income });
  const expensePath = `expenses/${(await postedExpense.json() as Expense).id}`;
  const incomePath = `income/${(await postedIncome.json() as Income).id}`;
  const archive = (id: string) => request(`categories/${id}/archive`, { member: "mom", method: "PATCH", body: { archived: true } });
  const newExpense = await duringBatchWrite(db, delayed => delayed("expenses", { member: "dad", method: "POST", body: { ...expense, category: "fuel" } }), () => archive("fuel"));
  assert.equal(newExpense.status, 400);
  for (const [path, input, other, code] of [[expensePath, expense, "health", "category"], [incomePath, income, "income-freelance", "income-category"]] as const) {
    const rejected = await duringBatchWrite(db, delayed => delayed(path, { member: "dad", method: "PATCH", body: { ...input, category: other, revision: 0 } }), () => archive(other), { readBatches: path.startsWith("income/") ? 1 : 0 });
    assert.equal(rejected.status, 400);
    assert.deepEqual(await rejected.json(), { error: code });
    const before = await (await request(path, { member: "viewer" })).json() as ExpenseDetails | IncomeDetails;
    assert.equal(before.revision, 0);
    assert.deepEqual(before.corrections, []);
    const retained = await duringBatchWrite(db, delayed => delayed(path, { member: "dad", method: "PATCH", body: { ...input, note: "Retain", revision: 0 } }), () => archive(input.category), { readBatches: path.startsWith("income/") ? 1 : 0 });
    assert.equal(retained.status, 200);
    const after = await (await request(path, { member: "viewer" })).json() as ExpenseDetails | IncomeDetails;
    assert.equal(after.category, input.category);
    assert.equal(after.revision, 1);
  }
});

test("only unreferenced Expense Categories can be permanently deleted", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const remove = (id: string, member = "mom") => request(`categories/${id}`, { member, method: "DELETE", body: {} });
  const catalog = async () => (await (await request("categories", { member: "mom" })).json() as CategoryCatalog).categories;
  const input = { category: "groceries", payerId: "dad", paidOn: "2026-11-18", currency: "LBP", amount: "900000", rate: "90000" };
  const recorded = await request("expenses", { member: "dad", method: "POST", body: input });
  assert.equal(recorded.status, 201);
  const entry = await recorded.json() as Expense;
  const duplicate = await request("expenses", { member: "dad", method: "POST", body: { ...input, category: "fuel" } });
  const voided = await duplicate.json() as Expense;
  await seedLegacyVoid(db, voided.id, "Duplicate");
  for (const id of ["groceries", "fuel"]) {
    assert.equal((await catalog()).find(category => category.id === id)?.deletionBlock, "category-current-reference");
    const refused = await remove(id);
    assert.equal(refused.status, 409);
    assert.deepEqual(await refused.json(), { error: "category-current-reference" });
  }
  assert.equal((await request(`expenses/${entry.id}`, { member: "dad", method: "PATCH", body: { ...input, category: "health", revision: 0 } })).status, 200);
  const historical = (await catalog()).find(category => category.id === "groceries");
  assert.equal(historical?.associationCount, 0);
  assert.equal(historical?.deletionBlock, "category-correction-reference");
  const refused = await remove("groceries");
  assert.equal(refused.status, 409);
  assert.deepEqual(await refused.json(), { error: "category-correction-reference" });
  assert.equal((await request("categories/groceries/archive", { member: "mom", method: "PATCH", body: { archived: true } })).status, 200);
  assert.equal((await remove("groceries")).status, 409);
  const views = ["expenses?month=2026-11", "transactions?month=2026-11", `expenses/${entry.id}`];
  const before = await readWorkspaceViews(request, views);
  assert.equal((await remove("water", "dad")).status, 403);
  assert.equal((await remove("water", "viewer")).status, 403);
  assert.equal((await remove("water")).status, 200);
  assert.equal((await remove("water")).status, 404);
  assert.deepEqual(await readWorkspaceViews(request, views), before);
  assert.equal((await catalog()).some(category => category.id === "water"), false);
  assert.equal((await request("expenses", { member: "dad", method: "POST", body: { ...input, category: "water" } })).status, 400);
  assert.equal((await request("expenses/history?category=water", { member: "viewer" })).status, 400);
  assert.equal(suggestExpense("$20 for water", { categories: await catalog() }).category, undefined);
  assert.equal((await request(`expenses/${entry.id}`, { member: "dad", method: "DELETE", body: { revision: 1 } })).status, 200);
  assert.equal((await request(`expenses/${voided.id}`, { member: "dad", method: "DELETE", body: { revision: 0 } })).status, 200);
  assert.equal((await catalog()).find(category => category.id === "groceries")?.deletionBlock, null);
  assert.equal((await remove("groceries")).status, 200);
  assert.equal((await remove("fuel")).status, 200);
});

test("custom Income Category deletion honors historical references and Workspace boundaries", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const input = { type: "income", nameEn: "Consulting", icon: "Laptop", color: "cat-8" };
  const created = await request("categories", { member: "mom", method: "POST", body: input });
  assert.equal(created.status, 201);
  const custom = await created.json() as CatalogCategory;
  const remove = (id: string, member?: string) => request(`categories/${id}`, { member, method: "DELETE", body: {} });
  const list = async (member = "mom") => (await (await request("categories", { member })).json() as CategoryCatalog).categories;
  const income = { category: custom.id, currency: "LBP", amount: "900000", rate: "90000", receivedOn: "2026-11-18" };
  const recorded = await request("income", { member: "dad", method: "POST", body: income });
  assert.equal(recorded.status, 201);
  const entry = await recorded.json() as Income;
  const path = `income/${entry.id}`;
  assert.equal((await remove(custom.id, undefined)).status, 401);
  for (const member of ["dad", "viewer", "pilot"]) assert.equal((await remove(custom.id, member)).status, 403);
  assert.equal((await remove(custom.id, "mom")).status, 409);
  assert.equal((await request(path, { member: "dad", method: "PATCH", body: { ...income, category: "income-salary", revision: 0 } })).status, 200);
  assert.equal((await request(`categories/${custom.id}/archive`, { member: "mom", method: "PATCH", body: { archived: true } })).status, 200);
  assert.equal((await list()).find(category => category.id === custom.id)?.associationCount, 0);
  assert.equal((await list()).find(category => category.id === custom.id)?.deletionBlock, "category-correction-reference");
  assert.equal((await remove(custom.id, "mom")).status, 409);
  const token = "ac".repeat(32);
  await addPilotInvitation(db, token, "pilot@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot", method: "POST", body: { token } })).status, 200);
  const foreign = await request("categories", { member: "pilot", method: "POST", body: input });
  assert.equal(foreign.status, 201);
  const foreignId = (await foreign.json() as CatalogCategory).id;
  assert.equal((await remove(foreignId, "mom")).status, 404);
  assert.equal((await remove(custom.id, "pilot")).status, 404);
  assert.equal((await remove("income-salary", "pilot")).status, 200);
  assert.equal((await list()).find(category => category.id === "income-salary")?.deletionBlock, "category-current-reference");
  assert.equal((await request(path, { member: "dad", method: "DELETE", body: { revision: 1 } })).status, 200);
  assert.equal((await list()).find(category => category.id === custom.id)?.deletionBlock, null);
  assert.equal((await remove(custom.id, "mom")).status, 200);
  assert.equal((await list()).some(category => category.id === custom.id), false);
  assert.equal((await list("pilot")).some(category => category.id === foreignId), true);
  assert.equal((await request("income", { member: "dad", method: "POST", body: income })).status, 400);
  assert.equal((await request(`transactions?category=${custom.id}`, { member: "viewer" })).status, 400);
  assert.equal((await request("categories", { member: "mom", method: "POST", body: input })).status, 201);
});

test("competing Category deletion and archive requests preserve the last active Category of each type", async t => {
  const request = localRequests(await testHousehold(t));
  const list = async () => (await (await request("categories", { member: "mom" })).json() as CategoryCatalog).categories;
  const remove = (id: string) => request(`categories/${id}`, { member: "mom", method: "DELETE", body: {} });
  const archive = (id: string) => request(`categories/${id}/archive`, { member: "mom", method: "PATCH", body: { archived: true } });
  for (const type of ["expense", "income"]) {
    const active = (await list()).filter(category => category.type === type);
    for (const category of active.slice(2)) assert.equal((await archive(category.id)).status, 200);
    const outcomes = await Promise.all([remove(active[0].id), archive(active[1].id)]);
    assert.deepEqual(outcomes.map(response => response.status).sort(), [200, 409]);
    const remaining = (await list()).filter(category => category.type === type && !category.archived);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].deletionBlock, "category-last-active");
    const last = await remove(remaining[0].id);
    assert.equal(last.status, 409);
    assert.deepEqual(await last.json(), { error: "category-last-active" });
    const archived = (await list()).find(category => category.type === type && category.archived)!;
    assert.equal(archived.deletionBlock, null);
    assert.equal((await remove(archived.id)).status, 200);
  }
});

test("Category deletion reaching D1 first prevents dangling new assignments and Corrections", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const remove = (id: string) => request(`categories/${id}`, { member: "mom", method: "DELETE", body: {} });
  const expense = { category: "groceries", payerId: "dad", paidOn: "2026-11-18", currency: "USD", amount: "20" };
  const income = { category: "income-salary", currency: "USD", amount: "20", receivedOn: "2026-11-18" };
  const postedExpense = await request("expenses", { member: "dad", method: "POST", body: expense });
  const postedIncome = await request("income", { member: "dad", method: "POST", body: income });
  const expensePath = `expenses/${(await postedExpense.json() as Expense).id}`;
  const incomePath = `income/${(await postedIncome.json() as Income).id}`;
  const rejectedExpense = await duringBatchWrite(db, delayed => delayed("expenses", { member: "dad", method: "POST", body: { ...expense, category: "fuel" } }), () => remove("fuel"));
  assert.equal(rejectedExpense.status, 400);
  for (const [path, input, other, code] of [[expensePath, expense, "health", "category"], [incomePath, income, "income-freelance", "income-category"]] as const) {
    const before = await (await request(path, { member: "viewer" })).json();
    const rejected = await duringBatchWrite(db, delayed => delayed(path, { member: "dad", method: "PATCH", body: { ...input, category: other, revision: 0 } }), () => remove(other), { readBatches: path.startsWith("income/") ? 1 : 0 });
    assert.equal(rejected.status, 400);
    assert.deepEqual(await rejected.json(), { error: code });
    assert.deepEqual(await (await request(path, { member: "viewer" })).json(), before);
  }
  const results = await Promise.all([
    request("income", { member: "dad", method: "POST", body: { ...income, category: "income-investment" } }),
    remove("income-investment"),
  ]);
  const statuses = results.map(response => response.status);
  assert.ok((statuses[0] === 201 && statuses[1] === 409) || (statuses[0] === 400 && statuses[1] === 200));
  assert.equal((await remove("groceries")).status, 409);
  assert.equal((await remove("income-salary")).status, 409);
});

test("Category updates enforce Owner access, immutable identity and atomic name uniqueness", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const patch = { nameEn: "Pet care", nameAr: "الحيوانات", icon: "PawPrint", color: "cat-7" };
  const update = (id: string, body: unknown, member = "mom") => request(`categories/${id}`, { member, method: "PATCH", body });
  const read = async (member = "mom") => (await (await request("categories", { member })).json() as CategoryCatalog).categories;
  const before = await read();
  assert.equal((await request("categories/groceries", { method: "PATCH", body: patch })).status, 401);
  for (const member of ["dad", "viewer", "pilot"]) assert.equal((await update("groceries", patch, member)).status, 403);
  for (const invalid of [{ nameEn: " ", nameAr: null }, { nameEn: 7 }, { icon: "invalid" }, { color: "red" }, { type: "income" }, { workspaceId: "other" }, { id: "fuel" }, { archived: true }]) {
    assert.equal((await update("groceries", { ...patch, ...invalid })).status, 400);
  }
  for (const duplicate of [{ nameEn: " FUEL ", nameAr: null }, { nameEn: null, nameAr: "مشتريات البقالة" }]) {
    assert.equal((await update(duplicate.nameEn ? "groceries" : "fuel", { ...patch, ...duplicate })).status, 409);
  }
  assert.deepEqual(await read(), before);
  await db.prepare("UPDATE workspace_categories SET archived = 1 WHERE workspace_id = 'demo-household' AND id = 'fuel'").run();
  assert.equal((await update("groceries", { ...patch, nameEn: "Fuel", nameAr: null })).status, 409);
  const original = (await read()).find(category => category.id === "groceries")!;
  const { nameEn, nameAr, icon, color } = original;
  assert.deepEqual(await (await update("groceries", { nameEn, nameAr, icon, color })).json(), original);
  const competing = await Promise.all([update("groceries", patch), update("rent", { ...patch, nameEn: " PET CARE " })]);
  assert.deepEqual(competing.map(response => response.status).sort(), [200, 409]);
  const createOrUpdate = await Promise.all([
    request("categories", { member: "mom", method: "POST", body: { ...patch, type: "expense", nameEn: "Camping", nameAr: null } }),
    update("health", { ...patch, nameEn: "CAMPING", nameAr: null }),
  ]);
  assert.equal(createOrUpdate.filter(response => response.status === 409).length, 1);
  assert.equal(createOrUpdate.filter(response => response.ok).length, 1);
  assert.equal((await read()).filter(category => category.nameEn?.toLowerCase() === "camping").length, 1);

  const token = "ae".repeat(32);
  await addPilotInvitation(db, token, "pilot@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot", method: "POST", body: { token } })).status, 200);
  const foreign = await request("categories", { member: "pilot", method: "POST", body: { ...patch, type: "expense" } });
  assert.equal(foreign.status, 201);
  const foreignCategory = await foreign.json() as CatalogCategory;
  assert.equal((await update(foreignCategory.id, { ...patch, nameEn: "Other" })).status, 404);
  const local = await read();
  assert.equal((await update("groceries", { ...patch, nameEn: "Foreign Groceries", nameAr: null }, "pilot")).status, 200);
  assert.deepEqual(await read(), local);
  assert.deepEqual((await read("pilot")).find(category => category.id === foreignCategory.id), foreignCategory);
});

test("new Categories can be selected immediately for record and Correction requests without duplicate retries", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const create = async (type: "expense" | "income", nameEn: string) => {
    const body = { type, nameEn, nameAr: null, icon: "Wallet", color: "cat-3" };
    const response = await request("categories", { member: "mom", method: "POST", body });
    assert.equal(response.status, 201);
    const category = await response.json() as CatalogCategory;
    // Retrying a creation whose response was lost cannot produce a second Category.
    const retry = await request("categories", { member: "mom", method: "POST", body });
    assert.equal(retry.status, 409);
    assert.deepEqual(await retry.json(), { error: "category-name-taken" });
    return category;
  };
  const expenseCategory = await create("expense", "Personal projects");
  const incomeCategory = await create("income", "Personal projects");
  const expenseInput = { category: expenseCategory.id, payerId: "dad", paidOn: "2026-11-18", currency: "LBP", amount: "900000", rate: "90000", note: "Expense draft", billingFrom: "2026-10", billingThrough: "2026-11" };
  const incomeInput = { category: incomeCategory.id, currency: "USD", amount: "50.25", receivedOn: "2026-11-18", note: "Income draft" };
  const expenseResponse = await request("expenses", { member: "mom", method: "POST", body: expenseInput });
  const incomeResponse = await request("income", { member: "mom", method: "POST", body: incomeInput });
  assert.equal(expenseResponse.status, 201);
  assert.equal(incomeResponse.status, 201);
  const expense = await expenseResponse.json() as Expense;
  const income = await incomeResponse.json() as Income;
  const expenseCorrectionCategory = await create("expense", "Corrected projects");
  const incomeCorrectionCategory = await create("income", "Corrected projects");
  assert.equal((await request(`expenses/${expense.id}`, { member: "mom", method: "PATCH", body: { ...expenseInput, category: expenseCorrectionCategory.id, revision: 0 } })).status, 200);
  assert.equal((await request(`income/${income.id}`, { member: "mom", method: "PATCH", body: { ...incomeInput, category: incomeCorrectionCategory.id, revision: 0 } })).status, 200);
  const expenseDetail = await (await request(`expenses/${expense.id}`, { member: "viewer" })).json() as ExpenseDetails;
  const incomeDetail = await (await request(`income/${income.id}`, { member: "viewer" })).json() as IncomeDetails;
  assert.equal(expenseDetail.category, expenseCorrectionCategory.id);
  assert.deepEqual(expenseDetail.payment, expense.payment);
  assert.deepEqual(expenseDetail.billingMonths, expense.billingMonths);
  assert.equal(expenseDetail.note, expenseInput.note);
  assert.deepEqual(expenseDetail.corrections[0].previousValues, { category: expenseCategory.id });
  assert.equal(incomeDetail.category, incomeCorrectionCategory.id);
  assert.equal(incomeDetail.originalAmount, income.originalAmount);
  assert.equal(incomeDetail.currency, income.currency);
  assert.equal(incomeDetail.receivedOn, income.receivedOn);
  assert.equal(incomeDetail.note, incomeInput.note);
  assert.deepEqual(incomeDetail.corrections[0].previousValues, { category: incomeCategory.id });
  const summary = await (await request("transactions?month=2026-11", { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(summary.summary.netCashFlow, "40.25");
  // Simulate a role change after an Owner opened a creation form, through the test fixture.
  await db.prepare("UPDATE household_members SET workspace_role = 'editor' WHERE id = 'mom'").run();
  const blocked = await request("categories", { member: "mom", method: "POST", body: { type: "expense", nameEn: "Disallowed", icon: "Shapes", color: "cat-1" } });
  assert.equal(blocked.status, 403);
  const catalog = await (await request("categories", { member: "dad" })).json() as CategoryCatalog;
  assert.equal(catalog.categories.filter(category => category.nameEn === "Personal projects").length, 2);
  assert.equal(catalog.categories.some(category => category.nameEn === "Disallowed"), false);
  assert.equal((await request("expenses", { member: "dad", method: "POST", body: { ...expenseInput, category: expenseCorrectionCategory.id } })).status, 201);
  assert.equal((await request("income", { member: "dad", method: "POST", body: { ...incomeInput, category: incomeCorrectionCategory.id } })).status, 201);
});

test("Category creation validates effective names atomically and isolates each Workspace", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const input = { type: "expense", nameEn: "Pet care", nameAr: "الحيوانات", icon: "PawPrint", color: "cat-1" };
  for (const invalid of [
    { nameEn: " ", nameAr: null }, { nameEn: 7 }, { icon: "invalid" }, { color: "red" }, { type: "transfer" }, { workspaceId: "other-workspace" },
  ]) assert.equal((await request("categories", { member: "mom", method: "POST", body: { ...input, ...invalid } })).status, 400);
  for (const duplicate of [{ nameEn: " GROCERIES ", nameAr: null }, { nameEn: null, nameAr: "مشتريات البقالة" }]) {
    assert.equal((await request("categories", { member: "mom", method: "POST", body: { ...input, ...duplicate } })).status, 409);
  }
  const first = { ...input, nameEn: "École", nameAr: null };
  const responses = await Promise.all([first, { ...first, nameEn: "éCOLE" }].map(body => request("categories", { member: "mom", method: "POST", body })));
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
  assert.equal((await request("categories", { member: "mom", method: "POST", body: first })).status, 409);
  const arabic = await request("categories", { member: "mom", method: "POST", body: { ...input, nameEn: null } });
  assert.equal(arabic.status, 201);
  const localCategory = await arabic.json() as import("../shared/categories.ts").CatalogCategory;
  assert.equal(localCategory.nameEn, null);
  assert.equal(localCategory.nameAr, "الحيوانات");
  assert.equal((await request("categories", { member: "mom", method: "POST", body: input })).status, 409);

  const token = "ad".repeat(32);
  await addPilotInvitation(db, token, "pilot@example.test");
  const accepted = await request("pilot-invitations/accept", { member: "pilot", method: "POST", body: { token } });
  assert.equal(accepted.status, 200);
  const pilot = await accepted.json() as Session;
  assert.ok(pilot.parent);
  const foreign = await request("categories", { member: "pilot", method: "POST", body: { ...input, nameEn: null } });
  assert.equal(foreign.status, 201);
  const foreignCategory = await foreign.json() as import("../shared/categories.ts").CatalogCategory;
  assert.notEqual(foreignCategory.id, localCategory.id);
  const expense = { category: localCategory.id, payerId: pilot.parent.id, paidOn: "2026-11-18", currency: "USD", amount: "12" };
  assert.equal((await request("expenses", { member: "pilot", method: "POST", body: expense })).status, 400);
  assert.equal((await request("expenses", { member: "mom", method: "POST", body: { ...expense, payerId: "mom", category: foreignCategory.id } })).status, 400);
  assert.equal((await request("expenses", { member: "mom", method: "POST", body: { ...expense, payerId: "mom", category: "income-salary" } })).status, 400);
  assert.equal((await request(`transactions?category=${foreignCategory.id}`, { member: "mom" })).status, 400);
  assert.equal((await request(`expenses/history?category=${foreignCategory.id}`, { member: "mom" })).status, 400);
  const catalog = await (await request("categories", { member: "mom" })).json() as import("../shared/categories.ts").CategoryCatalog;
  assert.equal(catalog.categories.some(category => category.id === foreignCategory.id), false);
  assert.equal((await request("members/dad", { member: "mom", method: "DELETE", body: {} })).status, 200);
  assert.equal((await request("categories", { member: "dad", method: "POST", body: input })).status, 403);
});

test("the Owner can create Income Categories independently of Expense Categories", async t => {
  const request = localRequests(await testHousehold(t));
  const input = { type: "income", nameEn: "  Groceries  ", nameAr: null, icon: "Wallet", color: "cat-8" };
  for (const member of ["dad", "viewer"]) {
    assert.equal((await request("categories", { member, method: "POST", body: input })).status, 403);
  }
  const responses = await Promise.all([input, { ...input, nameEn: "groceries" }].map(body => request("categories", { member: "mom", method: "POST", body })));
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
  const created = await responses.find(response => response.status === 201)!.json() as import("../shared/categories.ts").CatalogCategory;
  assert.equal(created.type, "income");
  assert.equal(created.nameEn?.toLowerCase(), "groceries");
  assert.equal(created.nameAr, null);
  assert.equal(created.icon, "Wallet");
  assert.equal(created.color, "cat-8");
  const catalog = await (await request("categories", { member: "viewer" })).json() as import("../shared/categories.ts").CategoryCatalog;
  assert.deepEqual(catalog.categories.find(category => category.id === created.id), created);
  assert.equal(catalog.categories.find(category => category.id === "groceries")?.type, "expense");
});

test("custom Income migration preserves records, previous Category references and financial totals", async t => {
  const db = await testHousehold(t, { migrateBefore: customIncomeMigration });
  const request = localRequests(db);
  const input = { category: "income-salary", currency: "USD", amount: "25.75", receivedOn: "2026-11-18", note: "Work" };
  const incomeId = crypto.randomUUID();
  await db.batch([
    db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, note, created_at, rate, revision, category)
      VALUES (?, 'demo-household', 'dad', '900000', 'LBP', '2026-11-18', 'Work', '2026-11-18T12:00:00Z', '90000', 1, 'income-freelance')`).bind(incomeId),
    db.prepare(`INSERT INTO income_corrections (id, income_id, revision, corrected_by, corrected_at, previous_values)
      VALUES (?, ?, 1, 'mom', '2026-11-18T14:00:00Z', ?)`).bind(crypto.randomUUID(), incomeId,
        JSON.stringify({ category: input.category, original: { originalAmount: input.amount, currency: input.currency }, rate: null })),
  ]);
  const legacyId = crypto.randomUUID();
  await db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, created_at)
    VALUES (?, 'demo-household', 'mom', '50', 'USD', '2026-11-15', '2026-11-15T12:00:00Z')`).bind(legacyId).run();
  const before = await financialSourceSnapshot(db);
  await applyMigrationsFrom(db, customIncomeMigration);
  assert.deepEqual(await financialSourceSnapshot(db), before);
  const [income, legacy, history] = await readWorkspaceViews(request, [`income/${incomeId}`, `income/${legacyId}`, "transactions?month=2026-11"]);
  assert.equal((income as IncomeDetails).corrections[0].previousValues.category, "income-salary");
  assert.equal((legacy as Income).category, "income-uncategorized");
  assert.equal((history as TransactionHistoryPage).summary.received.convertedTotal, "60.00");
  const created = await request("categories", { member: "mom", method: "POST", body: { type: "income", nameEn: "Consulting", icon: "Laptop", color: "cat-8" } });
  assert.equal(created.status, 201);
  const category = await created.json() as import("../shared/categories.ts").CatalogCategory;
  const custom = await request("income", { member: "dad", method: "POST", body: { ...input, category: category.id } });
  assert.equal(custom.status, 201);
  assert.equal((await custom.json() as Income).category, category.id);
});

test("members record, correct and find custom Income with exact complete matching totals", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  async function createCategory(body: unknown, member = "mom") {
    const response = await request("categories", { member, method: "POST", body });
    assert.equal(response.status, 201);
    return await response.json() as CatalogCategory;
  }
  const categoryInput = { type: "income", nameEn: "Consulting", nameAr: "", icon: "Laptop", color: "cat-8" };
  const consulting = await createCategory(categoryInput);
  const expenses = await createCategory({ ...categoryInput, type: "expense" });
  const arabic = await createCategory({ ...categoryInput, nameEn: null, nameAr: "دخل إضافي" });
  const bilingual = await createCategory({ ...categoryInput, nameEn: "Royalties", nameAr: "عوائد" });
  assert.deepEqual([catalogCategoryName(consulting, "ar"), catalogCategoryName(arabic, "en"), catalogCategoryName(bilingual, "ar")], ["Consulting", "دخل إضافي", "عوائد"]);
  for (const body of [{ ...categoryInput, nameEn: "", nameAr: " " }, { ...categoryInput, icon: "invalid" }, { ...categoryInput, color: "red" }]) {
    assert.equal((await request("categories", { member: "mom", method: "POST", body })).status, 400);
  }
  assert.equal((await request("categories", { member: "mom", method: "POST", body: { ...categoryInput, nameEn: " CONSULTING " } })).status, 409);
  assert.equal((await request("categories", { member: "mom", method: "POST", body: { ...categoryInput, nameEn: "", nameAr: "دخل إضافي" } })).status, 409);
  const input = { category: consulting.id, currency: "USD", amount: "12.50", receivedOn: "2026-11-18", note: "Consulting work" };
  const created = await request("income", { member: "dad", method: "POST", body: input });
  assert.equal(created.status, 201);
  const usd = await created.json() as Income;
  const lbp = await request("income", { member: "mom", method: "POST", body: { ...input, amount: "900000", currency: "LBP", rate: "90000" } });
  assert.equal(lbp.status, 201);
  const lbpIncome = await lbp.json() as Income;
  assert.equal(lbpIncome.usdEquivalent, "10.00");
  const expense = { category: expenses.id, payerId: "dad", paidOn: input.receivedOn, currency: "USD", amount: "5", note: input.note };
  assert.equal((await request("expenses", { member: "dad", method: "POST", body: expense })).status, 201);
  assert.equal((await request("income", { member: "viewer", method: "POST", body: input })).status, 403);
  for (const category of [expenses.id, "income-uncategorized", "unknown"]) {
    assert.equal((await request("income", { member: "mom", method: "POST", body: { ...input, category } })).status, 400);
    assert.equal((await request(`income/${usd.id}`, { member: "mom", method: "PATCH", body: { ...input, category, revision: 0 } })).status, 400);
  }
  assert.equal((await request("expenses", { member: "mom", method: "POST", body: { ...expense, category: consulting.id } })).status, 400);
  const token = "af".repeat(32);
  await addPilotInvitation(db, token, "pilot@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot", method: "POST", body: { token } })).status, 200);
  const foreign = await createCategory(categoryInput, "pilot");
  assert.equal((await request("income", { member: "pilot", method: "POST", body: input })).status, 400);
  assert.equal((await request("income", { member: "mom", method: "POST", body: { ...input, category: foreign.id } })).status, 400);
  assert.equal((await request(`income/${usd.id}`, { member: "mom", method: "PATCH", body: { ...input, category: foreign.id, revision: 0 } })).status, 400);
  assert.equal((await request(`transactions?category=${foreign.id}`, { member: "mom" })).status, 400);

  async function catalog() {
    return (await (await request("categories", { member: "mom" })).json() as CategoryCatalog).categories;
  }
  assert.equal((await catalog()).find(category => category.id === consulting.id)?.associationCount, 2);
  const correction = { ...input, category: arabic.id, revision: 0 };
  assert.equal((await request(`income/${usd.id}`, { member: "viewer", method: "PATCH", body: correction })).status, 403);
  assert.equal((await request(`income/${usd.id}`, { member: "mom", method: "PATCH", body: correction })).status, 200);
  const detail = await (await request(`income/${usd.id}`, { member: "viewer" })).json() as IncomeDetails;
  assert.equal(detail.category, arabic.id);
  assert.equal(detail.recorder.id, "dad");
  assert.equal(detail.originalAmount, "12.5");
  assert.equal(detail.corrections[0].correctedBy.id, "mom");
  assert.deepEqual(detail.corrections[0].previousValues, { category: consulting.id });
  assert.equal((await request(`income/${usd.id}`, { member: "mom", method: "PATCH", body: correction })).status, 409);
  assert.equal((await catalog()).find(category => category.id === consulting.id)?.associationCount, 1);
  assert.equal((await catalog()).find(category => category.id === arabic.id)?.associationCount, 1);
  assert.equal((await request(`income/${usd.id}`, { member: "dad", method: "DELETE", body: { revision: 1 } })).status, 200);
  assert.equal((await catalog()).find(category => category.id === arabic.id)?.associationCount, 0);
  const lbpCorrection = { ...input, amount: "900000", currency: "LBP", rate: "90000", category: bilingual.id, revision: 0 };
  assert.equal((await request(`income/${lbpIncome.id}`, { member: "dad", method: "PATCH", body: lbpCorrection })).status, 200);
  const lbpDetail = await (await request(`income/${lbpIncome.id}`, { member: "viewer" })).json() as IncomeDetails;
  assert.equal(lbpDetail.recorder.id, "mom");
  assert.equal(lbpDetail.corrections[0].correctedBy.id, "dad");
  assert.deepEqual(lbpDetail.corrections[0].previousValues, { category: consulting.id });
  assert.equal((await request(`income/${lbpIncome.id}`, { member: "dad", method: "PATCH", body: { ...lbpCorrection, category: consulting.id, revision: 1 } })).status, 200);

  // Populate more than one page, with exact mixed-currency totals, through the request boundary.
  for (let index = 0; index < 26; index++) {
    const recorded = await request("income", { member: "mom", method: "POST", body: { ...input, amount: "0.25" } });
    assert.equal(recorded.status, 201);
  }
  const path = `transactions?category=${consulting.id}&month=2026-11&note=Consulting&recorder=mom&status=active`;
  const page = await (await request(path, { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(page.transactions.length, 25);
  assert.ok(page.transactions.every(transaction => transaction.type === "income" && transaction.category === consulting.id));
  assert.deepEqual(page.summary, { matchCount: 27, received: { convertedTotal: "16.50", originalTotals: { USD: "6.50", LBP: "900000" } }, spent: { convertedTotal: "0.00", originalTotals: { USD: "0.00", LBP: "0" } }, netCashFlow: "16.50" });
  assert.ok(page.nextCursor);
  const next = await (await request(`${path}&after=${encodeURIComponent(page.nextCursor)}`, { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(next.transactions.length, 2);
  assert.deepEqual(next.summary, page.summary);
  assert.equal(next.nextCursor, null);
  assert.deepEqual((await (await request(`${path}&type=income`, { member: "viewer" })).json() as TransactionHistoryPage).summary, page.summary);
  assert.equal((await (await request(`${path}&type=expense`, { member: "viewer" })).json() as TransactionHistoryPage).summary.matchCount, 0);
  assert.equal((await (await request(`transactions?category=${expenses.id}`, { member: "viewer" })).json() as TransactionHistoryPage).summary.netCashFlow, "-5.00");
  assert.equal((await (await request("transactions?month=2026-11", { member: "viewer" })).json() as TransactionHistoryPage).summary.netCashFlow, "11.50");
  await db.prepare("UPDATE workspace_categories SET archived = 1 WHERE workspace_id = 'demo-household' AND id = ?").bind(consulting.id).run();
  assert.equal((await request("income", { member: "dad", method: "POST", body: input })).status, 400);
  const activeIncome = await request("income", { member: "dad", method: "POST", body: { ...input, category: bilingual.id } });
  assert.equal(activeIncome.status, 201);
  const activeEntry = await activeIncome.json() as Income;
  assert.equal((await request(`income/${activeEntry.id}`, { member: "dad", method: "PATCH", body: { ...input, revision: 0 } })).status, 400);
  assert.equal((await request("categories", { member: "mom", method: "POST", body: categoryInput })).status, 409);
  assert.deepEqual((await (await request(path, { member: "viewer" })).json() as TransactionHistoryPage).summary, page.summary);
  assert.equal((await request("members/dad", { member: "mom", method: "PATCH", body: { role: "viewer" } })).status, 200);
  assert.equal((await request("income", { member: "dad", method: "POST", body: { ...input, category: bilingual.id } })).status, 403);
});

test("Category Catalog migration preserves existing financial records, Corrections and classifications", async t => {
  const db = await testHousehold(t, { migrateBefore: "db/migrations/0012-category-catalog.sql" });
  const request = localRequests(db);
  const expenseId = crypto.randomUUID();
  const voidedId = crypto.randomUUID();
  // Seed records in the old schema before testing the current read contract and migration.
  await db.batch([
    db.prepare(`INSERT INTO expenses (id, household_id, category, recorder_id, billing_from, billing_through, created_at, revision)
      VALUES (?, 'demo-household', 'water', 'mom', '2026-09', '2026-10', '2026-11-18T12:00:00Z', 1),
        (?, 'demo-household', 'groceries', 'dad', NULL, NULL, '2026-11-18T13:00:00Z', 0)`).bind(expenseId, voidedId),
    db.prepare(`INSERT INTO payments (id, expense_id, payer_id, paid_on, original_amount, currency, rate)
      VALUES (?, ?, 'dad', '2026-11-18', '900000', 'LBP', '90000'), (?, ?, 'dad', '2026-11-18', '17', 'USD', NULL)`)
      .bind(crypto.randomUUID(), expenseId, crypto.randomUUID(), voidedId),
    db.prepare(`INSERT INTO expense_corrections (id, expense_id, revision, corrected_by, corrected_at, previous_values)
      VALUES (?, ?, 1, 'dad', '2026-11-18T14:00:00Z', ?)`).bind(crypto.randomUUID(), expenseId, JSON.stringify({ category: "electricity" })),
  ]);
  await seedLegacyVoid(db, voidedId, "Duplicate");
  const incomeId = crypto.randomUUID();
  await db.batch([
    db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, created_at, rate, revision, category)
      VALUES (?, 'demo-household', 'dad', '900000', 'LBP', '2026-11-18', '2026-11-18T12:00:00Z', '90000', 1, 'income-freelance')`).bind(incomeId),
    db.prepare(`INSERT INTO income_corrections (id, income_id, revision, corrected_by, corrected_at, previous_values)
      VALUES (?, ?, 1, 'mom', '2026-11-18T14:00:00Z', ?)`).bind(crypto.randomUUID(), incomeId, JSON.stringify({ category: "income-salary", original: { originalAmount: "1250", currency: "USD" }, rate: null })),
  ]);
  const legacyIncomeId = crypto.randomUUID();
  await db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, created_at)
    VALUES (?, 'demo-household', 'mom', '50', 'USD', '2026-11-15', '2026-11-15T12:00:00Z')`).bind(legacyIncomeId).run();
  const before = await financialSourceSnapshot(db);
  await applyMigrationsFrom(db, "db/migrations/0012-category-catalog.sql");
  assert.deepEqual(await financialSourceSnapshot(db), before);
  const [expense, voided, income, legacyIncome, , history] = await readWorkspaceViews(request,
    [`expenses/${expenseId}`, `expenses/${voidedId}`, `income/${incomeId}`, `income/${legacyIncomeId}`, "expenses?month=2026-11", "transactions?month=2026-11"]);
  assert.equal((expense as ExpenseDetails).corrections[0].previousValues.category, "electricity");
  assert.equal((voided as Expense).voided?.reason, "Duplicate");
  assert.equal((income as IncomeDetails).corrections[0].previousValues.category, "income-salary");
  assert.equal((legacyIncome as Income).originalAmount, "50");
  assert.equal((history as TransactionHistoryPage).summary.netCashFlow, "50.00");
  const response = await request("categories", { member: "mom" });
  assert.equal(response.status, 200);
  const { categories } = await response.json() as { categories: Array<{ id: string; associationCount: number }> };
  assert.equal(categories.length, 24);
  assert.equal(categories.find(category => category.id === "water")?.associationCount, 1);
  assert.equal(categories.find(category => category.id === "electricity")?.associationCount, 0);
  assert.equal(categories.find(category => category.id === "groceries")?.associationCount, 1);
  assert.equal(categories.find(category => category.id === "income-freelance")?.associationCount, 1);
  assert.equal(categories.find(category => category.id === "income-uncategorized"), undefined);
});

test("Workspace creation during the Category Catalog rollout receives the complete catalog", async t => {
  const db = await testHousehold(t, { migrateBefore: "db/migrations/0013-seed-new-workspace-catalog.sql" });
  const request = localRequests(db);
  const token = "ac".repeat(32);
  await addPilotInvitation(db, token, "pilot@example.test");
  const accepted = await request("pilot-invitations/accept", { member: "pilot", method: "POST", body: { token } });
  assert.equal(accepted.status, 200);
  const migrations = (await readdir(new URL("../db/migrations/", import.meta.url))).filter(file => file.endsWith(".sql") && file >= "0013-seed-new-workspace-catalog.sql").sort();
  for (const file of migrations) await applySqlFile(db, `db/migrations/${file}`);
  const catalog = await request("categories", { member: "pilot" });
  assert.equal(catalog.status, 200);
  const seeded = await catalog.json() as { categories: unknown[] };
  assert.equal(seeded.categories.length, 24);
  await applySqlFile(db, "db/migrations/0014-recover-unseeded-workspace-catalogs.sql");
  assert.deepEqual(await (await request("categories", { member: "pilot" })).json(), seeded);
});

test("a Pilot Invitation opens one private Workspace where its Owner can record an Expense", async t => {
  const db = await testHousehold(t);
  const token = "ab".repeat(32);
  const request = localRequests(db);
  const signIn = await request("local/sign-in", { method: "POST", body: { parentId: "pilot" } });
  assert.equal(signIn.status, 200);
  assert.match(signIn.headers.get("Set-Cookie") ?? "", /^masroufna-local=pilot;/);
  assert.equal((await request("expenses?month=2026-11", { member: "pilot" })).status, 403);

  await addPilotInvitation(db, token, "pilot@example.test");
  const accept = () => request("pilot-invitations/accept", { member: "pilot", method: "POST", body: { token } });
  const response = await accept();
  assert.equal(response.status, 200);
  const session = await response.json() as Session;
  assert.ok(session.parent);
  assert.equal(session.role, "owner");
  assert.notEqual(session.workspaceId, "demo-household");
  assert.deepEqual(session.parents, [session.parent]);
  assert.deepEqual(await (await accept()).json(), session);

  const stored = await request("expenses", { member: "pilot", method: "POST", body: {
    category: "groceries", payerId: session.parent.id, paidOn: "2026-11-18", currency: "USD", amount: "12",
  } });
  assert.equal(stored.status, 201);
  const expense = await stored.json() as Expense;
  const review = await request("expenses?month=2026-11", { member: "pilot" });
  assert.equal((await review.json() as MonthReview).convertedTotal, "12.00");
  assert.equal((await request(`expenses/${expense.id}`, { member: "mom" })).status, 404);
  assert.equal((await request("income", { member: "pilot", method: "POST", body: {
    category: "income-salary", currency: "USD", amount: "50", receivedOn: "2026-11-18",
  } })).status, 201);
  const ownCatalog = await request("categories", { member: "pilot" });
  assert.equal(ownCatalog.status, 200);
  const { categories } = await ownCatalog.json() as { categories: Array<{ id: string; associationCount: number }> };
  assert.equal(categories.length, 24);
  assert.equal(categories.find(category => category.id === "groceries")?.associationCount, 1);
  assert.equal(categories.find(category => category.id === "income-salary")?.associationCount, 1);
  const otherCatalog = await request(`categories?workspaceId=${session.workspaceId}`, { member: "mom" });
  assert.equal(otherCatalog.status, 200);
  assert.equal((await otherCatalog.json() as { categories: Array<{ associationCount: number }> }).categories.every(category => category.associationCount === 0), true);
});

async function addPilotInvitation(db: D1Database, token: string, email: string, expiresAt = Date.now() + 60_000) {
  const { createHash } = await import("node:crypto");
  const id = crypto.randomUUID();
  await db.prepare(`INSERT INTO pilot_invitations (id, token_hash, invited_identity, expires_at) VALUES (?, ?, ?, ?)`)
    .bind(id, createHash("sha256").update(token).digest("hex"), `access:${email}`, expiresAt).run();
  return id;
}

test("the existing demo parents open the same Workspace with explicit roles", async t => {
  const request = localRequests(await testHousehold(t));
  for (const [id, role] of [["mom", "owner"], ["dad", "editor"]]) {
    const response = await request("local/sign-in", { method: "POST", body: { parentId: id } });
    assert.equal(response.status, 200);
    const session = await response.json() as Session;
    assert.ok(session.parent);
    assert.equal(session.role, role);
    assert.equal(session.workspaceId, "demo-household");
  }
});

test("a Viewer can review Expenses and Corrections, while only the Owner and Editor can manage them", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const session = await request("local/sign-in", { method: "POST", body: { parentId: "viewer" } });
  assert.equal(session.status, 200);
  const viewer = await session.json() as Session;
  assert.ok(viewer.parent);
  assert.equal(viewer.role, "viewer");
  assert.equal(viewer.audioTranscription, undefined);

  const input = { category: "groceries", payerId: "viewer", paidOn: "2026-11-18", currency: "USD", amount: "20" };
  const created = await request("expenses", { member: "mom", method: "POST", body: input });
  assert.equal(created.status, 201);
  const expense = await created.json() as Expense;
  assert.equal(expense.payment.payer.id, "viewer");
  const detail = `expenses/${expense.id}`;
  const correction = await request(detail, { member: "dad", method: "PATCH", body: { ...input, revision: 0, amount: "25" } });
  assert.equal(correction.status, 200);

  const read = await request(detail, { member: "viewer" });
  assert.equal(read.status, 200);
  const details = await read.json() as ExpenseDetails;
  assert.equal(details.corrections[0].correctedBy.id, "dad");
  assert.equal(details.corrections[0].previousValues.original?.amount, "20");
  const month = await request("expenses?month=2026-11", { member: "viewer" });
  assert.equal(month.status, 200);
  assert.equal((await month.json() as MonthReview).convertedTotal, "25.00");
  const history = await request("expenses/history?recorder=mom", { member: "viewer" });
  assert.equal(history.status, 200);
  assert.deepEqual((await history.json() as ExpenseHistoryPage).expenses.map(entry => entry.id), [expense.id]);

  for (const [path, method, body] of [
    ["expenses", "POST", input], [detail, "PATCH", { ...input, revision: 1 }],
    [detail, "DELETE", { revision: 1 }], ["expenses/transcription", "POST", {}],
  ] as const) {
    const denied = await request(path, { member: "viewer", method, body });
    assert.equal(denied.status, 403, `${method} ${path}`);
    assert.deepEqual(await denied.json(), { error: "forbidden" });
  }
  const deleted = await request(detail, { member: "mom", method: "DELETE", body: { revision: 1 } });
  assert.equal(deleted.status, 200);
  assert.equal((await request(detail, { member: "viewer" })).status, 404);
});

test("the Workspace upgrade preserves legacy Expenses, Payments, Corrections, Voids and totals", async t => {
  const db = await testHousehold(t, { legacy: true });
  const usdId = "00000000-0000-4000-8000-000000000001";
  const lbpId = "00000000-0000-4000-8000-000000000002";
  const voidedId = "00000000-0000-4000-8000-000000000003";
  await db.batch([
    db.prepare(`INSERT INTO household_members (id, household_id, identity_id, role, name, name_ar, active) VALUES
      ('mom', 'demo-household', 'local-mom', 'parent', 'Original Mom', 'ماما', 1),
      ('dad', 'demo-household', 'local-dad', 'parent', 'Original Dad', 'بابا', 1),
      ('child', 'demo-household', 'local-child', 'child', 'Original Child', 'طفل', 1),
      ('former', 'demo-household', 'local-former', 'parent', 'Former Parent', 'عضو سابق', 0)`),
    db.prepare(`INSERT INTO expenses (id, household_id, category, recorder_id, created_at, revision) VALUES
      (?, 'demo-household', 'groceries', 'mom', '2026-11-17T12:00:00Z', 1),
      (?, 'demo-household', 'electricity', 'former', '2026-11-18T12:00:00Z', 0),
      (?, 'demo-household', 'electricity', 'dad', '2026-11-19T12:00:00Z', 0)`).bind(usdId, lbpId, voidedId),
    db.prepare(`INSERT INTO payments (id, expense_id, payer_id, paid_on, original_amount, currency, rate) VALUES
      ('original-usd', ?, 'dad', '2026-11-17', '20', 'USD', NULL),
      ('original-lbp', ?, 'child', '2026-11-18', '895000', 'LBP', '89500'),
      ('original-void', ?, 'mom', '2026-11-19', '895000', 'LBP', '89500')`).bind(usdId, lbpId, voidedId),
    db.prepare(`INSERT INTO expense_corrections (id, expense_id, revision, corrected_by, corrected_at, previous_values)
      VALUES ('original-correction', ?, 1, 'dad', '2026-11-17T13:00:00Z', ?)`).bind(usdId,
      JSON.stringify({ payer: { id: "former", name: "Earlier Name", nameAr: "اسم سابق" }, original: { amount: "22", currency: "USD" } })),
  ]);
  await seedLegacyVoid(db, voidedId, "Duplicate before the upgrade");
  await applySqlFile(db, workspaceMigration);
  await applySqlFile(db, pilotMigration);
  await applySqlFile(db, workspaceInvitationMigration);
  await applyMigrationsFrom(db, "db/migrations/0008-income.sql");

  const request = localRequests(db);
  const month = await request("expenses?month=2026-11", { member: "mom" });
  assert.equal(month.status, 200);
  const review = await month.json() as MonthReview;
  assert.equal(review.convertedTotal, "30.00");
  assert.deepEqual(review.originalTotals, { USD: "20.00", LBP: "895000" });
  assert.deepEqual(review.expenses.map(entry => entry.id), [lbpId, usdId]);
  assert.deepEqual(review.voidedExpenses.map(entry => entry.id), [voidedId]);
  assert.equal(review.voidedExpenses[0].payment.id, "original-void");
  assert.equal(review.voidedExpenses[0].voided?.reason, "Duplicate before the upgrade");
  assert.equal(review.expenses[0].recorder.name, "Former Parent");
  assert.equal(review.expenses[0].payment.id, "original-lbp");
  assert.equal(review.expenses[0].payment.payer.name, "Original Child");
  assert.equal(review.expenses[0].payment.rate, "89500");

  const details = await request(`expenses/${usdId}`, { member: "dad" });
  assert.equal(details.status, 200);
  const usd = await details.json() as ExpenseDetails;
  assert.equal(usd.payment.id, "original-usd");
  assert.equal(usd.recorder.name, "Original Mom");
  assert.equal(usd.payment.payer.name, "Original Dad");
  assert.equal(usd.corrections[0].id, "original-correction");
  assert.equal(usd.corrections[0].correctedBy.name, "Original Dad");
  assert.equal(usd.corrections[0].previousValues.payer?.name, "Earlier Name");
  const history = await request("expenses/history?month=2026-11", { member: "dad" });
  assert.equal(history.status, 200);
  const page = await history.json() as ExpenseHistoryPage;
  assert.deepEqual(page.summary, { matchCount: 3, convertedTotal: "30.00", originalTotals: { USD: "20.00", LBP: "895000" } });
  assert.ok(page.recorders.some(recorder => recorder.id === "former"));
  const corrected = await request(`expenses/${lbpId}`, { member: "dad", method: "PATCH", body: {
    revision: 0, category: "electricity", payerId: "child", paidOn: "2026-11-18", currency: "LBP", amount: "895000", rate: "89500", note: "Historical Payer preserved",
  } });
  assert.equal(corrected.status, 200);
  assert.equal((await corrected.json() as Expense).payment.payer.id, "child");
});

test("a parent can look up the other parent's USD groceries without a receipt", async t => {
  const db = await testHousehold(t);
  const recorded = await householdExpenses(db, "local-mom").record({
    category: "groceries", payerId: "dad", paidOn: "2026-11-18", currency: "USD", amount: "20.00",
  });
  const found = await householdExpenses(db, "local-dad").lookup(recorded.id);
  assert.equal(found.category, "groceries");
  assert.equal(found.payment.currency, "USD");
  assert.equal(found.payment.originalAmount, "20");
  assert.equal(found.payment.usdEquivalent, "20.00");
  assert.equal(found.payment.payer.id, "dad");
  assert.equal(found.recorder.id, "mom");
  assert.equal(found.billingMonths, null);
  assert.equal(found.note, null);
});

test("transcription sends only valid clips from a signed-in parent to the speech provider", async t => {
  const db = await testHousehold(t);
  const origin = "http://localhost:5173";
  const clip = new Uint8Array([1, 2, 3]);
  const env = { DB: db, ASSETS: {} as Fetcher, OPENAI_API_KEY: "test-transcription-key" };
  const originalFetch = globalThis.fetch;
  let speechRequests = 0;
  const text = "دفعت مليون ونص ليرة عالبنزين";
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input !== "string" || !input.startsWith("https://api.openai.com/")) return originalFetch(input, init);
    speechRequests++;
    assert.equal(input, "https://api.openai.com/v1/audio/transcriptions");
    assert.equal(init?.method, "POST");
    const form = init?.body;
    assert.ok(form instanceof FormData);
    assert.equal(form.get("model"), "gpt-transcribe");
    assert.deepEqual(form.getAll("languages[]"), ["ar", "en"]);
    const file = form.get("file");
    assert.ok(file instanceof Blob);
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()), clip);
    return Response.json({ text });
  });
  const post = (headers: HeadersInit, body: BodyInit = clip) => localWorker.fetch(new Request(`${origin}/api/expenses/transcription`, {
    method: "POST", headers, body,
  }), env);
  const headers = { Origin: origin, "Content-Type": "audio/webm", Cookie: "masroufna-local=mom" };

  assert.equal((await post({ ...headers, Cookie: "" })).status, 401);
  assert.equal((await post({ ...headers, Origin: "https://example.test" })).status, 403);
  assert.equal((await post({ ...headers, "Content-Type": "text/plain" })).status, 415);
  assert.equal((await post(headers, new Uint8Array(1024 * 1024 + 1))).status, 413);
  const session = await localWorker.fetch(new Request(`${origin}/api/session`, { headers }), env);
  assert.equal((await session.json() as Session).audioTranscription, true);
  const response = await post(headers);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { transcript: text });
  assert.equal(speechRequests, 1);
  assert.deepEqual((await householdExpenses(db, "local-mom").history()).expenses, []);
});

test("shared Transaction history represents Income and Expense Payments once with complete financial totals", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-01T10:00:00Z") });
  const incomeResponse = await request("income", { member: "mom", method: "POST", body: {
    category: "income-salary", amount: "100", currency: "USD", receivedOn: "2026-11-30", note: "Salary",
  } });
  assert.equal(incomeResponse.status, 201);
  const income = await incomeResponse.json() as Income;
  const expenses = householdExpenses(db, "local-dad");
  const expense = await expenses.record({ category: "electricity", payerId: "mom", amount: "900000", currency: "LBP", rate: "90000", paidOn: "2026-11-29", note: "EDL" });
  const voided = await expenses.record({ category: "other", payerId: "dad", amount: "150", currency: "USD", paidOn: "2026-11-28" });
  await seedLegacyVoid(db, voided.id, "Duplicate");

  const response = await request("transactions", { member: "viewer" });
  assert.equal(response.status, 200);
  const page = await response.json() as TransactionHistoryPage;
  assert.deepEqual(page.transactions, [
    { id: `income:${income.id}`, type: "income", effectiveDate: "2026-11-30", createdAt: "2026-12-01T10:00:00.000Z", revision: 0, category: "income-salary", note: "Salary",
      recorder: income.recorder, originalAmount: "100", currency: "USD", rate: null, usdEquivalent: "100.00", voided: null, source: income },
    { id: `expense:${expense.id}`, type: "expense", effectiveDate: "2026-11-29", createdAt: "2026-12-01T10:00:00.000Z", revision: 0, category: "electricity", note: "EDL",
      recorder: expense.recorder, originalAmount: "900000", currency: "LBP", rate: "90000", usdEquivalent: "10.00", voided: null, source: expense },
    { id: `expense:${voided.id}`, type: "expense", effectiveDate: "2026-11-28", createdAt: "2026-12-01T10:00:00.000Z", revision: 0, category: "other", note: null,
      recorder: voided.recorder, originalAmount: "150", currency: "USD", rate: null, usdEquivalent: "150.00",
      voided: { voidedBy: voided.recorder, voidedAt: "2026-12-01T12:00:00.000Z", reason: "Duplicate" },
      source: { ...voided, voided: { voidedBy: voided.recorder, voidedAt: "2026-12-01T12:00:00.000Z", reason: "Duplicate" } } },
  ]);
  assert.deepEqual(page.summary, {
    matchCount: 3,
    received: { convertedTotal: "100.00", originalTotals: { USD: "100.00", LBP: "0" } },
    spent: { convertedTotal: "10.00", originalTotals: { USD: "0.00", LBP: "900000" } },
    netCashFlow: "90.00",
  });
  assert.deepEqual(page.months, ["2026-11"]);
  assert.deepEqual(page.recorders.map(recorder => recorder.id), ["dad", "mom"]);
  assert.equal(page.nextCursor, null);
});

test("mixed Transaction history combines filters, stable ordering, pagination and complete matching totals", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-01T10:00:00Z") });
  const note = "Décembre household %";
  const incomeInput = { category: "income-other", currency: "USD", amount: "1", receivedOn: "2026-11-30", note };
  const expenseInput = { category: "other", currency: "USD", amount: "2", paidOn: "2026-11-30", payerId: "dad", note };
  const service = householdExpenses(db, "local-mom");
  const incomeIds: string[] = [];
  const expenseIds: string[] = [];
  for (let index = 0; index < 13; index++) {
    const created = await request("income", { member: "mom", method: "POST", body: incomeInput });
    assert.equal(created.status, 201);
    incomeIds.push(`income:${(await created.json() as Income).id}`);
  }
  for (let index = 0; index < 12; index++) expenseIds.push(`expense:${(await service.record(expenseInput)).id}`);
  t.mock.timers.setTime(Date.parse("2026-12-01T11:00:00Z"));
  const newer = await service.record(expenseInput);
  const legacy = await service.record({ ...expenseInput, amount: "999", paidOn: "2026-11-29" });
  await seedLegacyVoid(db, legacy.id, "Duplicate");
  assert.equal((await request("income", { member: "dad", method: "POST", body: { ...incomeInput, receivedOn: "2026-12-01" } })).status, 201);
  await service.record({ ...expenseInput, note: "Décembre household" });
  await service.record({ ...expenseInput, note: null });

  const filters = { note: "  DÉCEMBRE household % ", recorder: "mom", month: "2026-11" };
  const history = async (extra: Record<string, string> = {}) => {
    const params = new URLSearchParams({ ...filters, ...extra });
    const response = await request(`transactions?${params}`, { member: "viewer" });
    assert.equal(response.status, 200);
    return await response.json() as TransactionHistoryPage;
  };
  const first = await history();
  const expectedIds = [`expense:${newer.id}`, ...incomeIds.sort().reverse(), ...expenseIds.sort().reverse(), `expense:${legacy.id}`];
  assert.deepEqual(first.transactions.map(entry => entry.id), expectedIds.slice(0, 25));
  assert.deepEqual(first.summary, {
    matchCount: 27,
    received: { convertedTotal: "13.00", originalTotals: { USD: "13.00", LBP: "0" } },
    spent: { convertedTotal: "26.00", originalTotals: { USD: "26.00", LBP: "0" } },
    netCashFlow: "-13.00",
  });
  assert.ok(first.nextCursor);
  const next = await history({ after: first.nextCursor });
  assert.deepEqual(next.transactions.map(entry => entry.id), expectedIds.slice(25));
  assert.deepEqual(next.summary, first.summary);
  assert.equal(next.nextCursor, null);
  assert.equal(next.transactions.at(-1)?.voided?.reason, "Duplicate");
  assert.deepEqual(first.months, ["2026-12", "2026-11"]);

  const incomeOther = await history({ category: "income-other" });
  assert.equal(incomeOther.summary.matchCount, 13);
  assert.equal(incomeOther.summary.spent.convertedTotal, "0.00");
  assert.deepEqual(incomeOther.transactions.map(entry => entry.type), Array(13).fill("income"));
  const expenseOther = await history({ category: "other" });
  assert.equal(expenseOther.summary.matchCount, 14);
  assert.equal(expenseOther.summary.received.convertedTotal, "0.00");
  assert.deepEqual(expenseOther.transactions.map(entry => entry.type), Array(14).fill("expense"));
  assert.equal((await history({ type: "income", category: "other" })).summary.matchCount, 0);
  const active = await history({ status: "active" });
  assert.equal(active.summary.matchCount, 26);
  assert.equal(active.summary.netCashFlow, "-13.00");
  const voidedOnly = await history({ status: "voided" });
  assert.deepEqual(voidedOnly.transactions.map(entry => entry.id), [`expense:${legacy.id}`]);
  assert.equal(voidedOnly.summary.netCashFlow, "0.00");
  assert.equal((await history({ type: "income", status: "voided" })).summary.matchCount, 0);
  const oldResponse = await request(`expenses/history?${new URLSearchParams({ ...filters, category: "other", status: "paid" })}`, { member: "viewer" });
  assert.equal(oldResponse.status, 200);
  const old = await oldResponse.json() as ExpenseHistoryPage;
  assert.deepEqual(old.expenses, expenseOther.transactions.filter(entry => entry.type === "expense" && !entry.voided).map(entry => entry.source));
  assert.deepEqual(old.summary, { matchCount: 13, ...expenseOther.summary.spent });
  assert.deepEqual(old.paymentMonths, ["2026-11"]);
  const invalidFilters: Record<string, string>[] = [
    { type: "unknown" }, { status: "paid" }, { category: "invalid" }, { month: "2026-13" }, { after: "invalid" },
    { after: JSON.stringify(["2026-11-30", "2026-12-01T10:00:00Z", "unqualified"]) },
  ];
  for (const invalid of invalidFilters) {
    const response = await request(`transactions?${new URLSearchParams(invalid)}`, { member: "viewer" });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "request" });
  }
});

test("Transaction Net Cash Flow rounds the exact signed sum at positive and negative boundaries", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-01T10:00:00Z") });
  const service = householdExpenses(db, "local-mom");
  const expenseInput = { category: "other", payerId: "mom" };
  const incomeInput = { category: "income-other" };
  const november = await service.record({ ...expenseInput, amount: "5", currency: "USD", paidOn: "2026-11-30" });
  // Legacy source IDs can coincide across tables, but their Transaction identifiers remain distinct.
  await db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, created_at, category)
    VALUES (?, 'demo-household', 'mom', '10', 'USD', '2026-11-30', ?, 'income-other')`).bind(november.id, "2026-12-01T10:00:00.000Z").run();
  assert.equal((await request("income", { member: "mom", method: "POST", body: { ...incomeInput, amount: "1", currency: "LBP", rate: "250", receivedOn: "2026-11-30" } })).status, 201);
  await service.record({ ...expenseInput, amount: "3", currency: "LBP", rate: "500", paidOn: "2026-11-30" });
  assert.equal((await request("income", { member: "mom", method: "POST", body: { ...incomeInput, amount: "1", currency: "LBP", rate: "250", receivedOn: "2026-10-31" } })).status, 201);
  await service.record({ ...expenseInput, amount: "9", currency: "LBP", rate: "1000", paidOn: "2026-10-31" });
  const novemberPage = await (await request("transactions?month=2026-11", { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(novemberPage.transactions.filter(entry => entry.source.id === november.id).length, 2);
  assert.ok(novemberPage.transactions.some(entry => entry.id === `expense:${november.id}` && entry.type === "expense" && entry.source.payment.id === november.payment.id));
  assert.ok(novemberPage.transactions.some(entry => entry.id === `income:${november.id}`));
  assert.deepEqual(novemberPage.summary, {
    matchCount: 4,
    received: { convertedTotal: "10.00", originalTotals: { USD: "10.00", LBP: "1" } },
    spent: { convertedTotal: "5.01", originalTotals: { USD: "5.00", LBP: "3" } },
    netCashFlow: "5.00",
  });
  const octoberPage = await (await request("transactions?month=2026-10", { member: "viewer" })).json() as TransactionHistoryPage;
  assert.deepEqual(octoberPage.summary, {
    matchCount: 2,
    received: { convertedTotal: "0.00", originalTotals: { USD: "0.00", LBP: "1" } },
    spent: { convertedTotal: "0.01", originalTotals: { USD: "0.00", LBP: "9" } },
    netCashFlow: "-0.01",
  });
});

test("Transaction history respects active Membership and retains historical Recorders within the Workspace", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const token = "ba".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  const accepted = await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } });
  assert.equal(accepted.status, 200);
  const other = await accepted.json() as Session;
  assert.ok(other.parent);
  const income = { category: "income-salary", amount: "100", currency: "USD", receivedOn: "2026-11-30" };
  const expense = { category: "groceries", amount: "20", currency: "USD", paidOn: "2026-11-29" };
  const localIncomeResponse = await request("income", { member: "dad", method: "POST", body: income });
  const localExpenseResponse = await request("expenses", { member: "dad", method: "POST", body: { ...expense, payerId: "mom" } });
  const otherIncomeResponse = await request("income", { member: "pilot-other", method: "POST", body: { ...income, amount: "800", receivedOn: "2026-10-31" } });
  const otherExpenseResponse = await request("expenses", { member: "pilot-other", method: "POST", body: { ...expense, amount: "500", paidOn: "2026-10-30", payerId: other.parent.id } });
  assert.deepEqual([localIncomeResponse, localExpenseResponse, otherIncomeResponse, otherExpenseResponse].map(response => response.status), [201, 201, 201, 201]);
  const ownedIds = [`income:${(await localIncomeResponse.json() as Income).id}`, `expense:${(await localExpenseResponse.json() as Expense).id}`];
  const foreignIds = [`income:${(await otherIncomeResponse.json() as Income).id}`, `expense:${(await otherExpenseResponse.json() as Expense).id}`];
  const history = async (member: string, params = "") => {
    const response = await request(`transactions${params}`, { member });
    assert.equal(response.status, 200);
    return await response.json() as TransactionHistoryPage;
  };
  assert.equal((await request("transactions")).status, 401);
  assert.equal((await request("transactions", { member: "pilot" })).status, 403);
  assert.equal((await request("transactions", { member: "viewer", method: "POST", body: {} })).status, 405);
  for (const member of ["mom", "dad", "viewer"]) {
    const page = await history(member);
    assert.deepEqual(page.transactions.map(entry => entry.id), ownedIds);
    assert.equal(page.summary.netCashFlow, "80.00");
    assert.deepEqual(page.months, ["2026-11"]);
    assert.deepEqual(page.recorders.map(recorder => recorder.id), ["dad", "mom"]);
  }
  const foreign = await history("pilot-other");
  assert.deepEqual(foreign.transactions.map(entry => entry.id), foreignIds);
  assert.equal(foreign.summary.netCashFlow, "300.00");
  assert.deepEqual(foreign.months, ["2026-10"]);
  assert.deepEqual(foreign.recorders.map(recorder => recorder.id), [other.parent.id]);
  assert.equal((await history("pilot-other", "?recorder=dad")).summary.matchCount, 0);
  assert.equal((await history("mom", `?recorder=${other.parent.id}`)).summary.matchCount, 0);
  assert.equal((await request("members/dad", { member: "mom", method: "PATCH", body: { role: "viewer" } })).status, 200);
  assert.deepEqual((await history("dad")).transactions.map(entry => entry.id), ownedIds);
  assert.equal((await request("members/dad", { member: "mom", method: "DELETE", body: {} })).status, 200);
  assert.equal((await request("transactions", { member: "dad" })).status, 403);
  const retained = await history("viewer", "?recorder=dad");
  assert.deepEqual(retained.transactions.map(entry => entry.id), ownedIds);
  assert.deepEqual(retained.recorders.map(recorder => recorder.id), ["dad", "mom"]);
  assert.deepEqual((await history("mom", "?type=income&recorder=dad")).transactions.map(entry => entry.id), [ownedIds[0]]);
  assert.deepEqual((await history("mom", "?type=expense&recorder=dad")).transactions.map(entry => entry.id), [ownedIds[1]]);
});

test("Transaction history immediately reflects source Corrections and Deletes", async t => {
  const request = localRequests(await testHousehold(t));
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-01T10:00:00Z") });
  const incomeInput = { category: "income-salary", amount: "900000", currency: "LBP", rate: "90000", receivedOn: "2026-11-30" };
  const expenseInput = { category: "electricity", amount: "1800000", currency: "LBP", rate: "90000", paidOn: "2026-11-29", payerId: "mom" };
  const incomeResponse = await request("income", { member: "mom", method: "POST", body: incomeInput });
  const expenseResponse = await request("expenses", { member: "dad", method: "POST", body: expenseInput });
  assert.equal(incomeResponse.status, 201);
  assert.equal(expenseResponse.status, 201);
  const income = await incomeResponse.json() as Income;
  const expense = await expenseResponse.json() as Expense;
  const read = async (month: string) => await (await request(`transactions?month=${month}`, { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal((await read("2026-11")).summary.netCashFlow, "-10.00");
  const changedIncome = { ...incomeInput, category: "income-freelance", amount: "1800000", rate: "100000", receivedOn: "2026-12-01", revision: 0 };
  const changedExpense = { ...expenseInput, category: "groceries", amount: "7", currency: "USD", paidOn: "2026-12-01", revision: 0 };
  assert.equal((await request(`income/${income.id}`, { member: "dad", method: "PATCH", body: changedIncome })).status, 200);
  assert.equal((await request(`expenses/${expense.id}`, { member: "mom", method: "PATCH", body: changedExpense })).status, 200);
  assert.equal((await read("2026-11")).summary.matchCount, 0);
  const updated = await read("2026-12");
  assert.deepEqual(updated.transactions.map(entry => [entry.category, entry.usdEquivalent]), [["income-freelance", "18.00"], ["groceries", "7.00"]]);
  assert.deepEqual(updated.transactions.map(entry => entry.revision), [1, 1]);
  assert.equal(updated.summary.netCashFlow, "11.00");
  assert.equal((await request(`income/${income.id}`, { member: "mom", method: "PATCH", body: changedIncome })).status, 409);
  assert.equal((await request(`expenses/${expense.id}`, { member: "dad", method: "DELETE", body: { revision: 0 } })).status, 409);
  assert.equal((await request(`income/${income.id}`, { member: "dad", method: "DELETE", body: { revision: 1 } })).status, 200);
  assert.equal((await read("2026-12")).summary.netCashFlow, "-7.00");
  assert.equal((await request(`expenses/${expense.id}`, { member: "mom", method: "DELETE", body: { revision: 1 } })).status, 200);
  const empty = await read("2026-12");
  assert.deepEqual(empty.transactions, []);
  assert.equal(empty.summary.matchCount, 0);
  assert.equal(empty.summary.netCashFlow, "0.00");
});

test("Income-only history returns all receipt months, legacy categories and totals across unloaded rows", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-01T10:00:00Z") });
  const note = "Income ledger ü";
  const common = { category: "income-salary", amount: "1", currency: "USD", receivedOn: "2026-11-30", note };
  for (let index = 0; index < 25; index++) {
    assert.equal((await request("income", { member: "mom", method: "POST", body: common })).status, 201);
  }
  const freelanceResponse = await request("income", { member: "dad", method: "POST", body: {
    category: "income-freelance", amount: "900000", currency: "LBP", rate: "90000", receivedOn: "2026-10-31", note,
  } });
  assert.equal(freelanceResponse.status, 201);
  const freelance = await freelanceResponse.json() as Income;
  const legacyId = crypto.randomUUID();
  await db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, note, created_at)
    VALUES (?, 'demo-household', 'dad', '5', 'USD', '2026-09-30', ?, ?)`).bind(legacyId, note, "2026-12-01T10:00:00.000Z").run();
  await householdExpenses(db, "local-mom").record({ category: "other", amount: "100", currency: "USD", paidOn: "2026-11-30", payerId: "mom", note });
  const history = async (extra: Record<string, string> = {}) => {
    const params = new URLSearchParams({ type: "income", note: "  INCOME LEDGER Ü  ", ...extra });
    const response = await request(`transactions?${params}`, { member: "viewer" });
    assert.equal(response.status, 200);
    return await response.json() as TransactionHistoryPage;
  };
  const first = await history();
  assert.equal(first.transactions.length, 25);
  assert.deepEqual(first.summary, {
    matchCount: 27,
    received: { convertedTotal: "40.00", originalTotals: { USD: "30.00", LBP: "900000" } },
    spent: { convertedTotal: "0.00", originalTotals: { USD: "0.00", LBP: "0" } },
    netCashFlow: "40.00",
  });
  assert.deepEqual(first.months, ["2026-11", "2026-10", "2026-09"]);
  assert.ok(first.nextCursor);
  const older = await history({ after: first.nextCursor });
  assert.deepEqual(older.transactions.map(entry => entry.id), [`income:${freelance.id}`, `income:${legacyId}`]);
  assert.deepEqual(older.summary, first.summary);
  assert.equal(older.nextCursor, null);
  const filtered = await history({ category: "income-freelance", month: "2026-10", recorder: "dad" });
  assert.deepEqual(filtered.transactions.map(entry => entry.source.id), [freelance.id]);
  assert.deepEqual(filtered.summary.received, { convertedTotal: "10.00", originalTotals: { USD: "0.00", LBP: "900000" } });
  const legacy = await history({ category: "income-uncategorized" });
  assert.deepEqual(legacy.transactions.map(entry => entry.source.id), [legacyId]);
  assert.equal(legacy.summary.received.convertedTotal, "5.00");
  assert.equal((await history({ category: "income-investment" })).summary.matchCount, 0);
});

test("private Expense history pages across months, including Paid and Voided Expenses", async t => {
  const db = await testHousehold(t);
  const mom = householdExpenses(db, "local-mom");
  const dad = householdExpenses(db, "local-dad");
  const grocery = { category: "groceries", payerId: "dad", currency: "USD", amount: "20" };
  const december = await mom.record({ ...grocery, paidOn: "2026-12-01" });
  for (let day = 1; day <= 22; day += 1) {
    await mom.record({ ...grocery, paidOn: `2026-11-${String(day).padStart(2, "0")}` });
  }
  const sameDay = { ...grocery, paidOn: "2026-10-05" };
  const newer = await mom.record(sameDay);
  const tied = [await mom.record(sameDay), await mom.record(sameDay)].map(expense => expense.id).sort().reverse();
  const august = await mom.record({ ...grocery, paidOn: "2026-08-01" });
  await db.prepare("UPDATE expenses SET created_at = ? WHERE id IN (?, ?)")
    .bind("2026-10-05T09:00:00.000Z", ...tied).run();
  await db.prepare("UPDATE expenses SET created_at = ? WHERE id = ?")
    .bind("2026-10-05T10:00:00.000Z", newer.id).run();
  await seedLegacyVoid(db, tied[1], "Duplicate");

  const first = await dad.history();
  assert.equal(first.expenses[0].id, december.id);
  assert.deepEqual(first.expenses.slice(1, -2).map(expense => expense.payment.paidOn),
    Array.from({ length: 22 }, (_, index) => `2026-11-${String(22 - index).padStart(2, "0")}`));
  assert.deepEqual(first.expenses.slice(-2).map(expense => expense.id), [newer.id, tied[0]]);
  assert.ok(first.nextCursor);
  assert.deepEqual(JSON.parse(first.nextCursor), ["2026-10-05", "2026-10-05T09:00:00.000Z", tied[0]]);
  const last = await dad.history(first.nextCursor);
  assert.deepEqual(last.expenses.map(expense => expense.id), [tied[1], august.id]);
  assert.equal(last.expenses[0].voided?.reason, "Duplicate");
  assert.equal(last.nextCursor, null);
});

test("Expense history totals include Paid matches beyond the first page and count legacy Voided matches", async t => {
  const db = await testHousehold(t);
  const mom = householdExpenses(db, "local-mom");
  const dad = householdExpenses(db, "local-dad");
  const common = { payerId: "dad", note: "Décembre household %", currency: "USD" };
  const bill = await mom.record({ ...common, category: "electricity", currency: "LBP", amount: "900000", rate: "90000", paidOn: "2026-11-01" });
  const legacy = await mom.record({ ...common, category: "electricity", amount: "75", paidOn: "2026-11-02" });
  await seedLegacyVoid(db, legacy.id, "Duplicate");
  for (let day = 6; day <= 30; day += 1) {
    await mom.record({ ...common, category: "groceries", amount: "1", paidOn: `2026-11-${String(day).padStart(2, "0")}` });
  }
  await dad.record({ ...common, category: "groceries", amount: "100", paidOn: "2026-11-18" });
  await mom.record({ ...common, category: "groceries", amount: "100", paidOn: "2026-12-01" });
  await mom.record({ ...common, note: "Décembre household", category: "groceries", amount: "100", paidOn: "2026-11-18" });
  await mom.record({ ...common, note: null, category: "groceries", amount: "100", paidOn: "2026-11-18" });

  const filters = { note: "  DÉCEMBRE household % ", recorder: "mom", month: "2026-11" };
  const first = await dad.history(null, filters);
  assert.equal(first.expenses.length, 25);
  assert.deepEqual(first.summary, {
    matchCount: 27, convertedTotal: "35.00", originalTotals: { USD: "25.00", LBP: "900000" },
  });
  assert.deepEqual(first.paymentMonths, ["2026-12", "2026-11"]);
  assert.deepEqual(first.recorders.map(parent => parent.id), ["dad", "mom"]);
  assert.ok(first.nextCursor);
  const older = await dad.history(first.nextCursor, filters);
  assert.deepEqual(older.expenses.map(expense => expense.id), [legacy.id, bill.id]);
  assert.deepEqual(older.summary, first.summary);
  assert.equal(older.nextCursor, null);

  const electricity = await dad.history(null, { ...filters, category: "electricity", status: "paid" });
  assert.deepEqual(electricity.expenses.map(expense => expense.id), [bill.id]);
  assert.deepEqual(electricity.summary, {
    matchCount: 1, convertedTotal: "10.00", originalTotals: { USD: "0.00", LBP: "900000" },
  });
  const voided = await dad.history(null, { status: "voided" });
  assert.deepEqual(voided.expenses.map(expense => expense.id), [legacy.id]);
  assert.deepEqual(voided.summary, {
    matchCount: 1, convertedTotal: "0.00", originalTotals: { USD: "0.00", LBP: "0" },
  });
});

test("private Expense history only reads records for the active parent's household", async t => {
  const db = await testHousehold(t);
  await db.prepare("INSERT INTO workspaces (id) VALUES ('other-household')").run();
  await db.prepare(`INSERT INTO household_members (id, household_id, identity_id, role, name, name_ar, workspace_role)
    VALUES ('other-parent', 'other-household', 'local-other-parent', 'parent', 'Other parent', 'والد آخر', 'owner')`).run();
  const mom = householdExpenses(db, "local-mom");
  const other = householdExpenses(db, "local-other-parent");
  const input = { category: "groceries", currency: "USD", amount: "20", paidOn: "2026-11-11", note: "October household" };
  const empty = await mom.history();
  assert.deepEqual(empty.expenses, []);
  assert.equal(empty.nextCursor, null);
  assert.equal(empty.summary.matchCount, 0);
  assert.deepEqual(empty.paymentMonths, []);
  const owned = await mom.record({ ...input, payerId: "mom" });
  const foreign = await other.record({ ...input, amount: "500", payerId: "other-parent" });
  await other.record({ ...input, paidOn: "2026-10-01", payerId: "other-parent" });
  const scoped = await mom.history(null, { note: "household", month: "2026-11", category: "groceries" });
  assert.deepEqual(scoped.expenses.map(expense => expense.id), [owned.id]);
  assert.deepEqual(scoped.summary, { matchCount: 1, convertedTotal: "20.00", originalTotals: { USD: "20.00", LBP: "0" } });
  assert.deepEqual(scoped.paymentMonths, ["2026-11"]);
  assert.deepEqual(scoped.recorders.map(parent => parent.id), ["dad", "mom"]);
  assert.deepEqual((await other.history(null, { month: "2026-11" })).expenses.map(expense => expense.id), [foreign.id]);
  await assert.rejects(mom.delete(foreign.id, { revision: foreign.revision }), { status: 404 });
  assert.equal((await other.lookup(foreign.id)).id, foreign.id);
  for (const [identity, status] of [[null, 401], ["visitor", 403], ["local-child", 403]] as const) {
    await assert.rejects(householdExpenses(db, identity).history(), { status });
  }
  await assert.rejects(mom.history("invalid-cursor"), { code: "request" });
  await assert.rejects(mom.history(null, { status: "invalid-status" }), { code: "request" });
  await assert.rejects(mom.history(null, { month: "2026-13" }), { code: "request" });
  assert.equal((await mom.history(null, { note: "missing note" })).summary.matchCount, 0);
});

test("parents can record Expenses in the added Categories and review their monthly totals", async t => {
  const db = await testHousehold(t);
  const service = householdExpenses(db, "local-mom");
  const addedCategories = ["education", "clothing", "home", "family", "savings"];

  for (const category of addedCategories) {
    const expense = await service.record({ category, payerId: "mom", paidOn: "2026-11-18", currency: "USD", amount: "10" });
    assert.equal(expense.category, category);
  }

  const monthly = await service.reviewMonth("2026-11");
  assert.equal(monthly.convertedTotal, "50.00");
  assert.deepEqual(monthly.byCategory.map(item => item.category).sort(), [...addedCategories].sort());
});

test("either parent can save, correct, and clear an optional Expense Note", async t => {
  const db = await testHousehold(t);
  const mom = householdExpenses(db, "local-mom");
  const dad = householdExpenses(db, "local-dad");
  const input = { category: "electricity", payerId: "dad", paidOn: "2026-11-23", currency: "USD", amount: "20" };
  const original = await mom.record({ ...input, note: "  Paid at the EDL office  " });
  assert.equal((await dad.lookup(original.id)).note, "Paid at the EDL office");

  const revised = await dad.correct(original.id, { ...input, revision: original.revision, note: "فاتورة كهربا من كانون التاني لآذار" });
  assert.equal(revised.note, "فاتورة كهربا من كانون التاني لآذار");
  const cleared = await mom.correct(original.id, { ...input, revision: revised.revision, note: "  " });
  assert.equal(cleared.note, null);
  const found = await dad.lookup(original.id);
  assert.deepEqual(found.corrections.map(item => item.previousValues), [
    { note: "فاتورة كهربا من كانون التاني لآذار" }, { note: "Paid at the EDL office" },
  ]);
  assert.equal((await dad.reviewMonth("2026-11")).convertedTotal, "20.00");
});

test("a Correction preserves legacy Billing Months and a Note omitted by an older client", async t => {
  const db = await testHousehold(t);
  const service = householdExpenses(db, "local-mom");
  const input = { category: "electricity", payerId: "dad", paidOn: "2026-11-23", currency: "USD", amount: "20" };
  const legacy = await service.record({ ...input, billingFrom: "2026-01", billingThrough: "2026-03" });
  const noted = await service.correct(legacy.id, { ...input, revision: legacy.revision, note: "EDL January–March" });
  const corrected = await service.correct(legacy.id, { ...input, revision: noted.revision, amount: "25" });
  assert.deepEqual(corrected.billingMonths, { from: "2026-01", through: "2026-03" });
  assert.equal(corrected.note, "EDL January–March");
  assert.deepEqual((await service.lookup(legacy.id)).corrections.map(item => item.previousValues), [
    { original: { amount: "20", currency: "USD" } }, { note: null },
  ]);
});

async function hostedRequests(t: TestContext, db: D1Database, issuerName: string) {
  const env = {
    DB: db,
    ACCESS_ISSUER: `https://${issuerName}.cloudflareaccess.com`,
    ACCESS_AUDIENCE: "test-application-audience",
    ASSETS: {
      async fetch(input: RequestInfo | URL) {
        const url = new URL(input instanceof Request ? input.url : input);
        return new Response(url.pathname === "/" ? "Masroufna" : "", { status: url.pathname === "/" ? 200 : 404 });
      },
      connect() { assert.fail("Serving the landing page does not use sockets"); },
    },
  };
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwk = { ...await exportJWK(publicKey), kid: "test-key", alg: "RS256" };
  const networkFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.origin === env.ACCESS_ISSUER) {
      assert.equal(url.pathname, "/cdn-cgi/access/certs");
      return Response.json({ keys: [jwk] });
    }
    return networkFetch(input, init);
  });
  const token = (email: string, audience = env.ACCESS_AUDIENCE, expiration = "5m") =>
    new SignJWT({ email, type: "app" }).setProtectedHeader({ alg: "RS256", kid: jwk.kid })
      .setIssuer(env.ACCESS_ISSUER).setAudience(audience).setSubject("test-user").setExpirationTime(expiration).sign(privateKey);
  const origin = "https://masroufna.example.test";
  const send = (path: string, assertion?: string, method = "GET", body?: unknown) => hostedWorker.fetch(new Request(`${origin}${path}`, {
    method,
    headers: {
      ...(assertion ? { "Cf-Access-Jwt-Assertion": assertion } : { Cookie: "masroufna-local=mom" }),
      ...(body !== undefined && { Origin: origin, "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env);
  return { token, send, audience: env.ACCESS_AUDIENCE };
}

test("hosted requests use the verified identity's active Workspace Membership for every Expense operation", async t => {
  const db = await testHousehold(t);
  await db.prepare("INSERT INTO workspaces (id) VALUES ('other-workspace')").run();
  await db.prepare("UPDATE household_members SET identity_id = ? WHERE id = 'mom'").bind("access:mom@example.test").run();
  await db.prepare("UPDATE household_members SET identity_id = ? WHERE id = 'dad'").bind("access:dad@example.test").run();
  await db.prepare("UPDATE household_members SET identity_id = ? WHERE id = 'child'").bind("access:child@example.test").run();
  await db.prepare(`INSERT INTO household_members (id, household_id, identity_id, role, name, name_ar, active, workspace_role) VALUES
    ('remote-owner', 'other-workspace', 'access:other@example.test', 'parent', 'Other Owner', 'مالك آخر', 1, 'owner'),
    ('uninvited', 'demo-household', 'access:uninvited@example.test', 'parent', 'Uninvited', 'غير مدعو', 1, NULL),
    ('inactive', 'demo-household', 'access:inactive@example.test', 'parent', 'Inactive', 'غير نشط', 0, 'editor')`).run();
  const own = await householdExpenses(db, "access:dad@example.test").record({
    category: "groceries", payerId: "dad", paidOn: "2026-11-18", currency: "USD", amount: "20",
  });
  const foreign = await householdExpenses(db, "access:other@example.test").record({
    category: "groceries", payerId: "remote-owner", paidOn: "2026-11-18", currency: "USD", amount: "500",
  });
  const { token, send, audience } = await hostedRequests(t, db, "masroufna-tests");

  assert.equal((await send("/")).status, 200);
  const appPaths = ["/app", "/app/goals", "/app/transactions", "/app/wallets/" + own.id];
  for (const path of appPaths) {
    const response = await send(path);
    assert.equal(response.status, 303, path);
    const landing = new URL(response.headers.get("Location")!);
    assert.equal(landing.pathname, "/", path);
    assert.equal(landing.searchParams.get("returnTo"), path === "/app" ? null : path, path);
  }
  const november = "/api/expenses?month=2026-11";
  assert.equal((await send(november)).status, 401);
  assert.equal((await send("/api/transactions")).status, 401);
  assert.equal((await send(november, await token("mom@example.test", "different-app"))).status, 401);
  assert.equal((await send(november, await token("mom@example.test", audience, "0s"))).status, 401);
  for (const address of ["unapproved", "uninvited", "inactive", "child"]) {
    assert.equal((await send(november, await token(`${address}@example.test`))).status, 403, address);
    assert.equal((await send("/api/transactions", await token(`${address}@example.test`))).status, 403, address);
  }
  const approved = await token("Mom@example.test");
  const [header, claims, signature] = approved.split(".");
  const invalidSignature = (signature[0] === "A" ? "B" : "A") + signature.slice(1);
  assert.equal((await send(november, `${header}.${claims}.${invalidSignature}`)).status, 401);
  for (const path of appPaths) {
    const app = await send(path, approved);
    assert.equal(app.status, 200, path);
    assert.equal(app.headers.get("Cache-Control"), "no-store", path);
  }
  const session = await send("/api/session", approved);
  const membership = await session.json() as Session;
  assert.ok(membership.parent);
  assert.equal(membership.parent.id, "mom");
  assert.equal(membership.role, "owner");
  const response = await send(november, approved);
  assert.equal(response.status, 200);
  assert.equal((await response.json() as MonthReview).convertedTotal, "20.00");
  const ownTransactions = await send("/api/transactions?month=2026-11", approved);
  assert.equal(ownTransactions.status, 200);
  assert.deepEqual((await ownTransactions.json() as TransactionHistoryPage).transactions.map(transaction => transaction.id), [`expense:${own.id}`]);

  const other = await token("other@example.test");
  const foreignHistory = await send("/api/expenses/history?month=2026-11&category=groceries", other);
  assert.equal(foreignHistory.status, 200);
  const page = await foreignHistory.json() as ExpenseHistoryPage;
  assert.deepEqual(page.expenses.map(expense => expense.id), [foreign.id]);
  assert.deepEqual(page.summary, { matchCount: 1, convertedTotal: "500.00", originalTotals: { USD: "500.00", LBP: "0" } });
  const foreignTransactions = await send("/api/transactions?month=2026-11", other);
  assert.equal(foreignTransactions.status, 200);
  const foreignPage = await foreignTransactions.json() as TransactionHistoryPage;
  assert.deepEqual(foreignPage.transactions.map(transaction => transaction.id), [`expense:${foreign.id}`]);
  assert.equal(foreignPage.summary.netCashFlow, "-500.00");
  const empty = await send("/api/expenses/history?recorder=dad", other);
  assert.equal((await empty.json() as ExpenseHistoryPage).summary.matchCount, 0);
  const ownDetail = `/api/expenses/${own.id}`;
  for (const method of ["GET", "PATCH", "DELETE"]) {
    assert.equal((await send(ownDetail, other, method, method === "GET" ? undefined : { revision: 0 })).status, 404);
  }
  const input = { category: "groceries", paidOn: "2026-11-18", currency: "USD", amount: "20" };
  for (const payerId of ["uninvited", "inactive", "child", "remote-owner"]) {
    const rejected = await send("/api/expenses", approved, "POST", { ...input, payerId });
    assert.equal(rejected.status, 400, payerId);
    assert.deepEqual(await rejected.json(), { error: "payer" });
  }
  assert.equal((await send(`/api/expenses/${foreign.id}`, other, "PATCH", { ...input, revision: 0, payerId: "dad" })).status, 400);

  const editor = await token("dad@example.test");
  await db.prepare("UPDATE household_members SET workspace_role = 'viewer' WHERE id = 'dad'").run();
  assert.equal((await send(ownDetail, editor)).status, 200);
  assert.equal((await send(ownDetail, editor, "DELETE", { revision: 0 })).status, 403);
  await db.prepare("UPDATE household_members SET active = 0 WHERE id = 'dad'").run();
  assert.equal((await send(ownDetail, editor)).status, 403);
});

test("hosted Pilot Invitations are bound to the verified email and remain unused after a failed acceptance", async t => {
  const db = await testHousehold(t);
  const { token, send } = await hostedRequests(t, db, "masroufna-pilot-tests");
  const invite = "01".repeat(32);
  const expired = "02".repeat(32);
  const withdrawn = "03".repeat(32);
  const second = "04".repeat(32);
  const email = "recipient@example.test";
  await addPilotInvitation(db, invite, email);
  await addPilotInvitation(db, expired, email, Date.now() - 1000);
  const withdrawnId = await addPilotInvitation(db, withdrawn, email);
  await addPilotInvitation(db, second, email);
  await db.prepare("UPDATE pilot_invitations SET withdrawn_at = ? WHERE id = ?").bind(Date.now(), withdrawnId).run();

  const recipient = await token("Recipient@Example.Test");
  const uninvited = await token("other@example.test");
  const accept = (linkToken: string, assertion?: string) => send("/api/pilot-invitations/accept", assertion, "POST", { token: linkToken });
  for (const [linkToken, assertion, status, error] of [
    [invite, undefined, 401, "sign-in"],
    ["00".repeat(32), uninvited, 404, "invite-invalid"],
    [invite, uninvited, 403, "invite-wrong-account"],
    [expired, recipient, 410, "invite-expired"],
    [withdrawn, recipient, 410, "invite-withdrawn"],
  ] as const) {
    const response = await accept(linkToken, assertion);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { error });
  }
  assert.equal((await send("/api/session", recipient)).status, 403);

  const accepted = await accept(invite, recipient);
  assert.equal(accepted.status, 200);
  const membership = await accepted.json() as Session;
  assert.ok(membership.parent);
  assert.equal(membership.role, "owner");
  assert.equal(membership.localSignIn, false);
  const alreadyMember = await accept(second, recipient);
  assert.equal(alreadyMember.status, 409);
  assert.deepEqual(await alreadyMember.json(), { error: "already-in-workspace" });
  assert.deepEqual(await (await send("/api/session", recipient)).json(), membership);
});

test("competing Pilot Invitations create only one Workspace and repeat acceptance restores the same session", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const invitations = ["51".repeat(32), "52".repeat(32)];
  for (const token of invitations) await addPilotInvitation(db, token, "pilot@example.test");
  const accept = (token: string) => request("pilot-invitations/accept", { member: "pilot", method: "POST", body: { token } });
  const responses = await Promise.all(invitations.map(accept));
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
  const winner = responses.findIndex(response => response.ok);
  assert.deepEqual(await responses[1 - winner].json(), { error: "already-in-workspace" });
  const membership = await responses[winner].json() as Session;
  assert.deepEqual(await (await accept(invitations[winner])).json(), membership);
  assert.equal(await db.prepare("SELECT count(*) AS total FROM workspaces").first("total"), 2);
  assert.equal(await db.prepare("SELECT count(*) AS total FROM pilot_invitations WHERE accepted_member_id IS NOT NULL").first("total"), 1);
});

test("an Owner invites an Editor and a Viewer who get the assigned Expense access", async t => {
  const db = await testHousehold(t);
  await db.prepare("UPDATE household_members SET identity_id = ? WHERE id = 'mom'").bind("access:owner@example.test").run();
  const { token, send } = await hostedRequests(t, db, "masroufna-workspace-tests");
  const [owner, editor, viewer] = await Promise.all(["owner", "editor", "viewer"].map(name => token(`${name}@example.test`)));
  const invitationPath = "/api/workspace-invitations";
  const membersPath = "/api/members";
  const joined = [];
  for (const [role, recipient] of [["editor", editor], ["viewer", viewer]] as const) {
    const created = await send(invitationPath, owner, "POST", { email: ` ${role.toUpperCase()}@Example.test `, role });
    assert.equal(created.status, 201);
    const invitation = await created.json() as { id: string; token: string; expiresAt: number };
    assert.match(invitation.token, /^[0-9a-f]{64}$/);
    assert.ok(invitation.expiresAt > Date.now());
    const members = await send(membersPath, owner);
    assert.equal(members.status, 200);
    assert.deepEqual((await members.json() as { invitations: unknown[] }).invitations, [
      { id: invitation.id, email: `${role}@example.test`, role, expiresAt: invitation.expiresAt },
    ]);
    const accepted = await send(`${invitationPath}/accept`, recipient, "POST", { token: invitation.token });
    assert.equal(accepted.status, 200);
    const session = await accepted.json() as Session;
    assert.ok(session.parent);
    assert.equal(session.workspaceId, "demo-household");
    assert.equal(session.role, role);
    joined.push(session.parent.id);
  }
  const listing = await (await send(membersPath, owner)).json() as { members: { id: string; role: string }[]; invitations: unknown[] };
  assert.deepEqual(listing.invitations, []);
  assert.deepEqual(new Map(listing.members.map(member => [member.id, member.role])), new Map([
    ["mom", "owner"], ["dad", "editor"], ["viewer", "viewer"], [joined[0], "editor"], [joined[1], "viewer"],
  ]));
  const input = { category: "groceries", payerId: joined[0], paidOn: "2026-11-18", currency: "USD", amount: "20" };
  const recorded = await send("/api/expenses", editor, "POST", input);
  assert.equal(recorded.status, 201);
  const detailPath = `/api/expenses/${(await recorded.json() as Expense).id}`;
  assert.equal((await send(detailPath, viewer)).status, 200);
  assert.equal((await send("/api/expenses", viewer, "POST", input)).status, 403);
  assert.equal((await send(detailPath, viewer, "PATCH", { ...input, revision: 0 })).status, 403);
  assert.equal((await send(detailPath, viewer, "DELETE", { revision: 0 })).status, 403);
});

test("an Owner changes the Expense permissions of a member who is already signed in", async t => {
  const request = localRequests(await testHousehold(t));
  const login = await request("local/sign-in", { method: "POST", body: { parentId: "dad" } });
  assert.equal(login.status, 200);
  assert.match(login.headers.get("Set-Cookie") ?? "", /^masroufna-local=dad;/);
  const changeRole = (role: string) => request("members/dad", { member: "mom", method: "PATCH", body: { role } });
  const input = { category: "groceries", payerId: "dad", paidOn: "2026-11-18", currency: "USD", amount: "22" };
  const original = await request("expenses", { member: "dad", method: "POST", body: input });
  assert.equal(original.status, 201);
  const recorded = await original.json() as Expense;
  const detail = `expenses/${recorded.id}`;

  assert.equal((await changeRole("viewer")).status, 200);
  const roster = await (await request("members", { member: "mom" })).json() as { members: { id: string; role: string }[] };
  assert.equal(roster.members.find(member => member.id === "dad")?.role, "viewer");
  const session = await (await request("session", { member: "dad" })).json() as Session;
  assert.ok(session.parent);
  assert.equal(session.role, "viewer");
  assert.equal((await request(detail, { member: "dad" })).status, 200);
  assert.equal((await request("expenses", { member: "dad", method: "POST", body: input })).status, 403);
  assert.equal((await request(detail, { member: "dad", method: "PATCH", body: { ...input, revision: 0, amount: "23" } })).status, 403);
  assert.equal((await request(detail, { member: "dad", method: "DELETE", body: { revision: 0 } })).status, 403);

  assert.equal((await changeRole("editor")).status, 200);
  assert.equal((await request("expenses", { member: "dad", method: "POST", body: input })).status, 201);
  assert.equal((await request(detail, { member: "dad", method: "PATCH", body: { ...input, revision: 0, amount: "23" } })).status, 200);
  assert.equal((await request(detail, { member: "dad", method: "DELETE", body: { revision: 1 } })).status, 200);
});

test("removing a member ends their access and preserves their Expense attribution", async t => {
  const request = localRequests(await testHousehold(t));
  const input = { category: "groceries", payerId: "dad", paidOn: "2026-11-18", currency: "USD", amount: "22" };
  const recorded = await request("expenses", { member: "dad", method: "POST", body: input });
  assert.equal(recorded.status, 201);
  const entry = await recorded.json() as Expense;
  const detail = `expenses/${entry.id}`;
  assert.equal((await request(detail, { member: "dad", method: "PATCH", body: { ...input, revision: 0, amount: "23" } })).status, 200);
  const alternate = await request("expenses", { member: "mom", method: "POST", body: { ...input, payerId: "mom" } });
  assert.equal(alternate.status, 201);
  const otherEntry = await alternate.json() as Expense;

  assert.equal((await request("members/dad", { member: "mom", method: "DELETE", body: {} })).status, 200);
  assert.equal((await request(detail, { member: "dad" })).status, 403);
  assert.equal((await request("expenses", { member: "dad", method: "POST", body: input })).status, 403);
  const session = await (await request("session", { member: "dad" })).json() as Session;
  assert.equal(session.parent, null);
  const ownerSession = await (await request("session", { member: "mom" })).json() as Session;
  assert.ok(!ownerSession.parents.some(member => member.id === "dad"));
  const roster = await (await request("members", { member: "mom" })).json() as { members: { id: string }[] };
  assert.ok(!roster.members.some(member => member.id === "dad"));

  const history = await (await request("expenses/history?recorder=dad", { member: "mom" })).json() as ExpenseHistoryPage;
  assert.deepEqual(history.recorders.find(member => member.id === "dad"), entry.recorder);
  assert.deepEqual(history.expenses.map(expense => expense.id), [entry.id]);
  const correction = await request(detail, { member: "mom", method: "PATCH", body: { ...input, revision: 1, amount: "23", note: "Receipt kept" } });
  assert.equal(correction.status, 200);
  const retained = await (await request(detail, { member: "mom" })).json() as ExpenseDetails;
  assert.equal(retained.payment.id, entry.payment.id);
  assert.deepEqual(retained.payment.payer, entry.recorder);
  assert.deepEqual(retained.recorder, entry.recorder);
  assert.deepEqual(retained.corrections[1].correctedBy, entry.recorder);
  assert.deepEqual(retained.corrections[1].previousValues.original, { amount: "22", currency: "USD" });
  const newExpense = await request("expenses", { member: "mom", method: "POST", body: input });
  assert.equal(newExpense.status, 400);
  assert.deepEqual(await newExpense.json(), { error: "payer" });
  const changedPayer = await request(`expenses/${otherEntry.id}`, { member: "mom", method: "PATCH", body: { ...input, revision: 0 } });
  assert.equal(changedPayer.status, 400);
  assert.deepEqual(await changedPayer.json(), { error: "payer" });
});

test("only the issuing Owner can manage active non-Owner Memberships in their Workspace", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const pilot = "73".repeat(32);
  await addPilotInvitation(db, pilot, "pilot-other@example.test");
  const accepted = await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token: pilot } });
  assert.equal(accepted.status, 200);
  const other = await accepted.json() as Session;
  assert.ok(other.parent);
  for (const method of ["PATCH", "DELETE"]) {
    const body = method === "PATCH" ? { role: "viewer" } : {};
    for (const [member, status] of [[undefined, 401], ["dad", 403], ["viewer", 403], ["pilot-other", 404]] as const) {
      assert.equal((await request("members/dad", { member, method, body })).status, status);
    }
    assert.equal((await request("members/mom", { member: "mom", method, body })).status, 404);
    assert.equal((await request(`members/${other.parent.id}`, { member: "mom", method, body })).status, 404);
  }
  assert.equal((await request("members/dad", { member: "mom", method: "PATCH", body: { role: "owner" } })).status, 400);
  assert.equal((await request("members/dad", { member: "mom", method: "DELETE" })).status, 403);
  const before = await (await request("members", { member: "mom" })).json() as { members: { id: string; role: string }[] };
  assert.deepEqual(new Map(before.members.map(member => [member.id, member.role])), new Map([
    ["mom", "owner"], ["dad", "editor"], ["viewer", "viewer"],
  ]));
  assert.equal((await request("members/dad", { member: "mom", method: "DELETE", body: {} })).status, 200);
  assert.equal((await request("members/dad", { member: "mom", method: "PATCH", body: { role: "viewer" } })).status, 404);
  assert.equal((await request("members/dad", { member: "mom", method: "DELETE", body: {} })).status, 404);
  assert.equal((await request("members", { member: "mom" })).status, 200);
  assert.equal((await request("members", { member: "pilot-other" })).status, 200);
});

test("an Expense write honors Membership changes that reach D1 first", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const input = { category: "groceries", payerId: "viewer", paidOn: "2026-11-18", currency: "USD", amount: "22" };
  const recorded = await request("expenses", { member: "dad", method: "POST", body: input });
  assert.equal(recorded.status, 201);
  const entry = await recorded.json() as Expense;
  const detail = `expenses/${entry.id}`;

  const payerRemoved = await duringBatchWrite(db,
    delayed => delayed("expenses", { member: "mom", method: "POST", body: input }),
    () => request("members/viewer", { member: "mom", method: "DELETE", body: {} }),
  );
  assert.equal(payerRemoved.status, 400);
  assert.deepEqual(await payerRemoved.json(), { error: "payer" });
  const editorDemoted = await duringBatchWrite(db,
    delayed => delayed(detail, { member: "dad", method: "PATCH", body: { ...input, revision: 0, amount: "23" } }),
    () => request("members/dad", { member: "mom", method: "PATCH", body: { role: "viewer" } }),
  );
  assert.equal(editorDemoted.status, 403);
  assert.equal((await request("members/dad", { member: "mom", method: "PATCH", body: { role: "editor" } })).status, 200);
  const editorRemoved = await duringBatchWrite(db,
    delayed => delayed(detail, { member: "dad", method: "DELETE", body: { revision: 0 } }),
    () => request("members/dad", { member: "mom", method: "DELETE", body: {} }),
  );
  assert.equal(editorRemoved.status, 403);
  const review = await (await request("expenses?month=2026-11", { member: "mom" })).json() as MonthReview;
  assert.deepEqual(review.expenses.map(expense => expense.id), [entry.id]);
  const current = await (await request(detail, { member: "mom" })).json() as ExpenseDetails;
  assert.equal(current.payment.originalAmount, "22");
  assert.deepEqual(current.corrections, []);
});

test("only the issuing Owner can list or withdraw a pending Workspace Invitation", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const pilot = "71".repeat(32);
  await addPilotInvitation(db, pilot, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token: pilot } })).status, 200);
  const body = { email: "pilot@example.test", role: "editor" };
  const created = await request("workspace-invitations", { member: "mom", method: "POST", body });
  assert.equal(created.status, 201);
  const { id, token } = await created.json() as { id: string; token: string };
  const withdraw = (member?: string) => request(`workspace-invitations/${id}`, { member, method: "DELETE", body: {} });

  for (const [member, status] of [[undefined, 401], ["dad", 403], ["viewer", 403]] as const) {
    assert.equal((await request("members", { member })).status, status);
    assert.equal((await request("workspace-invitations", { member, method: "POST", body })).status, status);
    assert.equal((await withdraw(member)).status, status);
  }
  const other = await (await request("members", { member: "pilot-other" })).json() as { invitations: unknown[] };
  assert.deepEqual(other.invitations, []);
  assert.equal((await withdraw("pilot-other")).status, 404);
  assert.equal((await request(`workspace-invitations/${id}`, { member: "mom", method: "DELETE" })).status, 403);
  assert.equal((await withdraw("mom")).status, 200);
  assert.equal((await withdraw("mom")).status, 404);
  const withdrawn = await request("workspace-invitations/accept", { member: "pilot", method: "POST", body: { token } });
  assert.equal(withdrawn.status, 410);
  assert.deepEqual(await withdrawn.json(), { error: "invite-withdrawn" });
  const members = await (await request("members", { member: "mom" })).json() as { invitations: unknown[] };
  assert.deepEqual(members.invitations, []);
});

test("wrong and expired Workspace Invitations leave existing access and valid invitations intact", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const issue = async () => {
    const response = await request("workspace-invitations", { member: "mom", method: "POST", body: { email: "pilot@example.test", role: "viewer" } });
    assert.equal(response.status, 201);
    return response.json() as Promise<{ id: string; token: string }>;
  };
  const valid = await issue();
  const expired = await issue();
  await db.prepare("UPDATE workspace_invitations SET expires_at = ? WHERE id = ?").bind(Date.now() - 60_000, expired.id).run();
  const before = await (await request("session", { member: "dad" })).json();
  const accept = (token: string, member: string) => request("workspace-invitations/accept", { member, method: "POST", body: { token } });
  const wrongAccount = await accept(valid.token, "dad");
  assert.equal(wrongAccount.status, 403);
  assert.deepEqual(await wrongAccount.json(), { error: "invite-wrong-account" });
  assert.deepEqual(await (await request("session", { member: "dad" })).json(), before);
  const expiredResponse = await accept(expired.token, "pilot");
  assert.equal(expiredResponse.status, 410);
  assert.deepEqual(await expiredResponse.json(), { error: "invite-expired" });
  const members = await (await request("members", { member: "mom" })).json() as { invitations: { id: string }[] };
  assert.deepEqual(members.invitations.map(invitation => invitation.id), [valid.id]);
  assert.equal((await accept(valid.token, "pilot")).status, 200);
});

test("competing Workspace Invitations grant one active Membership and a retry returns current access", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const pilot = "72".repeat(32);
  await addPilotInvitation(db, pilot, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token: pilot } })).status, 200);
  const invitations = await Promise.all(["mom", "pilot-other"].map(async member => {
    const created = await request("workspace-invitations", { member, method: "POST", body: { email: "pilot@example.test", role: "editor" } });
    assert.equal(created.status, 201);
    return await created.json() as { id: string; token: string };
  }));
  const accept = (token: string) => request("workspace-invitations/accept", { member: "pilot", method: "POST", body: { token } });
  const responses = await Promise.all(invitations.map(invitation => accept(invitation.token)));
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
  const winner = responses.findIndex(response => response.ok);
  const accepted = await responses[winner].json() as Session;
  assert.ok(accepted.parent);
  assert.deepEqual(await responses[1 - winner].json(), { error: "already-in-workspace" });
  const losingOwner = winner === 0 ? "pilot-other" : "mom";
  const pending = await (await request("members", { member: losingOwner })).json() as { invitations: { id: string }[] };
  assert.deepEqual(pending.invitations.map(invitation => invitation.id), [invitations[1 - winner].id]);

  await db.prepare("UPDATE household_members SET workspace_role = 'viewer' WHERE id = ?").bind(accepted.parent.id).run();
  const retry = await accept(invitations[winner].token);
  assert.equal(retry.status, 200);
  const updated = await retry.json() as Session;
  assert.ok(updated.parent);
  assert.equal(updated.role, "viewer");
  assert.deepEqual(updated, await (await request("session", { member: "pilot" })).json());
  await db.prepare("UPDATE household_members SET active = 0 WHERE id = ?").bind(accepted.parent.id).run();
  const used = await accept(invitations[winner].token);
  assert.equal(used.status, 410);
  assert.deepEqual(await used.json(), { error: "invite-used" });
  assert.equal((await accept(invitations[1 - winner].token)).status, 200);
});

test("a failed invitation claim rolls back the new Membership and can be retried", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const created = await request("workspace-invitations", { member: "mom", method: "POST", body: { email: "pilot@example.test", role: "viewer" } });
  assert.equal(created.status, 201);
  const { id, token } = await created.json() as { id: string; token: string };
  const accept = () => request("workspace-invitations/accept", { member: "pilot", method: "POST", body: { token } });
  await db.prepare(`CREATE TRIGGER reject_workspace_invitation_claim BEFORE UPDATE OF accepted_member_id ON workspace_invitations
    BEGIN SELECT RAISE(ABORT, 'simulated write interruption'); END`).run();
  assert.equal((await accept()).status, 500);
  assert.equal((await request("expenses?month=2026-11", { member: "pilot" })).status, 403);
  const pending = await (await request("members", { member: "mom" })).json() as { invitations: { id: string }[] };
  assert.deepEqual(pending.invitations.map(invitation => invitation.id), [id]);
  await db.prepare("DROP TRIGGER reject_workspace_invitation_claim").run();
  assert.equal((await accept()).status, 200);
});

test("Pilot Invitation expiry is evaluated when D1 attempts the write", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const token = "53".repeat(32);
  const expiresAt = Date.now() - 60_000;
  await addPilotInvitation(db, token, "pilot@example.test", expiresAt);
  t.mock.method(Date, "now", () => expiresAt - 1000);
  const expired = await request("pilot-invitations/accept", { member: "pilot", method: "POST", body: { token } });
  assert.equal(expired.status, 410);
  assert.deepEqual(await expired.json(), { error: "invite-expired" });
  assert.equal((await request("expenses?month=2026-11", { member: "pilot" })).status, 403);
});

test("a failed Owner Membership write leaves the Pilot Invitation available to retry", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const token = "61".repeat(32);
  await addPilotInvitation(db, token, "pilot@example.test");
  const accept = () => request("pilot-invitations/accept", { member: "pilot", method: "POST", body: { token } });
  await db.prepare(`CREATE TRIGGER reject_pilot_owner BEFORE INSERT ON household_members
    WHEN NEW.workspace_role = 'owner' BEGIN SELECT RAISE(ABORT, 'simulated write interruption'); END`).run();
  assert.equal((await accept()).status, 500);
  assert.equal((await request("expenses?month=2026-11", { member: "pilot" })).status, 403);
  assert.equal(await db.prepare("SELECT count(*) AS total FROM workspaces").first("total"), 1);
  await db.prepare("DROP TRIGGER reject_pilot_owner").run();
  assert.equal((await accept()).status, 200);
  assert.equal(await db.prepare("SELECT count(*) AS total FROM workspaces").first("total"), 2);
});

test("an LBP EDL bill appears in its payment month with its original and converted amounts", async t => {
  const db = await testHousehold(t);
  const service = householdExpenses(db, "local-mom");
  const bill = await service.record({
    category: "electricity", payerId: "dad", paidOn: "2026-11-22", currency: "LBP", amount: "٩٠٠٬٠٠٠",
    rate: "90000", billingFrom: "2026-01", billingThrough: "2026-03",
  });
  await service.record({ category: "groceries", payerId: "mom", paidOn: "2026-11-17", currency: "USD", amount: "20" });
  const november = await householdExpenses(db, "local-dad").reviewMonth("2026-11");
  assert.equal(november.convertedTotal, "30.00");
  assert.deepEqual(november.originalTotals, { USD: "20.00", LBP: "900000" });
  assert.deepEqual((await service.history(null, { month: "2026-11" })).summary,
    { matchCount: 2, convertedTotal: "30.00", originalTotals: { USD: "20.00", LBP: "900000" } });
  assert.deepEqual(november.byCategory, [
    { category: "groceries", convertedTotal: "20.00" },
    { category: "electricity", convertedTotal: "10.00" },
  ]);
  assert.equal(november.expenses.length, 2);
  assert.equal(november.expenses[0].id, bill.id);
  assert.deepEqual(november.expenses[0].billingMonths, { from: "2026-01", through: "2026-03" });
  assert.equal(november.expenses[0].payment.originalAmount, "900000");
  assert.equal(november.expenses[0].payment.rate, "90000");
  assert.equal(november.expenses[0].payment.usdEquivalent, "10.00");
  const march = await service.reviewMonth("2026-03");
  assert.equal(march.convertedTotal, "0.00");
  assert.deepEqual(march.originalTotals, { USD: "0.00", LBP: "0" });
  assert.deepEqual(march.byCategory, []);
  assert.deepEqual(march.expenses, []);
});

test("signed-out visitors, unapproved identities, and a child cannot access household Expenses", async t => {
  const db = await testHousehold(t);
  const input = { category: "groceries", payerId: "mom", paidOn: "2026-11-23", currency: "USD", amount: "20" };
  const recorded = await householdExpenses(db, "local-mom").record(input);
  for (const [identity, status] of [[null, 401], ["visitor", 403], ["local-child", 403]] as const) {
    const service = householdExpenses(db, identity);
    await assert.rejects(service.record(input), { status });
    await assert.rejects(service.correct(recorded.id, { ...input, amount: "25", revision: recorded.revision }), { status });
    await assert.rejects(service.delete(recorded.id, { revision: recorded.revision }), { status });
    await assert.rejects(service.lookup(recorded.id), { status });
    await assert.rejects(service.reviewMonth("2026-11"), { status });
  }
});

test("monthly and Category totals use the saved rates and round once at the exact half-cent", async t => {
  const db = await testHousehold(t);
  const service = householdExpenses(db, "local-mom");
  const payment = { category: "electricity", payerId: "mom", paidOn: "2026-11-22", currency: "LBP" } as const;
  for (let count = 0; count < 3; count++) {
    await service.record({ ...payment, amount: "100", rate: "120000" });
    await service.record({ ...payment, amount: "200", rate: "240000" });
  }
  const november = await service.reviewMonth("2026-11");
  assert.equal(november.convertedTotal, "0.01");
  assert.deepEqual(november.byCategory, [{ category: "electricity", convertedTotal: "0.01" }]);
  assert.deepEqual(november.originalTotals, { USD: "0.00", LBP: "900" });
  assert.deepEqual((await service.history(null, { category: "electricity", month: "2026-11" })).summary,
    { matchCount: 6, convertedTotal: "0.01", originalTotals: { USD: "0.00", LBP: "900" } });
});

test("the other parent can correct an Expense and the dashboard uses its new Payment Date and Category", async t => {
  const db = await testHousehold(t);
  const mom = householdExpenses(db, "local-mom");
  const dad = householdExpenses(db, "local-dad");
  const input = { category: "groceries", payerId: "dad", paidOn: "2026-11-23", currency: "USD", amount: "20" };
  const original = await mom.record(input);
  const beforeCorrection = Date.now();
  await dad.correct(original.id, { ...input, revision: original.revision, amount: "25", paidOn: "2026-12-01", category: "health" });

  const corrected = await mom.lookup(original.id);
  assert.equal(corrected.payment.id, original.payment.id);
  assert.equal(corrected.payment.originalAmount, "25");
  assert.equal(corrected.payment.paidOn, "2026-12-01");
  assert.equal(corrected.category, "health");
  assert.equal(corrected.recorder.id, "mom");
  assert.equal(corrected.corrections.length, 1);
  const [correction] = corrected.corrections;
  assert.equal(correction.correctedBy.id, "dad");
  assert.ok(Date.parse(correction.correctedAt) >= beforeCorrection);
  assert.ok(Date.parse(correction.correctedAt) <= Date.now());
  assert.deepEqual(correction.previousValues, {
    category: "groceries", paidOn: "2026-11-23", original: { amount: "20", currency: "USD" },
  });
  assert.equal((await mom.reviewMonth("2026-11")).convertedTotal, "0.00");
  const december = await mom.reviewMonth("2026-12");
  assert.equal(december.convertedTotal, "25.00");
  assert.deepEqual(december.byCategory, [{ category: "health", convertedTotal: "25.00" }]);
});

test("a failed Correction leaves the Expense, Payment, and history unchanged", async t => {
  const db = await testHousehold(t);
  const service = householdExpenses(db, "local-mom");
  const input = {
    category: "electricity", payerId: "dad", paidOn: "2026-11-23", currency: "LBP", amount: "900000", rate: "90000",
    billingFrom: "2026-01", billingThrough: "2026-03",
  };
  const original = await service.record(input);
  const edit = { ...input, revision: original.revision, category: "other", amount: "450000", note: "Changed at the same time" };
  await assert.rejects(service.correct(original.id, { ...edit, rate: "0" }), { code: "rate" });

  await db.prepare(`CREATE TRIGGER fail_payment_update BEFORE UPDATE ON payments
    BEGIN SELECT RAISE(ABORT, 'payment update failed'); END`).run();
  await assert.rejects(service.correct(original.id, edit), /payment update failed/);
  assert.deepEqual(await service.lookup(original.id), { ...original, corrections: [] });
  assert.equal((await service.reviewMonth("2026-11")).convertedTotal, "10.00");
});

test("simultaneous Corrections do not overwrite each other, and unchanged values do not add history", async t => {
  const db = await testHousehold(t);
  const mom = householdExpenses(db, "local-mom");
  const dad = householdExpenses(db, "local-dad");
  const input = { category: "groceries", payerId: "mom", paidOn: "2026-11-23", currency: "USD", amount: "20" };
  const original = await mom.record(input);
  const edits = await Promise.allSettled([
    mom.correct(original.id, { ...input, amount: "25", revision: original.revision }),
    dad.correct(original.id, { ...input, amount: "30", revision: original.revision }),
  ]);
  const saved = edits.filter(edit => edit.status === "fulfilled");
  const rejected = edits.filter(edit => edit.status === "rejected");
  assert.equal(saved.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].reason.code, "conflict");

  const current = saved[0].value;
  await dad.correct(original.id, { ...input, amount: `${current.payment.originalAmount}.00`, revision: current.revision });
  const latest = await mom.lookup(original.id);
  assert.equal(latest.payment.originalAmount, current.payment.originalAmount);
  assert.equal(latest.revision, current.revision);
  assert.equal(latest.corrections.length, 1);
  assert.deepEqual(latest.corrections[0].previousValues, { original: { amount: "20", currency: "USD" } });
});

test("a legacy Voided Expense stays readable and can be deleted without affecting spending", async t => {
  const db = await testHousehold(t);
  const mom = householdExpenses(db, "local-mom");
  const dad = householdExpenses(db, "local-dad");
  const input = {
    category: "electricity", payerId: "dad", paidOn: "2026-11-22", currency: "LBP", amount: "900000",
    rate: "90000", billingFrom: "2026-01", billingThrough: "2026-03",
  };
  const valid = await mom.record(input);
  const duplicate = await mom.record(input);
  const groceries = await dad.record({ category: "groceries", payerId: "mom", paidOn: "2026-11-18", currency: "USD", amount: "20" });
  assert.equal((await mom.reviewMonth("2026-11")).convertedTotal, "40.00");

  await seedLegacyVoid(db, duplicate.id, "Recorded the EDL payment twice.");
  const retained = await mom.lookup(duplicate.id);
  assert.deepEqual(retained.payment, duplicate.payment);
  assert.deepEqual(retained.billingMonths, duplicate.billingMonths);
  assert.equal(retained.recorder.id, "mom");
  assert.equal(retained.voided?.reason, "Recorded the EDL payment twice.");
  assert.equal(retained.voided?.voidedBy.id, "dad");
  assert.equal(retained.voided?.voidedAt, "2026-12-01T12:00:00.000Z");
  await assert.rejects(dad.correct(duplicate.id, { ...input, revision: duplicate.revision }), { code: "voided" });

  const november = await mom.reviewMonth("2026-11");
  assert.equal(november.convertedTotal, "30.00");
  assert.deepEqual(november.originalTotals, { USD: "20.00", LBP: "900000" });
  assert.deepEqual(november.byCategory, [
    { category: "groceries", convertedTotal: "20.00" },
    { category: "electricity", convertedTotal: "10.00" },
  ]);
  assert.deepEqual(november.expenses.map(expense => expense.id), [valid.id, groceries.id]);
  assert.deepEqual(november.voidedExpenses.map(expense => expense.id), [duplicate.id]);
  await dad.delete(duplicate.id, { revision: duplicate.revision });
  assert.deepEqual(await mom.reviewMonth("2026-11"), { ...november, voidedExpenses: [] });
  assert.equal(await db.prepare("SELECT expense_id FROM expense_voids WHERE expense_id = ?").bind(duplicate.id).first(), null);
});

test("Delete rejects a stale revision and permanently removes the Expense, Payment, and Corrections", async t => {
  const db = await testHousehold(t);
  const mom = householdExpenses(db, "local-mom");
  const dad = householdExpenses(db, "local-dad");
  const input = { category: "groceries", payerId: "mom", paidOn: "2026-11-18", currency: "USD", amount: "20" };
  const recorded = await mom.record(input);
  await assert.rejects(mom.delete(recorded.id, {}), { code: "request" });
  assert.equal((await dad.lookup(recorded.id)).voided, null);
  assert.equal((await dad.reviewMonth("2026-11")).convertedTotal, "20.00");

  const corrected = await dad.correct(recorded.id, { ...input, revision: recorded.revision, amount: "25" });
  await assert.rejects(mom.delete(recorded.id, { revision: recorded.revision }), { code: "conflict" });
  assert.equal((await dad.reviewMonth("2026-11")).convertedTotal, "25.00");
  assert.equal((await dad.lookup(recorded.id)).corrections.length, 1);
  const origin = "http://localhost:5173";
  const remove = (requestOrigin: string) => localWorker.fetch(new Request(`${origin}/api/expenses/${recorded.id}`, {
    method: "DELETE",
    headers: { Origin: requestOrigin, Cookie: "masroufna-local=mom", "Content-Type": "application/json" },
    body: JSON.stringify({ revision: corrected.revision }),
  }), { DB: db, ASSETS: {} as Fetcher });
  assert.equal((await remove("https://example.test")).status, 403);
  const response = await remove(origin);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { deleted: true });
  assert.equal((await remove(origin)).status, 404);
  await assert.rejects(dad.lookup(recorded.id), { code: "not-found" });
  await assert.rejects(dad.correct(recorded.id, { ...input, revision: corrected.revision }), { code: "not-found" });
  assert.deepEqual((await dad.history()).expenses, []);
  assert.equal(await db.prepare("SELECT id FROM expenses WHERE id = ?").bind(recorded.id).first(), null);
  assert.equal(await db.prepare("SELECT id FROM payments WHERE expense_id = ?").bind(recorded.id).first(), null);
  assert.equal(await db.prepare("SELECT id FROM expense_corrections WHERE expense_id = ?").bind(recorded.id).first(), null);
  const month = await dad.reviewMonth("2026-11");
  assert.equal(month.convertedTotal, "0.00");
  assert.deepEqual(month.originalTotals, { USD: "0.00", LBP: "0" });
  assert.deepEqual(month.byCategory, []);
});

test("a simultaneous Delete and Correction cannot both change the same revision", async t => {
  const db = await testHousehold(t);
  const mom = householdExpenses(db, "local-mom");
  const dad = householdExpenses(db, "local-dad");
  const input = { category: "groceries", payerId: "mom", paidOn: "2026-11-18", currency: "USD", amount: "20" };
  const recorded = await mom.record(input);
  const edits = await Promise.allSettled([
    mom.delete(recorded.id, { revision: recorded.revision }),
    dad.correct(recorded.id, { ...input, revision: recorded.revision, amount: "25" }),
  ]);
  assert.equal(edits.filter(edit => edit.status === "fulfilled").length, 1);
  const month = await mom.reviewMonth("2026-11");
  if (edits[0].status === "fulfilled") {
    await assert.rejects(dad.lookup(recorded.id), { code: "not-found" });
    assert.equal(month.convertedTotal, "0.00");
  } else {
    const retained = await dad.lookup(recorded.id);
    assert.equal(retained.payment.originalAmount, "25");
    assert.equal(retained.corrections.length, 1);
    assert.equal(month.convertedTotal, "25.00");
  }
});

test("a failed Delete rolls back the Payment and Correction deletions", async t => {
  const db = await testHousehold(t);
  const service = householdExpenses(db, "local-mom");
  const input = { category: "groceries", payerId: "mom", paidOn: "2026-11-18", currency: "USD", amount: "20" };
  const recorded = await service.record(input);
  const corrected = await service.correct(recorded.id, { ...input, revision: recorded.revision, amount: "25" });
  const before = await service.lookup(corrected.id);
  await db.prepare(`CREATE TRIGGER fail_expense_delete BEFORE DELETE ON expenses
    BEGIN SELECT RAISE(ABORT, 'expense delete failed'); END`).run();
  await assert.rejects(service.delete(corrected.id, { revision: corrected.revision }), /expense delete failed/);
  assert.deepEqual(await service.lookup(corrected.id), before);
  assert.equal((await service.reviewMonth("2026-11")).convertedTotal, "25.00");
});

test("invalid expenses leave the parent’s payment month unchanged", async t => {
  const db = await testHousehold(t);
  const service = householdExpenses(db, "local-dad");
  const input = { category: "groceries", payerId: "dad", paidOn: "2026-11-23", currency: "LBP", amount: "900000", rate: "90000" };
  const invalid = [
    [{ amount: "0" }, "amount"],
    [{ rate: "0" }, "rate"],
    [{ rate: "90000.0000001" }, "rate"],
    [{ currency: "EUR" }, "currency"],
    [{ category: "" }, "category"],
    [{ payerId: "visitor" }, "payer"],
    [{ paidOn: "2026-11-31" }, "payment-date"],
    [{ billingFrom: "2026-03", billingThrough: "2026-01" }, "billing-months"],
  ] as const;
  for (const [changes, code] of invalid) await assert.rejects(service.record({ ...input, ...changes }), { code });
  assert.deepEqual((await service.reviewMonth("2026-11")).expenses, []);
});

test("an inactive local parent has their cookie cleared and the other parent can sign in", async t => {
  const db = await testHousehold(t);
  await db.prepare("UPDATE household_members SET active = 0 WHERE identity_id = ?").bind("local-mom").run();
  const origin = "http://localhost:5173";
  const env = {
    DB: db,
    ASSETS: {
      async fetch() { assert.fail("Session requests must go to the Worker"); },
      connect() { assert.fail("Session requests should not open sockets"); },
    },
  };
  const session = await localWorker.fetch(new Request(`${origin}/api/session`, {
    headers: { Cookie: "masroufna-local=mom" },
  }), env);
  assert.equal(session.status, 200);
  assert.match(session.headers.get("Set-Cookie") ?? "", /Max-Age=0/);
  const signedOut = await session.json();
  assert.deepEqual(signedOut, {
    parent: null, parents: [{ id: "dad", name: "Dad", nameAr: "بابا" },
      { id: "viewer", name: "Demo Viewer", nameAr: "مشاهد تجريبي" }], localSignIn: true,
  });
  const signedIn = await localWorker.fetch(new Request(`${origin}/api/local/sign-in`, {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ parentId: "dad" }),
  }), env);
  assert.equal(signedIn.status, 200);
  assert.match(signedIn.headers.get("Set-Cookie") ?? "", /^masroufna-local=dad;/);
});

test("categorized LBP Income preserves its original amount, confirmed rate and USD equivalent", async t => {
  const request = localRequests(await testHousehold(t));
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-01T10:00:00Z") });
  const input = { amount: "900000", currency: "LBP", rate: "90000", receivedOn: "2026-11-30", category: "income-salary" };
  const created = await request("income", { member: "mom", method: "POST", body: input });
  assert.equal(created.status, 201);
  const entry = await created.json() as Income;
  assert.deepEqual(entry, {
    id: entry.id, originalAmount: "900000", currency: "LBP", rate: "90000", receivedOn: "2026-11-30",
    category: "income-salary", usdEquivalent: "10.00", note: null,
    recorder: { id: "mom", name: "Mom", nameAr: "ماما" },
  });
  assert.deepEqual(await (await request("income?month=2026-11", { member: "viewer" })).json(), [entry]);
  assert.deepEqual(await (await request(`income/${entry.id}`, { member: "viewer" })).json(), { ...entry, revision: 0, corrections: [] });
});

test("Income requires a valid Income Category on recording and correction", async t => {
  const request = localRequests(await testHousehold(t));
  const input = { amount: "100", currency: "USD", receivedOn: "2026-11-30" };
  for (const category of [undefined, null, "", "groceries", "income-uncategorized", "unknown", 5]) {
    const rejected = await request("income", { member: "mom", method: "POST", body: { ...input, category } });
    assert.equal(rejected.status, 400);
    assert.deepEqual(await rejected.json(), { error: "income-category" });
  }
  for (const category of ["income-salary", "income-freelance", "income-business", "income-rental", "income-gifts-support", "income-investment", "income-other"]) {
    const created = await request("income", { member: "dad", method: "POST", body: { ...input, category } });
    assert.equal(created.status, 201);
    const entry = await created.json() as Income;
    assert.equal(entry.category, category);
    const rejected = await request(`income/${entry.id}`, { member: "mom", method: "PATCH", body: { ...input, category: "income-uncategorized", revision: 0 } });
    assert.equal(rejected.status, 400);
    assert.deepEqual(await rejected.json(), { error: "income-category" });
    assert.deepEqual(await (await request(`income/${entry.id}`, { member: "viewer" })).json(), { ...entry, revision: 0, corrections: [] });
  }
});

test("Income Category migration preserves legacy records and Correction history", async t => {
  const db = await testHousehold(t, { migrateBefore: incomeCategoriesMigration });
  const usdId = crypto.randomUUID();
  const lbpId = crypto.randomUUID();
  const recordedAt = "2026-11-30T12:00:00Z";
  const historyId = crypto.randomUUID();
  const previousValues = { original: { originalAmount: "810000", currency: "LBP" }, note: "Before" };
  await db.batch([
    db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, note, created_at, rate, revision)
      VALUES (?, 'demo-household', 'dad', '50', 'USD', '2026-11-30', 'Legacy salary', ?, NULL, 0)`).bind(usdId, recordedAt),
    db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, note, created_at, rate, revision)
      VALUES (?, 'demo-household', 'mom', '900000', 'LBP', '2026-11-29', 'After', ?, '90000', 1)`).bind(lbpId, recordedAt),
    db.prepare(`INSERT INTO income_corrections (id, income_id, revision, corrected_by, corrected_at, previous_values)
      VALUES (?, ?, 1, 'dad', ?, ?)`).bind(historyId, lbpId, recordedAt, JSON.stringify(previousValues)),
  ]);
  await applyMigrationsFrom(db, incomeCategoriesMigration);
  const request = localRequests(db);
  const list = await (await request("income?month=2026-11", { member: "viewer" })).json() as Income[];
  assert.deepEqual(list.map(({ id, category, originalAmount, currency, rate, usdEquivalent }) => ({ id, category, originalAmount, currency, rate, usdEquivalent })), [
    { id: usdId, category: "income-uncategorized", originalAmount: "50", currency: "USD", rate: null, usdEquivalent: "50.00" },
    { id: lbpId, category: "income-uncategorized", originalAmount: "900000", currency: "LBP", rate: "90000", usdEquivalent: "10.00" },
  ]);
  const legacyTransactions = await (await request("transactions?type=income&category=income-uncategorized", { member: "viewer" })).json() as TransactionHistoryPage;
  assert.deepEqual(legacyTransactions.transactions.map(transaction => transaction.id), [`income:${usdId}`, `income:${lbpId}`]);
  assert.equal(legacyTransactions.summary.received.convertedTotal, "60.00");
  const path = `income/${lbpId}`;
  const before = await (await request(path, { member: "viewer" })).json() as IncomeDetails;
  assert.equal(before.revision, 1);
  assert.equal(before.recorder.id, "mom");
  assert.equal(before.note, "After");
  assert.deepEqual(before.corrections, [{ id: historyId, correctedBy: { id: "dad", name: "Dad", nameAr: "بابا" }, correctedAt: recordedAt, previousValues }]);
  const correction = { amount: "900000", currency: "LBP", receivedOn: "2026-11-29", note: "After", category: "income-freelance", revision: 1 };
  assert.equal((await request(path, { member: "dad", method: "PATCH", body: { ...correction, category: "income-uncategorized" } })).status, 400);
  assert.equal((await request(path, { member: "viewer", method: "PATCH", body: correction })).status, 403);
  assert.equal((await request(path, { member: "dad", method: "PATCH", body: correction })).status, 200);
  const after = await (await request(path, { member: "viewer" })).json() as IncomeDetails;
  assert.equal(after.category, "income-freelance");
  assert.equal(after.rate, "90000");
  assert.equal(after.usdEquivalent, "10.00");
  assert.equal(after.revision, 2);
  assert.deepEqual(after.corrections[0].previousValues, { category: "income-uncategorized" });
  assert.equal(after.corrections[0].correctedBy.id, "dad");
  assert.deepEqual(after.corrections[1], before.corrections[0]);
  assert.equal((await request(path, { member: "mom", method: "PATCH", body: correction })).status, 409);
  const changed = await request(path, { member: "mom", method: "PATCH", body: { ...correction, category: "income-business", rate: "100000", revision: 2 } });
  assert.equal(changed.status, 200);
  assert.equal((await changed.json() as Income).usdEquivalent, "9.00");
  const latest = await (await request(path, { member: "viewer" })).json() as IncomeDetails;
  assert.equal(latest.usdEquivalent, "9.00");
  assert.deepEqual(latest.corrections[0].previousValues, { category: "income-freelance", rate: "90000" });
});

test("a Workspace records USD Income and finds it in the month it was received", async t => {
  const request = localRequests(await testHousehold(t));
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-30T22:30:00Z") });
  const november = "income?month=2026-11";
  const december = "income?month=2026-12";
  const income = { amount: "1,250.50", currency: "USD", receivedOn: "2026-11-30", note: "November salary", category: "income-salary" };
  const created = await request("income", { member: "mom", method: "POST", body: { ...income, recorderId: "dad", rate: "90000" } });
  assert.equal(created.status, 201);
  const entry = await created.json() as Income;
  assert.deepEqual(entry, {
    id: entry.id,
    originalAmount: "1250.5",
    currency: "USD",
    receivedOn: "2026-11-30",
    note: "November salary",
    recorder: { id: "mom", name: "Mom", nameAr: "ماما" },
    rate: null,
    category: "income-salary",
    usdEquivalent: "1250.50",
  });
  t.mock.timers.setTime(Date.now() + 60_000);
  const earlier = await request("income", {
    member: "dad", method: "POST", body: { amount: "20", currency: "USD", receivedOn: "2026-11-04", category: "income-other" },
  });
  assert.equal(earlier.status, 201);
  const earlierEntry = await earlier.json() as Income;
  assert.equal(earlierEntry.note, null);
  assert.equal(earlierEntry.recorder.id, "dad");

  for (const member of ["mom", "viewer"]) {
    const listed = await request(november, { member });
    assert.equal(listed.status, 200);
    assert.deepEqual(await listed.json(), [entry, earlierEntry]);
    const found = await request(`income/${entry.id}`, { member });
    assert.equal(found.status, 200);
    assert.deepEqual(await found.json(), { ...entry, revision: 0, corrections: [] });
  }
  assert.deepEqual(await (await request(december, { member: "mom" })).json(), []);
  assert.deepEqual(await (await request("income", { member: "mom" })).json(), []);
  assert.deepEqual(await (await request(november, { member: "dad" })).json(), [entry, earlierEntry]);
});

test("Owners and Editors record LBP Income with the confirmed rate and find it by Income Date", async t => {
  const request = localRequests(await testHousehold(t));
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-30T22:30:00Z") });
  const examples = [
    { member: "mom", input: { amount: "900,000", currency: "LBP", receivedOn: "2026-12-01", rate: "90,000" },
      expected: { originalAmount: "900000", currency: "LBP", receivedOn: "2026-12-01", rate: "90000", usdEquivalent: "10.00" } },
    { member: "dad", input: { amount: "٨٩٥٬٠٠٠", currency: "LBP", receivedOn: "2026-11-30", rate: "٨٩٬٥٠٠" },
      expected: { originalAmount: "895000", currency: "LBP", receivedOn: "2026-11-30", rate: "89500", usdEquivalent: "10.00" } },
    { member: "dad", input: { amount: "12.75", currency: "USD", receivedOn: "2026-10-31" },
      expected: { originalAmount: "12.75", currency: "USD", receivedOn: "2026-10-31", rate: null, usdEquivalent: "12.75" } },
    { member: "mom", input: { amount: "900000", currency: "LBP", receivedOn: "2026-09-30", rate: "89500.123456" },
      expected: { originalAmount: "900000", currency: "LBP", receivedOn: "2026-09-30", rate: "89500.123456", usdEquivalent: "10.06" } },
  ];

  for (const { member, input, expected } of examples) {
    const created = await request("income", { member, method: "POST", body: { ...input, category: "income-freelance" } });
    assert.equal(created.status, 201);
    const entry = await created.json() as Income;
    const { originalAmount, currency, receivedOn, rate, usdEquivalent } = entry;
    assert.deepEqual({ originalAmount, currency, receivedOn, rate, usdEquivalent }, expected);
    const detail = await request(`income/${entry.id}`, { member: "viewer" });
    assert.equal(detail.status, 200);
    assert.deepEqual(await detail.json(), { ...entry, revision: 0, corrections: [] });
    const listed = await request(`income?month=${input.receivedOn.slice(0, 7)}`, { member: "viewer" });
    assert.equal(listed.status, 200);
    assert.deepEqual(await listed.json(), [entry]);
  }
  const december = await request("income?month=2026-12", { member: "viewer" });
  assert.deepEqual((await december.json() as Income[]).map(entry => entry.receivedOn), ["2026-12-01"]);
});

test("LBP Income rejects missing or invalid confirmation even when the amount and Income Date are valid", async t => {
  const request = localRequests(await testHousehold(t));
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-30T22:30:00Z") });
  const input = { amount: "895000", currency: "LBP", receivedOn: "2026-11-30", category: "income-freelance" };
  for (const rate of [undefined, null, "", "0", "-89500", "89,50", "89500.1234567", 89500]) {
    const rejected = await request("income", { member: "dad", method: "POST", body: { ...input, rate } });
    assert.equal(rejected.status, 400, JSON.stringify({ rate }));
    assert.deepEqual(await rejected.json(), { error: "rate" });
  }
  const november = await request("income?month=2026-11", { member: "viewer" });
  assert.equal(november.status, 200);
  assert.deepEqual(await november.json(), []);
});

test("changing the Income schema preserves already recorded USD Income", async t => {
  const db = await testHousehold(t, { migrateBefore: incomeRateMigration });
  const id = crypto.randomUUID();
  await db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, note, created_at)
    VALUES (?, 'demo-household', 'dad', '25.75', 'USD', '2026-11-30', 'Existing salary', '2026-12-01T10:00:00Z')`).bind(id).run();
  await applyMigrationsFrom(db, incomeRateMigration);

  const request = localRequests(db);
  const detail = await request(`income/${id}`, { member: "viewer" });
  assert.equal(detail.status, 200);
  const { revision, corrections, ...entry } = await detail.json() as IncomeDetails;
  assert.equal(revision, 0);
  assert.deepEqual(corrections, []);
  assert.deepEqual(entry, {
    id, originalAmount: "25.75", currency: "USD", receivedOn: "2026-11-30", note: "Existing salary",
    recorder: { id: "dad", name: "Dad", nameAr: "بابا" }, rate: null, category: "income-uncategorized", usdEquivalent: "25.75",
  });
  const list = await request("income?month=2026-11", { member: "viewer" });
  assert.equal(list.status, 200);
  assert.deepEqual(await list.json(), [entry]);
});

test("Income accepts dates through today in Beirut and rejects invalid dates and amounts", async t => {
  const request = localRequests(await testHousehold(t));
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-30T22:30:00Z") });
  const input = { amount: "٠٫٥٠", currency: "USD", receivedOn: "2026-12-01", category: "income-other" };

  for (const [changes, error] of [
    [{ receivedOn: "2026-12-02" }, "income-date"],
    [{ receivedOn: "2026-11-31" }, "income-date"],
    [{ receivedOn: "2026-02-29" }, "income-date"],
    [{ receivedOn: "2026-2-03" }, "income-date"],
    [{ amount: "0" }, "amount"],
    [{ amount: "-12" }, "amount"],
    [{ amount: "4.001" }, "amount"],
    [{ amount: "2e3" }, "amount"],
    [{ amount: 5 }, "amount"],
    [{ currency: "EUR" }, "currency"],
  ] as const) {
    const rejected = await request("income", { member: "mom", method: "POST", body: { ...input, ...changes } });
    assert.equal(rejected.status, 400, JSON.stringify(changes));
    assert.deepEqual(await rejected.json(), { error });
  }

  const created = await request("income", { member: "mom", method: "POST", body: input });
  assert.equal(created.status, 201);
  const entry = await created.json() as Income;
  assert.equal(entry.originalAmount, "0.5");
  assert.deepEqual(await (await request("income", { member: "mom" })).json(), [entry]);
});

test("Income checks current Membership on each request and retains Recorder attribution", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const token = "9c".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  const accepted = await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } });
  assert.equal(accepted.status, 200);

  const input = { amount: "200", currency: "USD", receivedOn: "2026-11-20", category: "income-salary" };
  const record = (member?: string) => request("income", { member, method: "POST", body: input });
  const created = await record("dad");
  assert.equal(created.status, 201);
  const entry = await created.json() as Income;
  const november = "income?month=2026-11";
  const detail = `income/${entry.id}`;

  assert.equal((await record("viewer")).status, 403);
  assert.equal((await record("pilot")).status, 403);
  assert.equal((await record()).status, 401);
  for (const path of [november, detail]) {
    assert.equal((await request(path, { member: "pilot" })).status, 403);
    assert.equal((await request(path)).status, 401);
  }

  const otherEntry = await record("pilot-other");
  assert.equal(otherEntry.status, 201);
  const other = await otherEntry.json() as Income;
  assert.deepEqual(await (await request(november, { member: "pilot-other" })).json(), [other]);
  assert.equal((await request(detail, { member: "pilot-other" })).status, 404);
  assert.equal((await request(`income/${other.id}`, { member: "mom" })).status, 404);
  const correct = (member?: string, revision = 0, path = detail) => request(path, {
    member, method: "PATCH", body: { ...input, amount: "250", revision },
  });
  assert.equal((await correct()).status, 401);
  assert.equal((await correct("viewer")).status, 403);
  assert.equal((await correct("pilot-other")).status, 404);
  assert.equal((await correct("mom", 0, `income/${other.id}`)).status, 404);

  const saved = await correct("dad");
  assert.equal(saved.status, 200);
  const corrected = await saved.json() as Income;

  const roleChanged = await request("members/dad", { member: "mom", method: "PATCH", body: { role: "viewer" } });
  assert.equal(roleChanged.status, 200);
  assert.equal((await record("dad")).status, 403);
  assert.equal((await correct("dad", 1)).status, 403);
  assert.deepEqual(await (await request(november, { member: "dad" })).json(), [corrected]);
  const afterRoleChange = await (await request(detail, { member: "dad" })).json() as IncomeDetails;
  assert.deepEqual(afterRoleChange.corrections[0].correctedBy, entry.recorder);

  const removed = await request("members/dad", { member: "mom", method: "DELETE", body: {} });
  assert.equal(removed.status, 200);
  assert.equal((await record("dad")).status, 403);
  assert.equal((await correct("dad", 1)).status, 403);
  assert.equal((await request(november, { member: "dad" })).status, 403);
  assert.equal((await request(detail, { member: "dad" })).status, 403);

  const retained = await request(detail, { member: "viewer" });
  assert.equal(retained.status, 200);
  assert.equal(entry.recorder.id, "dad");
  assert.deepEqual(await retained.json(), { ...corrected, recorder: entry.recorder, revision: 1, corrections: afterRoleChange.corrections });
  assert.deepEqual(await (await request(november, { member: "viewer" })).json(), [corrected]);
});

test("an Editor can correct Income across months and a Viewer can review the previous values", async t => {
  const request = localRequests(await testHousehold(t));
  const now = new Date("2026-12-01T10:00:00Z");
  t.mock.timers.enable({ apis: ["Date"], now });
  const original = { amount: "895000", currency: "LBP", rate: "89500", receivedOn: "2026-11-30", note: "Salary", category: "income-salary" };
  const recorded = await request("income", { member: "mom", method: "POST", body: original });
  assert.equal(recorded.status, 201);
  const entry = await recorded.json() as Income;
  const path = `income/${entry.id}`;

  const corrected = await request(path, { member: "dad", method: "PATCH", body: {
    amount: "10.50", currency: "USD", rate: original.rate, receivedOn: "2026-12-01", category: original.category, revision: 0,
  } });
  assert.equal(corrected.status, 200);
  const current = { ...entry, originalAmount: "10.5", currency: "USD", rate: null, receivedOn: "2026-12-01", note: null, usdEquivalent: "10.50" };
  assert.deepEqual(await corrected.json(), current);
  assert.deepEqual(await (await request("income?month=2026-11", { member: "viewer" })).json(), []);
  assert.deepEqual(await (await request("income?month=2026-12", { member: "viewer" })).json(), [current]);

  const details = await request(path, { member: "viewer" });
  assert.equal(details.status, 200);
  const { corrections, ...rest } = await details.json() as IncomeDetails;
  assert.deepEqual(rest, { ...current, revision: 1 });
  assert.equal(corrections.length, 1);
  assert.deepEqual(corrections[0], {
    id: corrections[0].id,
    correctedBy: { id: "dad", name: "Dad", nameAr: "بابا" },
    correctedAt: now.toISOString(),
    previousValues: {
      original: { originalAmount: "895000", currency: "LBP" },
      rate: "89500", receivedOn: "2026-11-30", note: "Salary",
    },
  });
});

test("a Correction requires a new LBP rate on currency change and keeps the saved rate when omitted", async t => {
  const request = localRequests(await testHousehold(t));
  const input = { amount: "10", currency: "USD", receivedOn: "2026-11-30", category: "income-salary" };
  const created = await request("income", { member: "mom", method: "POST", body: input });
  assert.equal(created.status, 201);
  const entry = await created.json() as Income;
  const path = `income/${entry.id}`;
  const correct = (body: object) => request(path, { member: "mom", method: "PATCH", body });
  const lbp = { ...input, amount: "895000", currency: "LBP", revision: 0 };
  const noRate = await correct(lbp);
  assert.equal(noRate.status, 400);
  assert.deepEqual(await noRate.json(), { error: "rate" });
  const noAmount = await correct({ ...lbp, amount: "", rate: "89500.123456" });
  assert.equal(noAmount.status, 400);
  assert.deepEqual(await noAmount.json(), { error: "amount" });
  assert.equal((await correct({ ...lbp, rate: "89500.123456" })).status, 200);
  const retained = await correct({ ...lbp, revision: 1, note: "Freelance" });
  assert.equal(retained.status, 200);
  assert.equal((await retained.json() as Income).rate, "89500.123456");
  assert.equal((await correct({ ...lbp, revision: 2, note: "Freelance", rate: "89600" })).status, 200);
  const details = await (await request(path, { member: "viewer" })).json() as IncomeDetails;
  assert.deepEqual(details.corrections.map(correction => correction.previousValues), [
    { rate: "89500.123456" },
    { note: null },
    { original: { originalAmount: "10", currency: "USD" }, rate: null },
  ]);
});

test("simultaneous Income Corrections reject a stale save and identical values leave history intact", async t => {
  const request = localRequests(await testHousehold(t));
  const input = { amount: "10", currency: "USD", receivedOn: "2026-11-30", note: "Salary", category: "income-salary" };
  const created = await request("income", { member: "mom", method: "POST", body: input });
  assert.equal(created.status, 201);
  const { id } = await created.json() as Income;
  const path = `income/${id}`;
  const correct = (member: string, amount: string, revision: number) =>
    request(path, { member, method: "PATCH", body: { ...input, amount, revision } });

  const saves = await Promise.all([correct("mom", "15", 0), correct("dad", "20", 0)]);
  assert.deepEqual(saves.map(response => response.status).sort(), [200, 409]);
  assert.deepEqual(await saves.find(response => response.status === 409)!.json(), { error: "conflict" });
  const current = await (await request(path, { member: "viewer" })).json() as IncomeDetails;
  assert.equal(current.revision, 1);
  assert.equal(current.corrections.length, 1);
  assert.deepEqual(current.corrections[0].previousValues, { original: { originalAmount: "10", currency: "USD" } });
  assert.equal((await correct("dad", current.originalAmount, 0)).status, 409);
  assert.equal((await correct("dad", `${current.originalAmount}.00`, 1)).status, 200);
  assert.deepEqual(await (await request(path, { member: "viewer" })).json(), current);
});

test("an Income update that fails leaves the entry and its Correction history intact", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const input = { amount: "10", currency: "USD", receivedOn: "2026-11-30", category: "income-salary" };
  const created = await request("income", { member: "mom", method: "POST", body: input });
  assert.equal(created.status, 201);
  const entry = await created.json() as Income;
  await db.prepare(`CREATE TRIGGER reject_income_update BEFORE UPDATE ON income
    BEGIN SELECT RAISE(ABORT, 'test failure'); END`).run();

  const path = `income/${entry.id}`;
  const rejected = await request(path, { member: "mom", method: "PATCH", body: { ...input, amount: "15", category: "income-freelance", revision: 0 } });
  assert.equal(rejected.status, 500);
  assert.deepEqual(await (await request(path, { member: "viewer" })).json(), {
    ...entry, revision: 0, corrections: [],
  });
});

test("an Editor can permanently delete corrected Income and its Correction history", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const input = { amount: "100", currency: "USD", receivedOn: "2026-11-30", category: "income-salary" };
  const created = await request("income", { member: "mom", method: "POST", body: input });
  assert.equal(created.status, 201);
  const { id } = await created.json() as Income;
  const detail = `income/${id}`;
  assert.equal((await request(detail, { member: "mom", method: "PATCH", body: { ...input, amount: "110", revision: 0 } })).status, 200);
  const reviewed = await (await request(detail, { member: "dad" })).json() as IncomeDetails;
  assert.equal(reviewed.corrections.length, 1);

  const removed = await request(detail, { member: "dad", method: "DELETE", body: { revision: reviewed.revision } });
  assert.equal(removed.status, 200);
  assert.deepEqual(await removed.json(), { deleted: true });
  assert.deepEqual(await (await request("income?month=2026-11", { member: "viewer" })).json(), []);
  assert.equal((await request(detail, { member: "viewer" })).status, 404);
  assert.equal(await db.prepare("SELECT id FROM income_corrections WHERE income_id = ?").bind(id).first(), null);
});

test("Income Delete requires the reviewed revision and refreshes to the current state after a conflict", async t => {
  const request = localRequests(await testHousehold(t));
  const input = { amount: "100", currency: "USD", receivedOn: "2026-11-30", category: "income-salary" };
  const created = await request("income", { member: "mom", method: "POST", body: input });
  assert.equal(created.status, 201);
  const { id } = await created.json() as Income;
  const detail = `income/${id}`;
  const remove = (body: object) => request(detail, { member: "mom", method: "DELETE", body });
  assert.equal((await remove({})).status, 400);
  assert.equal((await request(detail, { member: "dad", method: "PATCH", body: { ...input, amount: "110", revision: 0 } })).status, 200);
  const stale = await remove({ revision: 0 });
  assert.equal(stale.status, 409);
  assert.deepEqual(await stale.json(), { error: "conflict" });
  const current = await (await request(detail, { member: "mom" })).json() as IncomeDetails;
  assert.equal(current.originalAmount, "110");
  assert.equal(current.corrections.length, 1);
  assert.equal((await remove({ revision: current.revision })).status, 200);
  assert.equal((await remove({ revision: current.revision })).status, 404);
  assert.equal((await request(detail, { member: "mom" })).status, 404);
});

test("Income Delete denies Viewers, inactive members, and requests across Workspace boundaries", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const token = "8d".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).status, 200);
  const created = await request("income", { member: "mom", method: "POST", body: {
    amount: "100", currency: "USD", receivedOn: "2026-11-30", category: "income-salary",
  } });
  assert.equal(created.status, 201);
  const entry = await created.json() as Income;
  const detail = `income/${entry.id}`;
  const remove = (member?: string) => request(detail, { member, method: "DELETE", body: { revision: 0 } });
  assert.equal((await remove()).status, 401);
  assert.equal((await remove("viewer")).status, 403);
  assert.equal((await remove("pilot-other")).status, 404);
  assert.equal((await request("members/dad", { member: "mom", method: "PATCH", body: { role: "viewer" } })).status, 200);
  assert.equal((await remove("dad")).status, 403);
  assert.equal((await request("members/dad", { member: "mom", method: "DELETE", body: {} })).status, 200);
  assert.equal((await remove("dad")).status, 403);
  assert.deepEqual(await (await request(detail, { member: "viewer" })).json(), { ...entry, revision: 0, corrections: [] });
});

test("simultaneous Income Delete and Correction cannot both succeed for the same revision", async t => {
  const request = localRequests(await testHousehold(t));
  const input = { amount: "100", currency: "USD", receivedOn: "2026-11-30", category: "income-salary" };
  const created = await request("income", { member: "mom", method: "POST", body: input });
  assert.equal(created.status, 201);
  const { id } = await created.json() as Income;
  const detail = `income/${id}`;
  const [removed, corrected] = await Promise.all([
    request(detail, { member: "dad", method: "DELETE", body: { revision: 0 } }),
    request(detail, { member: "mom", method: "PATCH", body: { ...input, amount: "110", revision: 0 } }),
  ]);
  assert.equal([removed, corrected].filter(response => response.ok).length, 1);
  const current = await request(detail, { member: "viewer" });
  if (removed.ok) {
    assert.equal(current.status, 404);
    assert.ok([404, 409].includes(corrected.status));
  } else {
    assert.equal(removed.status, 409);
    const reviewed = await current.json() as IncomeDetails;
    assert.equal(reviewed.originalAmount, "110");
    assert.equal(reviewed.corrections.length, 1);
  }
});
test("Workspace Exchange Rate initializes for existing and new Workspaces and remains isolated", async t => {
  const db = await testHousehold(t, { migrateBefore: "db/migrations/0019-workspace-exchange-rate.sql" });
  await applySqlFile(db, "db/migrations/0019-workspace-exchange-rate.sql");
  const request = localRequests(db);
  const read = async (member: string) => {
    const response = await request("workspace-exchange-rate", { member });
    assert.equal(response.status, 200);
    return response.json();
  };
  assert.deepEqual(await read("mom"), { rate: "90000" });
  const updated = await request("workspace-exchange-rate", { member: "mom", method: "PATCH", body: { rate: "89,500.25" } });
  assert.equal(updated.status, 200);
  assert.deepEqual(await updated.json(), { rate: "89500.25" });
  await applySqlFile(db, "db/local-parents.sql");
  assert.deepEqual(await read("mom"), { rate: "89500.25" });
  const token = "73".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).status, 200);
  assert.deepEqual(await read("pilot-other"), { rate: "90000" });
  assert.deepEqual(await read("mom"), { rate: "89500.25" });
});

test("only active Owners can change the Workspace Exchange Rate and invalid inputs preserve it", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const read = (member?: string) => request("workspace-exchange-rate", { member });
  const update = (member: string | undefined, rate: unknown) => request("workspace-exchange-rate", { member, method: "PATCH", body: { rate } });
  for (const member of ["mom", "dad", "viewer"]) {
    const response = await read(member);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { rate: "90000" });
  }
  assert.equal((await read()).status, 401);
  assert.equal((await update(undefined, "80000")).status, 401);
  for (const member of ["dad", "viewer"]) assert.equal((await update(member, "80000")).status, 403);
  for (const rate of [undefined, null, "", "0", "-1", "NaN", "Infinity", "1e5", "90000.1234567", "1234567890123", 90000, {}, "89,50"]) {
    const response = await update("mom", rate);
    assert.equal(response.status, 400, JSON.stringify({ rate }));
    assert.deepEqual(await response.json(), { error: "rate" });
  }
  assert.deepEqual(await (await read("mom")).json(), { rate: "90000" });
  assert.deepEqual(await (await update("mom", "٨٩٬٥٠٠٫١٢٣٤٥٦")).json(), { rate: "89500.123456" });
  assert.deepEqual(await (await read("dad")).json(), { rate: "89500.123456" });
  assert.deepEqual(await (await read("viewer")).json(), { rate: "89500.123456" });
  await db.prepare("UPDATE household_members SET active = 0 WHERE id = 'mom'").run();
  assert.equal((await read("mom")).status, 403);
  assert.equal((await update("mom", "80000")).status, 403);
  assert.deepEqual(await (await read("dad")).json(), { rate: "89500.123456" });
});

async function seedPreWalletExpense(db: D1Database, amount: string, rate: string, payerId: string, corrected = false) {
  const id = crypto.randomUUID();
  await db.batch([
    db.prepare(`INSERT INTO expenses (id, household_id, category, recorder_id, created_at, revision, note)
      VALUES (?, 'demo-household', 'groceries', 'mom', '2026-11-23T12:00:00Z', ?, ?)`).bind(id, Number(corrected), corrected ? "Confirmed rate" : null),
    db.prepare(`INSERT INTO payments (id, expense_id, payer_id, paid_on, original_amount, currency, rate)
      VALUES (?, ?, ?, '2026-11-23', ?, 'LBP', ?)`).bind(crypto.randomUUID(), id, payerId, amount, rate),
    ...(corrected ? [db.prepare(`INSERT INTO expense_corrections (id, expense_id, revision, corrected_by, corrected_at, previous_values)
      VALUES (?, ?, 1, 'dad', '2026-11-23T13:00:00Z', ?)`).bind(crypto.randomUUID(), id, JSON.stringify({ rate: "90000", note: null }))] : []),
  ]);
  return id;
}

test("Workspace Exchange Rate migration and changes preserve confirmed transactions and reports", async t => {
  const migration = "db/migrations/0019-workspace-exchange-rate.sql";
  const db = await testHousehold(t, { migrateBefore: migration });
  const request = localRequests(db);
  const payment = { category: "groceries", payerId: "dad", paidOn: "2026-11-23", currency: "LBP", amount: "900000", rate: "90000" };
  const income = { category: "income-salary", receivedOn: "2026-11-23", currency: "LBP", amount: "1800000", rate: "90000" };
  const expenseId = await seedPreWalletExpense(db, payment.amount, payment.rate, payment.payerId);
  const incomeId = crypto.randomUUID();
  await db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, created_at, rate, category)
    VALUES (?, 'demo-household', 'dad', '1800000', 'LBP', '2026-11-23', '2026-11-23T12:00:00Z', '90000', 'income-salary')`).bind(incomeId).run();
  const sourcesBefore = await financialSourceSnapshot(db);
  await applyMigrationsFrom(db, migration);
  assert.deepEqual(await financialSourceSnapshot(db), sourcesBefore);
  const paths = [`expenses/${expenseId}`, `income/${incomeId}`, "expenses?month=2026-11", "income?month=2026-11", "transactions?month=2026-11", "expenses/history?month=2026-11"];
  const before = await readWorkspaceViews(request, paths);
  assert.equal((before[4] as TransactionHistoryPage).summary.netCashFlow, "10.00");
  assert.equal((await request("workspace-exchange-rate", { member: "mom", method: "PATCH", body: { rate: "100000" } })).status, 200);
  assert.deepEqual(await readWorkspaceViews(request, paths), before);
  const nextExpense = await request("expenses", { member: "dad", method: "POST", body: { ...payment, paidOn: "2026-12-01", rate: "100000" } });
  assert.equal(nextExpense.status, 201);
  assert.equal((await nextExpense.json() as Expense).payment.usdEquivalent, "9.00");
  const nextIncome = await request("income", { member: "mom", method: "POST", body: { ...income, receivedOn: "2026-12-01", rate: "95000" } });
  assert.equal(nextIncome.status, 201);
  assert.equal((await nextIncome.json() as Income).rate, "95000");
  const after = await readWorkspaceViews(request, paths);
  assert.deepEqual(after.slice(0, 4), before.slice(0, 4));
  assert.deepEqual((after[4] as TransactionHistoryPage).summary, (before[4] as TransactionHistoryPage).summary);
  assert.deepEqual((after[4] as TransactionHistoryPage).transactions, (before[4] as TransactionHistoryPage).transactions);
  assert.deepEqual((after[5] as ExpenseHistoryPage).summary, (before[5] as ExpenseHistoryPage).summary);
  assert.deepEqual((after[5] as ExpenseHistoryPage).expenses, (before[5] as ExpenseHistoryPage).expenses);
});

test("Wallet setup migration keeps tracking inactive and existing reporting intact", async t => {
  const migration = "db/migrations/0020-wallets.sql";
  const db = await testHousehold(t, { migrateBefore: migration });
  const request = localRequests(db);
  const expenseId = await seedPreWalletExpense(db, "900000", "89500", "mom", true);
  const incomeId = crypto.randomUUID();
  await db.batch([
    db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, note, created_at, rate, revision, category)
      VALUES (?, 'demo-household', 'dad', '1800000', 'LBP', '2026-11-23', 'Corrected', '2026-11-23T12:00:00Z', '89500', 1, 'income-salary')`).bind(incomeId),
    db.prepare(`INSERT INTO income_corrections (id, income_id, revision, corrected_by, corrected_at, previous_values)
      VALUES (?, ?, 1, 'mom', '2026-11-23T13:00:00Z', ?)`).bind(crypto.randomUUID(), incomeId, JSON.stringify({ note: null, rate: "90000" })),
  ]);
  const voidedId = await seedPreWalletExpense(db, "450000", "90000", "mom");
  await seedLegacyVoid(db, voidedId, "Legacy duplicate");
  const views = [`expenses/${expenseId}`, `expenses/${voidedId}`, `income/${incomeId}`, "expenses?month=2026-11", "income?month=2026-11", "expenses/history?month=2026-11", "transactions?month=2026-11"];
  const before = await financialSourceSnapshot(db);
  await applyMigrationsFrom(db, migration);
  assert.deepEqual(await financialSourceSnapshot(db), before);
  const reports = await readWorkspaceViews(request, views);
  const historical = reports[2] as IncomeDetails;
  assert.equal(historical.wallet, undefined);
  assert.equal(historical.corrections[0].previousValues.rate, "90000");
  assert.equal((reports[6] as TransactionHistoryPage).summary.netCashFlow, "10.06");
  const overview = await request("wallets", { member: "mom" });
  assert.equal(overview.status, 200);
  assert.deepEqual(await overview.json(), { trackingActive: false, wallets: [], rate: "90000", originalTotals: { USD: "0.00", LBP: "0" }, estimatedValue: "0.00" });
  const create = await request("wallets", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: { name: "Cash", currency: "USD", type: "cash", openingBalance: "100", isDefault: true } });
  assert.equal(create.status, 409);
  assert.deepEqual(await readWorkspaceViews(request, views), reports);
  const income = await request("income", { member: "dad", method: "POST", body: { amount: "5", currency: "USD", category: "income-salary", receivedOn: "2026-11-23" } });
  assert.equal(income.status, 201);
});

test("Wallet creation enforces active Owner, names, default constraints, isolation, replay and exact opening totals", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const existingExpense = await request("expenses", { member: "mom", method: "POST", body: { amount: "20", currency: "USD", category: "groceries", paidOn: "2026-11-23", payerId: "mom" } });
  assert.equal(existingExpense.status, 201);
  const existingIncome = await request("income", { member: "dad", method: "POST", body: { amount: "50", currency: "USD", category: "income-salary", receivedOn: "2026-11-23" } });
  assert.equal(existingIncome.status, 201);
  const reportPaths = ["expenses?month=2026-11", "income?month=2026-11", "expenses/history?month=2026-11", "transactions?month=2026-11"];
  const reportsBefore = await readWorkspaceViews(request, reportPaths);
  await db.prepare("UPDATE workspaces SET wallet_tracking_active = 1 WHERE id = 'demo-household'").run();
  const create = (body: unknown, member = "mom", submissionId = crypto.randomUUID()) => request("wallets", { member, method: "POST", body, submissionId });
  const cash = { name: " Cash USD ", currency: "USD", type: "cash", openingBalance: "100", isDefault: true };
  assert.equal((await create(cash, "dad")).status, 403);
  assert.equal((await create(cash, "viewer")).status, 403);
  const key = crypto.randomUUID();
  const [first, replay] = await Promise.all([create(cash, "mom", key), create(cash, "mom", key)]);
  assert.equal(first.status, 201);
  assert.equal(replay.status, 201);
  const saved = await first.json() as { id: string; name: string; openingDate: string };
  assert.deepEqual(await replay.json(), saved);
  assert.equal(saved.name, "Cash USD");
  assert.equal(saved.openingDate, new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Beirut"}).format(new Date()));
  assert.equal((await create({ ...cash, name: "different" }, "mom", key)).status, 409);
  assert.equal((await create({ ...cash, name: "cash usd", isDefault: false })).status, 409);
  assert.deepEqual(await (await create({ ...cash, name: "Checking" })).json(), { error: "wallet-default-taken" });
  for (const invalid of [{ name: " " }, { currency: "EUR" }, { type: "crypto" }, { openingBalance: "-1" }, { openingBalance: "1.001" }, { isDefault: "true" }, { workspaceId: "another" }]) {
    assert.equal((await create({ ...cash, name: "Invalid", isDefault: false, ...invalid })).status, 400);
  }
  assert.equal((await create({ ...cash, name: "Savings", type: "bank", openingBalance: "0", isDefault: false })).status, 201);
  for (const name of ["LBP cash", "LBP bank"]) {
    assert.equal((await create({ name, currency: "LBP", type: "bank", openingBalance: "225", isDefault: name === "LBP cash" })).status, 201);
  }
  const overview = await (await request("wallets", { member: "viewer" })).json() as import("../shared/wallets.ts").WalletOverview;
  assert.equal(overview.wallets.length, 4);
  assert.deepEqual(overview.originalTotals, { USD: "100.00", LBP: "450" });
  assert.equal(overview.estimatedValue, "100.01");
  assert.deepEqual(await (await request(`wallets/${saved.id}`, { member: "dad" })).json(), saved);
  assert.equal((await request("workspace-exchange-rate", { member: "mom", method: "PATCH", body: { rate: "100000" } })).status, 200);
  const changed = await (await request("wallets", { member: "viewer" })).json() as import("../shared/wallets.ts").WalletOverview;
  assert.equal(changed.estimatedValue, "100.00");
  assert.deepEqual(changed.originalTotals, overview.originalTotals);
  assert.equal((reportsBefore[3] as TransactionHistoryPage).summary.netCashFlow, "30.00");
  assert.deepEqual(await readWorkspaceViews(request, reportPaths), reportsBefore);
  const token = "75".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).status, 200);
  const other = await (await request("wallets", { member: "pilot-other" })).json() as import("../shared/wallets.ts").WalletOverview;
  assert.equal(other.trackingActive, false);
  assert.deepEqual(other.wallets, []);
  assert.equal((await request(`wallets/${saved.id}`, { member: "pilot-other" })).status, 404);
  await db.prepare("UPDATE wallets SET archived = 1, is_default = 0 WHERE id = ?").bind(saved.id).run();
  assert.deepEqual(await (await create({ ...cash, name: "Cash USD" })).json(), { error: "wallet-name-taken" });
  await db.prepare("UPDATE household_members SET active = 0 WHERE id = 'mom'").run();
  assert.equal((await create({ ...cash, name: "Inactive" })).status, 403);
});

test("Owner activates Wallet tracking atomically and a repeated setup preserves the same Wallets", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const prior = await request("expenses", { member: "mom", method: "POST", body: {
    category: "groceries", payerId: "mom", paidOn: "2026-11-23", currency: "USD", amount: "20",
  } });
  assert.equal(prior.status, 201);
  const legacy = await prior.json() as Expense;
  const wallets = [
    { name: "Cash USD", currency: "USD", type: "cash", openingBalance: "100", isDefault: true },
    { name: "Bank LBP", currency: "LBP", type: "bank", openingBalance: "90000", isDefault: true },
  ];
  const key = crypto.randomUUID();
  const activate = (member: string, body: unknown = wallets, submissionId = key) =>
    request("wallets/activate", { member, method: "POST", body, submissionId });
  assert.equal((await activate("dad")).status, 403);
  assert.equal((await activate("viewer")).status, 403);
  assert.equal((await activate("mom", [])).status, 400);
  assert.equal((await activate("mom", [wallets[0], { ...wallets[1], name: wallets[0].name }])).status, 400);
  const before = await (await request("wallets", { member: "viewer" })).json() as import("../shared/wallets.ts").WalletOverview;
  assert.equal(before.trackingActive, false);
  assert.deepEqual(before.wallets, []);
  const results = await Promise.all([activate("mom"), activate("mom")]);
  assert.deepEqual(results.map(response => response.status), [200, 200]);
  const first = await results[0].json() as import("../shared/wallets.ts").WalletOverview;
  assert.deepEqual(await results[1].json(), first);
  assert.equal(first.trackingActive, true);
  assert.deepEqual(first.originalTotals, { USD: "100.00", LBP: "90000" });
  assert.equal(first.wallets.length, 2);
  const preserved = await (await request(`expenses/${legacy.id}`, { member: "viewer" })).json() as ExpenseDetails;
  assert.equal(preserved.payment.id, legacy.payment.id);
  assert.equal(preserved.payment.wallet, undefined);
  assert.equal((await activate("mom", [wallets[0]], key)).status, 409);
  assert.equal((await activate("mom", wallets, crypto.randomUUID())).status, 409);
});

test("Wallet-linked Payments deduct original amounts and require renewed negative-balance confirmation", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const activation = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { name: "USD cash", currency: "USD", type: "cash", openingBalance: "100", isDefault: true },
    { name: "LBP bank", currency: "LBP", type: "bank", openingBalance: "90000", isDefault: true },
  ] });
  const overview = await activation.json() as import("../shared/wallets.ts").WalletOverview;
  const usd = overview.wallets.find(wallet => wallet.currency === "USD")!;
  const lbp = overview.wallets.find(wallet => wallet.currency === "LBP")!;
  const input = { amount: "120", currency: "USD", category: "groceries", payerId: "dad", paidOn: usd.openingDate, walletId: usd.id, includedInOpeningBalance: false };
  const record = (body: unknown, member = "dad", submissionId = crypto.randomUUID()) => request("expenses", { member, method: "POST", body, submissionId });
  assert.equal((await record(input, "viewer")).status, 403);
  assert.equal((await record({ ...input, walletId: undefined })).status, 400);
  assert.equal((await record({ ...input, walletId: lbp.id })).status, 409);
  assert.equal((await record({ ...input, paidOn: "9999-12-31" })).status, 400);
  const warning = await record(input);
  assert.equal(warning.status, 409);
  const projected = await warning.json() as { error: string; balances: import("../shared/wallets.ts").ProjectedWalletBalance[] };
  assert.equal(projected.error, "wallet-negative-balance");
  assert.equal(projected.balances[0].balance, "-20");
  const historical = await record({ ...input, amount: "30", includedInOpeningBalance: true });
  assert.equal(historical.status, 201);
  assert.equal((await record({ ...input, amount: "5" })).status, 201);
  const stale = await record({ ...input, confirmedBalances: projected.balances });
  const renewed = await stale.json() as typeof projected;
  assert.equal(stale.status, 409);
  assert.equal(renewed.balances[0].balance, "-25");
  const key = crypto.randomUUID();
  const recorded = await record({ ...input, confirmedBalances: renewed.balances }, "dad", key);
  assert.equal(recorded.status, 201);
  const expense = await recorded.json() as Expense;
  assert.equal((await record({ ...input, confirmedBalances: renewed.balances }, "dad", key)).status, 409);
  const readWallet = async (id: string) => (await (await request(`wallets/${id}`, { member: "viewer" })).json()) as import("../shared/wallets.ts").Wallet;
  assert.equal((await readWallet(usd.id)).balance, "-25");
  const path = `expenses/${expense.id}`;
  const correctionWarning = await request(path, { member: "mom", method: "PATCH", body: {
    ...input, amount: "100000", currency: "LBP", rate: "89500", walletId: lbp.id, revision: 0,
  } });
  assert.equal(correctionWarning.status, 409);
  const correctionProjection = await correctionWarning.json() as typeof projected;
  assert.equal(correctionProjection.error, "wallet-negative-balance");
  assert.deepEqual(Object.fromEntries(correctionProjection.balances.map(wallet => [wallet.currency, wallet.balance])), { USD: "95", LBP: "-10000" });
  assert.equal((await readWallet(usd.id)).balance, "-25");
  const corrected = await request(path, { member: "mom", method: "PATCH", body: {
    ...input, amount: "89500", currency: "LBP", rate: "89500", walletId: lbp.id, revision: 0,
  } });
  assert.equal(corrected.status, 200);
  const saved = await corrected.json() as Expense;
  assert.equal(saved.payment.id, expense.payment.id);
  assert.equal(saved.recorder.id, "dad");
  const details = await (await request(path, { member: "viewer" })).json() as ExpenseDetails;
  assert.equal(details.corrections[0].previousValues.wallet?.id, usd.id);
  assert.equal((await readWallet(usd.id)).balance, "95");
  const lbpDetails = await readWallet(lbp.id);
  assert.equal(lbpDetails.balance, "500");
  assert.equal(lbpDetails.expenses?.[0].payment.id, expense.payment.id);
  assert.equal((await request(path, { member: "mom", method: "DELETE", body: { revision: 1 } })).status, 200);
  assert.equal((await readWallet(lbp.id)).balance, "90000");
});

test("tracking-active Income increases the selected Wallet in its original currency", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  await db.prepare("UPDATE workspaces SET wallet_tracking_active = 1 WHERE id = 'demo-household'").run();
  const create = async (name: string, currency: "USD" | "LBP", openingBalance: string) => {
    const response = await request("wallets", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: { name, currency, type: "cash", openingBalance, isDefault: true } });
    assert.equal(response.status, 201);
    return response.json() as Promise<import("../shared/wallets.ts").Wallet>;
  };
  const usd = await create("Cash USD", "USD", "100");
  const lbp = await create("Cash LBP", "LBP", "200000");
  const receive = (wallet: typeof usd, amount: string, member = "dad") => request("income", { member, method: "POST", body: {
    amount, currency: wallet.currency, category: "income-salary", receivedOn: wallet.openingDate, walletId: wallet.id,
    includedInOpeningBalance: false, ...(wallet.currency === "LBP" && { rate: "89500" }),
  } });
  assert.equal((await receive(usd, "25", "viewer")).status, 403);
  assert.equal((await receive(usd, "25.25")).status, 201);
  const received = await receive(lbp, "89500");
  assert.equal(received.status, 201);
  const entry = await received.json() as Income;
  const overview = await (await request("wallets", { member: "viewer" })).json() as import("../shared/wallets.ts").WalletOverview;
  assert.deepEqual(overview.originalTotals, { USD: "125.25", LBP: "289500" });
  const history = await (await request("transactions?type=income", { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(history.summary.received.convertedTotal, "26.25");
  assert.equal(history.transactions.find(transaction => transaction.source.id === entry.id)?.source.id, entry.id);
});

test("linked Historical Income preserves cash flow and Corrections move the applicable Wallet impact", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-15T12:00:00Z") });
  const input = { amount: "75.25", currency: "USD", category: "income-salary", receivedOn: "2026-12-15" };
  const record = (body: unknown) => request("income", { member: "dad", method: "POST", body });
  const legacy = await (await record(input)).json() as Income;
  await db.prepare("UPDATE workspaces SET wallet_tracking_active = 1 WHERE id = 'demo-household'").run();
  assert.deepEqual(await (await record(input)).json(), { error: "wallet-required" });
  const create = async (name: string, currency: "USD" | "LBP") => (await (await request("wallets", {
    member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: { name, currency, type: "bank", openingBalance: "100", isDefault: true },
  })).json()) as import("../shared/wallets.ts").Wallet;
  const usd = await create("USD Bank", "USD");
  const lbp = await create("LBP Bank", "LBP");
  assert.deepEqual(await (await record({ ...input, walletId: lbp.id, includedInOpeningBalance: false })).json(), { error: "wallet-unavailable" });
  assert.deepEqual(await (await record({ ...input, walletId: usd.id })).json(), { error: "wallet-opening-inclusion" });
  const earlier = await (await record({ ...input, receivedOn: "2026-12-14", walletId: usd.id })).json() as Income;
  const sameDay = await (await record({ ...input, walletId: usd.id, includedInOpeningBalance: true })).json() as Income;
  assert.equal(earlier.wallet?.includedInOpeningBalance, true);
  assert.equal(sameDay.wallet?.includedInOpeningBalance, true);
  const balance = async (id: string) => (await (await request(`wallets/${id}`, { member: "viewer" })).json() as import("../shared/wallets.ts").Wallet).balance;
  const correct = (id: string, body: unknown, member = "mom") => request(`income/${id}`, { member, method: "PATCH", body });
  assert.equal(await balance(usd.id), "100");
  assert.equal((await correct(legacy.id, { ...input, note: "Legacy correction", revision: 0 })).status, 200);
  const legacyDetails = await (await request(`income/${legacy.id}`, { member: "viewer" })).json() as IncomeDetails;
  assert.equal(legacyDetails.wallet, undefined);
  t.mock.timers.setTime(new Date("2026-12-16T12:00:00Z").getTime());
  assert.equal((await correct(earlier.id, { ...input, receivedOn: "2026-12-16", walletId: usd.id, revision: 0 })).status, 200);
  assert.equal(await balance(usd.id), "175.25");
  const change = { ...input, amount: "89500", currency: "LBP", rate: "89500", receivedOn: "2026-12-16", walletId: lbp.id, revision: 1 };
  assert.equal((await correct(earlier.id, change, "viewer")).status, 403);
  assert.equal((await correct(earlier.id, change)).status, 200);
  assert.equal(await balance(usd.id), "100");
  assert.equal(await balance(lbp.id), "89600");
  const detail = await (await request(`income/${earlier.id}`, { member: "viewer" })).json() as IncomeDetails;
  assert.equal(detail.recorder.id, "dad");
  assert.equal(detail.corrections[0].previousValues.wallet?.id, usd.id);
  assert.equal(detail.corrections[1].previousValues.wallet?.includedInOpeningBalance, true);
  const overview = await (await request(`wallets/${lbp.id}`, { member: "viewer" })).json() as import("../shared/wallets.ts").Wallet;
  assert.equal(overview.income?.[0].id, earlier.id);
  const report = await (await request("transactions?month=2026-12", { member: "viewer" })).json() as TransactionHistoryPage;
  assert.equal(report.summary.netCashFlow, "151.50");
  assert.equal((await request(`income/${earlier.id}`, { member: "dad", method: "DELETE", body: { revision: 1 } })).status, 409);
  assert.equal((await request(`income/${earlier.id}`, { member: "dad", method: "DELETE", body: { revision: 2 } })).status, 200);
  assert.equal(await balance(lbp.id), "100");
  assert.equal((await request(`income/${earlier.id}`, { member: "viewer" })).status, 404);
});

test("negative balance confirmation is reviewed again after intervening Income and mutation races", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  await db.prepare("UPDATE workspaces SET wallet_tracking_active = 1 WHERE id = 'demo-household'").run();
  const created = await request("wallets", { member: "mom", method: "POST", submissionId: crypto.randomUUID(),
    body: { name: "Cash", currency: "USD", openingBalance: "0", type: "cash", isDefault: true } });
  assert.equal(created.status, 201);
  const wallet = await created.json() as import("../shared/wallets.ts").Wallet;
  const input = { amount: "100", currency: "USD", receivedOn: wallet.openingDate, category: "income-salary", walletId: wallet.id, includedInOpeningBalance: false };
  const record = (amount: string, submissionId = crypto.randomUUID()) => request("income", { member: "dad", method: "POST", submissionId, body: { ...input, amount } });
  const key = crypto.randomUUID();
  const responses = await Promise.all([record("100", key), record("100", key)]);
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
  const entry = await responses.find(response => response.status === 201)!.json() as Income;
  const path = `income/${entry.id}`;
  const readWallet = async () => (await (await request(`wallets/${wallet.id}`, { member: "viewer" })).json()) as import("../shared/wallets.ts").Wallet;
  assert.equal((await readWallet()).balance, "100");
  const outgoing = await request("expenses", { member: "mom", method: "POST", body: {
    amount: "80", currency: "USD", category: "groceries", payerId: "mom", paidOn: wallet.openingDate,
    walletId: wallet.id, includedInOpeningBalance: false,
  } });
  assert.equal(outgoing.status, 201);
  const deletion = (body: unknown) => request(path, { member: "mom", method: "DELETE", body });
  const warning = await deletion({ revision: 0 });
  assert.equal(warning.status, 409);
  const first = await warning.json() as { error: string; balances: import("../shared/wallets.ts").ProjectedWalletBalance[] };
  assert.equal(first.error, "wallet-negative-balance");
  assert.equal(first.balances[0].balance, "-80");
  assert.equal((await readWallet()).balance, "20");
  assert.equal((await request(path, { member: "viewer" })).status, 200);
  assert.equal((await record("10")).status, 201);
  const revised = await deletion({ revision: 0, confirmedBalances: first.balances });
  assert.equal(revised.status, 409);
  const second = await revised.json() as typeof first;
  assert.equal(second.balances[0].balance, "-70");
  const race = await duringBatchWrite(db, delayed => delayed(path, { member: "mom", method: "DELETE", body: { revision: 0, confirmedBalances: second.balances } }), () => record("5"), { readBatches: 1, changeStatus: 201 });
  assert.equal(race.status, 409);
  assert.equal((await readWallet()).balance, "35");
  const correction = await request(path, { member: "dad", method: "PATCH", body: { ...input, amount: "20", revision: 0 } });
  assert.equal(correction.status, 409);
  const review = await correction.json() as typeof first;
  assert.equal(review.balances[0].balance, "-45");
  assert.equal((await request(path, { member: "dad", method: "PATCH", body: { ...input, amount: "20", revision: 0, confirmedBalances: review.balances } })).status, 200);
  assert.equal((await readWallet()).balance, "-45");
  const negative = await (await request("wallets", { member: "viewer" })).json() as import("../shared/wallets.ts").WalletOverview;
  assert.equal(negative.estimatedValue, "-45.00");
  const finalReview = await deletion({ revision: 1 });
  const final = await finalReview.json() as typeof first;
  assert.equal(final.balances[0].balance, "-65");
  assert.equal((await deletion({ revision: 1, confirmedBalances: final.balances })).status, 200);
  assert.equal((await readWallet()).balance, "-65");
});

test("Wallet assignment revalidates status and Workspace and retains an archived historical reference", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  await db.prepare("UPDATE workspaces SET wallet_tracking_active = 1 WHERE id = 'demo-household'").run();
  const create = async (name: string, member = "mom") => (await (await request("wallets", { member, method: "POST", submissionId: crypto.randomUUID(),
    body: { name, currency: "USD", openingBalance: "0", type: "cash", isDefault: false } })).json()) as import("../shared/wallets.ts").Wallet;
  const wallet = await create("Local cash");
  const token = "79".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  const other = await (await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).json() as import("../shared/expenses.ts").SignedInSession;
  await db.prepare("UPDATE workspaces SET wallet_tracking_active = 1 WHERE id = ?").bind(other.workspaceId).run();
  const foreign = await create("Other cash", "pilot-other");
  const base = { amount: "25", currency: "USD", category: "income-salary", receivedOn: wallet.openingDate, includedInOpeningBalance: true };
  const record = (walletId: string) => request("income", { member: "dad", method: "POST", body: { ...base, walletId } });
  assert.deepEqual(await (await record(foreign.id)).json(), { error: "wallet-unavailable" });
  const saved = await record(wallet.id);
  assert.equal(saved.status, 201);
  const entry = await saved.json() as Income;
  await db.prepare("UPDATE wallets SET archived = 1 WHERE id = ?").bind(wallet.id).run();
  assert.deepEqual(await (await record(wallet.id)).json(), { error: "wallet-unavailable" });
  const correction = await request(`income/${entry.id}`, { member: "dad", method: "PATCH", body: { ...base, walletId: wallet.id, note: "Retained history", revision: 0 } });
  assert.equal(correction.status, 200);
  const restored = await request(`income/${entry.id}`, { member: "dad", method: "PATCH", body: { ...base, walletId: wallet.id, includedInOpeningBalance: false, revision: 1 } });
  assert.equal(restored.status, 200);
  assert.deepEqual((await restored.json() as import("../shared/income.ts").IncomeMutation).restoredWallets, ["Local cash"]);
  const read = await (await request(`wallets/${wallet.id}`, { member: "viewer" })).json() as import("../shared/wallets.ts").Wallet;
  assert.equal(read.balance, "25");
  assert.equal(read.archived, false);
});

test("Workspace members can record and review a Debt in its agreed currency", async t => {
  const request = localRequests(await testHousehold(t));
  const input = { otherParty: "  Karim  ", direction: "we-owe", amount: "300.25", currency: "USD", dueDate: "2027-01-15" };
  const submissionId = crypto.randomUUID();
  const record = () => request("debts", { member: "mom", method: "POST", body: input, submissionId });
  const reviewSubmission = (member: string) => request(`debts/submissions/${submissionId}`, { member });
  assert.deepEqual(await (await reviewSubmission("mom")).json(), { debt: null });
  const [response, replay] = await Promise.all([record(), record()]);
  assert.equal(replay.status, 201);
  assert.equal(response.status, 201);
  const saved = await response.json() as { id: string };
  assert.deepEqual(saved, {
    id: saved.id, otherParty: "Karim", direction: "we-owe", currency: "USD", agreedAmount: "300.25",
    remainingBalance: "300.25", dueDate: "2027-01-15", repayments: [], revision: 0, corrections: [],
  });
  assert.deepEqual(await replay.json(), saved);
  assert.equal((await request("debts", { member: "mom", method: "POST", body: { ...input, amount: "500" }, submissionId })).status, 409);
  assert.deepEqual(await (await reviewSubmission("mom")).json(), { debt: saved });
  assert.deepEqual(await (await reviewSubmission("dad")).json(), { debt: null });
  assert.equal((await reviewSubmission("viewer")).status, 403);

  const existing = await request("debts", {
    member: "dad", method: "POST", submissionId: crypto.randomUUID(),
    body: { otherParty: "ليلى", direction: "owed-to-us", amount: "١٢٥٬٠٠٠٫٥٠", currency: "LBP" },
  });
  assert.equal(existing.status, 201);
  const lbp = await existing.json() as { id: string };
  assert.deepEqual(lbp, {
    id: lbp.id, otherParty: "ليلى", direction: "owed-to-us", currency: "LBP", agreedAmount: "125000.5",
    remainingBalance: "125000.5", dueDate: null, repayments: [], revision: 0, corrections: [],
  });
  const review = await request("debts", { member: "viewer" });
  assert.equal(review.status, 200);
  assert.deepEqual(await review.json(), [lbp, saved]);
});

test("Debt API validates input and enforces active Workspace Membership on hosted requests", async t => {
  const db = await testHousehold(t);
  const local = localRequests(db);
  const invitation = "58".repeat(32);
  await addPilotInvitation(db, invitation, "pilot-other@example.test");
  assert.equal((await local("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token: invitation } })).status, 200);
  await db.prepare("UPDATE household_members SET identity_id = 'access:' || id || '@example.test' WHERE id IN ('mom', 'viewer')").run();
  const { token, send } = await hostedRequests(t, db, "debts-test");
  const [owner, viewer, other] = await Promise.all(["mom@example.test", "viewer@example.test", "pilot-other@example.test"].map(email => token(email)));
  const input = { otherParty: "Maya", direction: "we-owe", amount: "75", currency: "USD" };
  const record = (assertion: string | undefined, body: unknown) => send("/api/debts", assertion, "POST", body);
  assert.equal((await send("/api/debts")).status, 401);
  assert.equal((await record(undefined, input)).status, 401);
  assert.equal((await record(viewer, input)).status, 403);

  for (const change of [
    { otherParty: " " }, { otherParty: "a".repeat(121) }, { direction: "lend" }, { currency: "EUR" },
    { amount: "0" }, { amount: "-5" }, { amount: "1.001" }, { amount: "1e2" }, { dueDate: "2027-02-29" },
  ]) assert.equal((await record(owner, { ...input, ...change })).status, 400);
  assert.deepEqual(await (await send("/api/debts", viewer)).json(), []);

  const saved = await record(owner, { ...input, workspaceId: "other-workspace" });
  assert.equal(saved.status, 201);
  assert.deepEqual(await (await send("/api/debts", viewer)).json(), [await saved.json()]);
  assert.deepEqual(await (await send("/api/debts", other)).json(), []);
  assert.equal((await record(other, { ...input, otherParty: "Other household" })).status, 201);
  assert.equal((await (await send("/api/debts", viewer)).json() as unknown[]).length, 1);
  await db.prepare("UPDATE household_members SET active = 0 WHERE id IN ('viewer', 'mom')").run();
  assert.equal((await send("/api/debts", viewer)).status, 403);
  assert.equal((await record(owner, input)).status, 403);
});

test("Debt creation leaves Wallet Balances, Transactions and monthly reporting intact", async t => {
  const request = localRequests(await testHousehold(t));
  const month = "2026-04";
  assert.equal((await request("expenses", { member: "mom", method: "POST", body: {
    amount: "20", currency: "USD", category: "groceries", paidOn: "2026-04-12", payerId: "mom",
  } })).status, 201);
  assert.equal((await request("income", { member: "dad", method: "POST", body: {
    amount: "50", currency: "USD", category: "income-salary", receivedOn: "2026-04-12",
  } })).status, 201);
  assert.equal((await request(`monthly-budgets?month=${month}`, { member: "mom", method: "PATCH", body: {
    overallLimit: "100", revision: 0,
  } })).status, 200);

  const paths = ["wallets", "transactions", `transactions?month=${month}`, `expenses?month=${month}`, `income?month=${month}`, `monthly-budgets?month=${month}`];
  const record = (otherParty: string, direction: string) => request("debts", {
    member: "dad", method: "POST", submissionId: crypto.randomUUID(),
    body: { otherParty, direction, amount: "125", currency: "USD" },
  });

  const beforeTracking = await readWorkspaceViews(request, paths);
  assert.equal((await record("Electricity reimbursement", "owed-to-us")).status, 201);
  assert.deepEqual(await readWorkspaceViews(request, paths), beforeTracking);

  const activation = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "500", isDefault: true },
  ] });
  assert.equal(activation.status, 200);
  const beforeDebt = await readWorkspaceViews(request, paths);
  assert.equal((await record("Loan", "we-owe")).status, 201);
  assert.deepEqual(await readWorkspaceViews(request, paths), beforeDebt);
});

test("Debt Repayments reduce the Remaining Debt Balance and stay visible after settlement", async t => {
  const request = localRequests(await testHousehold(t));
  const created = await request("debts", { member: "mom", method: "POST", body: {
    otherParty: "Karim", direction: "we-owe", amount: "300", currency: "USD",
  } });
  assert.equal(created.status, 201);
  const { id } = await created.json() as { id: string };
  const path = `debts/${id}/repayments`;
  const repay = (member: string, repaidOn: string) => request(path, { member, method: "POST", body: { amount: "100", repaidOn } });

  for (const [member, date, remaining] of [
    ["mom", "2026-04-13", "200"], ["dad", "2026-04-12", "100"], ["dad", "2026-04-14", "0"],
  ]) {
    const response = await repay(member, date);
    assert.equal(response.status, 201);
    const debt = await response.json() as import("../shared/debts.ts").Debt;
    assert.equal(debt.remainingBalance, remaining);
    assert.equal(debt.currency, "USD");
  }

  const response = await request("debts", { member: "viewer" });
  assert.equal(response.status, 200);
  const [debt] = await response.json() as import("../shared/debts.ts").Debt[];
  assert.equal(debt.remainingBalance, "0");
  assert.deepEqual(debt.repayments.map(({ amount, repaidOn }) => [amount, repaidOn]), [
    ["100", "2026-04-14"], ["100", "2026-04-13"], ["100", "2026-04-12"],
  ]);
});

test("Concurrent Debt Repayments cannot overpay and uncertain saves can be reviewed and replayed", async t => {
  const request = localRequests(await testHousehold(t));
  const created = await request("debts", { member: "mom", method: "POST", body: {
    otherParty: "Maya", direction: "owed-to-us", amount: "100", currency: "LBP",
  } });
  assert.equal(created.status, 201);
  const { id } = await created.json() as { id: string };
  const path = `debts/${id}/repayments`;
  const keys = [crypto.randomUUID(), crypto.randomUUID()];
  const input = { amount: "٦٠٫٠١", repaidOn: "2026-04-13" };
  const repay = (submissionId: string, body = input) => request(path, { member: "dad", method: "POST", submissionId, body });
  const review = (submissionId: string, member = "dad") => request(`${path}/submissions/${submissionId}`, { member });

  const responses = await Promise.all(keys.map(key => repay(key)));
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
  const winner = responses.findIndex(response => response.status === 201);
  assert.deepEqual(await responses[1 - winner].json(), { error: "debt-repayment-over-balance" });
  const debt = await responses[winner].json() as import("../shared/debts.ts").Debt;
  assert.equal(debt.remainingBalance, "39.99");
  assert.equal(debt.currency, "LBP");
  assert.equal(debt.repayments.length, 1);
  assert.equal(debt.repayments[0].amount, "60.01");

  assert.deepEqual(await (await review(keys[winner])).json(), { debt, repayment: debt.repayments[0] });
  assert.deepEqual(await (await review(keys[1 - winner])).json(), { debt, repayment: null });
  assert.deepEqual(await (await review(keys[winner], "mom")).json(), { debt, repayment: null });
  const replay = await repay(keys[winner]);
  assert.equal(replay.status, 201);
  assert.deepEqual(await replay.json(), debt);
  assert.equal((await repay(keys[winner], { ...input, amount: "39.99" })).status, 409);
  assert.deepEqual(await (await request("debts", { member: "viewer" })).json(), [debt]);
});

test("Debt Repayments require a valid past or present date and an active writer in the Debt's Workspace", async t => {
  const db = await testHousehold(t);
  const local = localRequests(db);
  const invitation = "59".repeat(32);
  await addPilotInvitation(db, invitation, "pilot-other@example.test");
  assert.equal((await local("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token: invitation } })).status, 200);
  const saved = await local("debts", { member: "mom", method: "POST", body: {
    otherParty: "Maya", direction: "we-owe", amount: "300.25", currency: "USD",
  } });
  const { id } = await saved.json() as { id: string };
  await db.prepare("UPDATE household_members SET identity_id = 'access:' || id || '@example.test' WHERE id IN ('mom', 'viewer')").run();
  const { token, send } = await hostedRequests(t, db, "repayments-test");
  const [owner, viewer, other] = await Promise.all(["mom@example.test", "viewer@example.test", "pilot-other@example.test"].map(email => token(email)));
  const path = `/api/debts/${id}/repayments`;
  const input = { amount: "25", repaidOn: "2026-04-13" };
  const post = (assertion = owner, body = input) => send(path, assertion, "POST", body);

  assert.equal((await send(path, undefined, "POST", input)).status, 401);
  assert.equal((await post(viewer)).status, 403);
  assert.equal((await post(other)).status, 404);
  const reviewPath = `${path}/submissions/${crypto.randomUUID()}`;
  assert.equal((await send(reviewPath, viewer)).status, 403);
  assert.equal((await send(reviewPath, other)).status, 404);
  for (const amount of ["0", "-1", "1.001", "1e2"]) {
    assert.deepEqual(await (await post(owner, { ...input, amount })).json(), { error: "amount" });
  }
  for (const repaidOn of ["", "2026-02-29", "9999-12-31"]) {
    assert.deepEqual(await (await post(owner, { ...input, repaidOn })).json(), { error: "debt-repayment-date" });
  }
  const repayment = await post(owner);
  assert.equal(repayment.status, 201);
  const debt = await repayment.json() as import("../shared/debts.ts").Debt;
  assert.equal(debt.remainingBalance, "275.25");
  assert.equal(debt.repayments.length, 1);
  assert.deepEqual(await (await send("/api/debts", viewer)).json(), [debt]);
  assert.deepEqual(await (await send("/api/debts", other)).json(), []);
  await db.prepare("UPDATE household_members SET active = 0 WHERE id IN ('mom', 'viewer')").run();
  assert.equal((await post()).status, 403);
  assert.equal((await send(reviewPath, owner)).status, 403);
  assert.equal((await send("/api/debts", viewer)).status, 403);
});

test("Debt Repayments leave Wallet Balances, Transactions and monthly reporting intact", async t => {
  const request = localRequests(await testHousehold(t));
  const month = "2026-04";
  assert.equal((await request("expenses", { member: "mom", method: "POST", body: {
    amount: "20", currency: "USD", category: "groceries", paidOn: "2026-04-12", payerId: "mom",
  } })).status, 201);
  assert.equal((await request("income", { member: "dad", method: "POST", body: {
    amount: "50", currency: "USD", category: "income-salary", receivedOn: "2026-04-12",
  } })).status, 201);
  assert.equal((await request(`monthly-budgets?month=${month}`, { member: "mom", method: "PATCH", body: {
    overallLimit: "100", revision: 0,
  } })).status, 200);
  const created = await request("debts", { member: "mom", method: "POST", body: {
    otherParty: "Maya", direction: "owed-to-us", amount: "999999999999.99", currency: "LBP",
  } });
  assert.equal(created.status, 201);
  const { id } = await created.json() as { id: string };
  const repay = (amount: string) => request(`debts/${id}/repayments`, { member: "dad", method: "POST", body: { amount, repaidOn: "2026-04-13" } });
  const paths = ["wallets", "transactions", `transactions?month=${month}`, `expenses?month=${month}`, `income?month=${month}`, `monthly-budgets?month=${month}`];

  const beforeTracking = await readWorkspaceViews(request, paths);
  const exact = await repay("999999999999.98");
  assert.equal(exact.status, 201);
  assert.equal((await exact.json() as import("../shared/debts.ts").Debt).remainingBalance, "0.01");
  assert.deepEqual(await readWorkspaceViews(request, paths), beforeTracking);

  assert.equal((await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { name: "Cash", currency: "LBP", type: "cash", openingBalance: "500", isDefault: true },
  ] })).status, 200);
  const beforeRepayment = await readWorkspaceViews(request, paths);
  const settled = await repay("0.01");
  assert.equal(settled.status, 201);
  assert.equal((await settled.json() as import("../shared/debts.ts").Debt).remainingBalance, "0");
  assert.deepEqual(await readWorkspaceViews(request, paths), beforeRepayment);
});

test("Correcting the final Debt Repayment reopens a settled Debt and preserves its prior values", async t => {
  const request = localRequests(await testHousehold(t));
  const created = await request("debts", { member: "mom", method: "POST", body: {
    otherParty: "Karim", direction: "we-owe", amount: "300", currency: "USD",
  } });
  const { id } = await created.json() as { id: string };
  let finalId = "";
  for (const repaidOn of ["2026-04-12", "2026-04-13", "2026-04-14"]) {
    const response = await request(`debts/${id}/repayments`, { member: "mom", method: "POST", body: { amount: "100", repaidOn } });
    assert.equal(response.status, 201);
    const debt = await response.json() as import("../shared/debts.ts").Debt;
    finalId = debt.repayments[0].id;
    if (repaidOn === "2026-04-14") assert.equal(debt.remainingBalance, "0");
  }

  const response = await request(`debts/${id}/repayments/${finalId}`, { member: "dad", method: "PATCH",
    body: { amount: "80", repaidOn: "2026-04-15", revision: 0 } });
  assert.equal(response.status, 200);
  const debt = await response.json() as import("../shared/debts.ts").Debt;
  assert.equal(debt.remainingBalance, "20");
  assert.equal(debt.repayments.length, 3);
  const final = debt.repayments[0];
  assert.equal(final.id, finalId);
  assert.equal(final.amount, "80");
  assert.equal(final.repaidOn, "2026-04-15");
  assert.equal(final.revision, 1);
  assert.equal(final.corrections.length, 1);
  assert.deepEqual(final.corrections[0].previousValues, { original: { amount: "100", currency: "USD" }, repaidOn: "2026-04-14" });
  assert.equal(final.corrections[0].correctedBy.id, "dad");
  assert.ok(Number.isFinite(Date.parse(final.corrections[0].correctedAt)));
  assert.deepEqual(await (await request(`debts/${id}`, { member: "viewer" })).json(), debt);
});

test("Debt Corrections preserve changed details, restrict access and leave financial views intact", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const invitation = "5a".repeat(32);
  await addPilotInvitation(db, invitation, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token: invitation } })).status, 200);
  const month = "2026-04";
  assert.equal((await request("expenses", { member: "mom", method: "POST", body: {
    amount: "20", currency: "USD", category: "groceries", paidOn: "2026-04-12", payerId: "mom",
  } })).status, 201);
  assert.equal((await request("income", { member: "dad", method: "POST", body: {
    amount: "50", currency: "USD", category: "income-salary", receivedOn: "2026-04-12",
  } })).status, 201);
  assert.equal((await request(`monthly-budgets?month=${month}`, { member: "mom", method: "PATCH", body: {
    overallLimit: "100", revision: 0,
  } })).status, 200);
  assert.equal((await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "500", isDefault: true },
  ] })).status, 200);
  const paths = ["wallets", "transactions", `transactions?month=${month}`, `expenses?month=${month}`, `income?month=${month}`, `monthly-budgets?month=${month}`];
  const before = await readWorkspaceViews(request, paths);
  const original = { otherParty: "Karim", direction: "we-owe", amount: "300", currency: "USD", dueDate: null };
  const created = await request("debts", { member: "mom", method: "POST", body: original });
  const { id } = await created.json() as { id: string };
  const path = `debts/${id}`;
  const change = { otherParty: "Maya", direction: "owed-to-us", amount: "٥٠٠٫٢٥", currency: "LBP", dueDate: "2027-02-15", revision: 0 };
  const key = crypto.randomUUID();
  const correct = (member: string, body = change, submissionId?: string) => request(path, { member, method: "PATCH", body, submissionId });
  assert.equal((await correct("viewer")).status, 403);
  assert.equal((await correct("pilot-other")).status, 404);
  assert.equal((await request(path, { member: "pilot-other" })).status, 404);
  const corrected = await correct("dad", change, key);
  assert.equal(corrected.status, 200);
  const debt = await corrected.json() as import("../shared/debts.ts").Debt;
  assert.equal(debt.remainingBalance, "500.25");
  assert.equal(debt.currency, "LBP");
  assert.equal(debt.direction, "owed-to-us");
  assert.deepEqual(debt.corrections[0].previousValues, {
    otherParty: "Karim", direction: "we-owe", original: { amount: "300", currency: "USD" }, dueDate: null,
  });
  assert.equal(debt.corrections[0].correctedBy.id, "dad");
  assert.deepEqual(await (await request(`${path}/corrections/submissions/${key}`, { member: "dad" })).json(), { debt, saved: true });
  assert.deepEqual(await (await request(`${path}/corrections/submissions/${key}`, { member: "mom" })).json(), { debt, saved: false });
  assert.equal((await correct("dad", { ...change, amount: "600", revision: 1 }, key)).status, 409);
  assert.deepEqual(await (await correct("mom", { ...change, revision: 1 })).json(), debt);

  const staleRepayment = await request(`${path}/repayments`, { member: "mom", method: "POST", body: {
    amount: "100", repaidOn: "2026-04-13", currency: "USD", direction: "we-owe",
  } });
  assert.equal(staleRepayment.status, 409);
  assert.deepEqual(await (await request(path, { member: "viewer" })).json(), debt);
  const added = await request(`${path}/repayments`, { member: "mom", method: "POST", body: { amount: "100", repaidOn: "2026-04-13" } });
  assert.equal(added.status, 201);
  const current = await added.json() as import("../shared/debts.ts").Debt;
  const repayPath = `${path}/repayments/${current.repayments[0].id}`;
  const repaymentEdit = { amount: "90.15", repaidOn: "2026-04-14", revision: 0 };
  assert.equal((await request(repayPath, { member: "viewer", method: "PATCH", body: repaymentEdit })).status, 403);
  assert.equal((await request(repayPath, { member: "pilot-other", method: "PATCH", body: repaymentEdit })).status, 404);
  for (const terms of [{ direction: "we-owe" }, { currency: "USD" }]) {
    const rejected = await correct("mom", { ...change, ...terms, revision: 1 });
    assert.equal(rejected.status, 409);
    assert.deepEqual(await rejected.json(), { error: "debt-repayment-terms-locked" });
  }
  assert.deepEqual(await (await correct("mom", { ...change, amount: "99.99", revision: 1 })).json(), { error: "debt-correction-below-repaid" });
  assert.deepEqual(await (await request(repayPath, { member: "dad", method: "PATCH", body: { ...repaymentEdit, amount: "500.26" } })).json(),
    { error: "debt-repayment-over-balance" });
  assert.deepEqual(await (await request(path, { member: "viewer" })).json(), current);
  for (const terms of [{ currency: "USD" }, { direction: "we-owe" }]) {
    const rejected = await request(repayPath, { member: "mom", method: "PATCH", body: { ...repaymentEdit, ...terms } });
    assert.equal(rejected.status, 409);
    assert.deepEqual(await rejected.json(), { error: "debt-repayment-terms-locked" });
  }
  assert.deepEqual(await (await request(path, { member: "viewer" })).json(), current);
  const repaid = await request(repayPath, { member: "mom", method: "PATCH", body: repaymentEdit });
  assert.equal(repaid.status, 200);
  const saved = await repaid.json() as import("../shared/debts.ts").Debt;
  assert.equal(saved.remainingBalance, "410.1");
  assert.deepEqual(saved.repayments[0].corrections[0].previousValues, { original: { amount: "100", currency: "LBP" }, repaidOn: "2026-04-13" });
  assert.deepEqual(await readWorkspaceViews(request, paths), before);
  await db.prepare("UPDATE household_members SET active = 0 WHERE id = 'dad'").run();
  assert.equal((await correct("dad", { ...change, revision: 1 })).status, 403);
  assert.equal((await request(repayPath, { member: "dad", method: "PATCH", body: repaymentEdit })).status, 403);
});

test("Debt Corrections recheck balance, compatible terms, and reviewed revisions at the atomic write", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const input = { otherParty: "Maya", direction: "we-owe", amount: "300", currency: "USD", revision: 0 };
  const created = await request("debts", { member: "mom", method: "POST", body: input });
  assert.equal(created.status, 201);
  const { id } = await created.json() as { id: string };
  const path = `debts/${id}`;
  const repay = (amount: string) => request(`${path}/repayments`, {
    member: "dad", method: "POST", body: { amount, repaidOn: "2026-04-12", currency: "USD", direction: "we-owe" },
  });

  const termsRace = await duringBatchWrite(db, delayed => delayed(path, { member: "mom", method: "PATCH", body: { ...input, currency: "LBP" } }),
    () => repay("100"), { changeStatus: 201 });
  assert.equal(termsRace.status, 409);
  assert.deepEqual(await termsRace.json(), { error: "debt-repayment-terms-locked" });
  const amountRace = await duringBatchWrite(db, delayed => delayed(path, { member: "mom", method: "PATCH", body: { ...input, amount: "120" } }),
    () => repay("25"), { changeStatus: 201 });
  assert.equal(amountRace.status, 409);
  assert.deepEqual(await amountRace.json(), { error: "debt-correction-below-repaid" });
  const current = await (await request(path, { member: "viewer" })).json() as import("../shared/debts.ts").Debt;
  assert.equal(current.remainingBalance, "175");
  assert.equal(current.currency, "USD");
  assert.deepEqual(current.corrections, []);

  const target = current.repayments.find(entry => entry.amount === "100")!;
  const repaymentPath = `${path}/repayments/${target.id}`;
  const patch = (amount: string, revision = 0) => ({ member: "dad", method: "PATCH", body: { amount, repaidOn: target.repaidOn, revision } });
  const repaymentRace = await duringBatchWrite(db, delayed => delayed(repaymentPath, patch("250")), () => repay("100"), { changeStatus: 201 });
  assert.equal(repaymentRace.status, 409);
  assert.deepEqual(await repaymentRace.json(), { error: "debt-repayment-over-balance" });
  const results = await Promise.all([request(repaymentPath, patch("80")), request(repaymentPath, patch("90"))]);
  assert.deepEqual(results.map(response => response.status).sort(), [200, 409]);
  const latest = await (await request(path, { member: "viewer" })).json() as import("../shared/debts.ts").Debt;
  const corrected = latest.repayments.find(entry => entry.id === target.id)!;
  assert.equal(corrected.corrections.length, 1);
  assert.equal(corrected.revision, 1);
  assert.equal(corrected.corrections[0].previousValues.original?.amount, "100");
  assert.equal(latest.remainingBalance, corrected.amount === "80" ? "95" : "85");
});

test("A failed Debt Correction rolls back its audited previous values", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const original = { otherParty: "Karim", direction: "we-owe", amount: "300", currency: "USD", revision: 0 };
  const created = await request("debts", { member: "mom", method: "POST", body: original });
  assert.equal(created.status, 201);
  const debt = await created.json() as import("../shared/debts.ts").Debt;
  const key = crypto.randomUUID();
  const path = `debts/${debt.id}`;
  const correct = () => request(path, { member: "mom", method: "PATCH", submissionId: key, body: { ...original, amount: "280" } });
  await db.prepare(`CREATE TRIGGER fail_debt_correction BEFORE UPDATE ON debts BEGIN
    SELECT RAISE(ABORT, 'simulated update failure');
  END`).run();
  assert.equal((await correct()).status, 500);
  assert.deepEqual(await (await request(path, { member: "viewer" })).json(), debt);
  assert.deepEqual(await (await request(`${path}/corrections/submissions/${key}`, { member: "mom" })).json(), { debt, saved: false });
  await db.prepare("DROP TRIGGER fail_debt_correction").run();
  assert.equal((await correct()).status, 200);
  const saved = await (await request(path, { member: "viewer" })).json() as import("../shared/debts.ts").Debt;
  assert.equal(saved.remainingBalance, "280");
  assert.equal(saved.corrections.length, 1);
});

test("Reviewing an uncertain Debt Correction reads the receipt and current Debt in one snapshot", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const original = { otherParty: "Karim", direction: "we-owe", amount: "300", currency: "USD", revision: 0 };
  const created = await request("debts", { member: "mom", method: "POST", body: original });
  assert.equal(created.status, 201);
  const { id } = await created.json() as { id: string };
  const key = crypto.randomUUID();
  const path = `debts/${id}`;
  const write = () => request(path, { member: "mom", method: "PATCH", submissionId: key, body: { ...original, amount: "280" } });
  let wrote = false;
  const racingDb = new Proxy(db, {
    get(target, operation) {
      if (operation === "prepare") return (sql: string) => {
        const statement = target.prepare(sql);
        return new Proxy(statement, {
          get(prepared, method) {
            if (method === "bind") return (...values: unknown[]) => {
              const bound = prepared.bind(...values);
              return new Proxy(bound, {
                get(query, call) {
                  if (call === "all") return async () => {
                    // The uncertain write arrives just before the public review reads the Debt rows.
                    if (!wrote) {
                      wrote = true;
                      assert.equal((await write()).status, 200);
                    }
                    return query.all();
                  };
                  const value = Reflect.get(query, call);
                  return typeof value === "function" ? value.bind(query) : value;
                },
              });
            };
            const value = Reflect.get(prepared, method);
            return typeof value === "function" ? value.bind(prepared) : value;
          },
        });
      };
      const value = Reflect.get(target, operation);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const response = await localRequests(racingDb)(`${path}/corrections/submissions/${key}`, { member: "mom" });
  assert.equal(response.status, 200);
  assert.equal(wrote, true);
  const review = await response.json() as { debt: import("../shared/debts.ts").Debt; saved: boolean };
  assert.equal(review.debt.remainingBalance, "280");
  assert.equal(review.saved, true);
});

test("Deleting the final Debt Repayment reopens the Debt and removes only the deleted repayment and its history", async t => {
  const request = localRequests(await testHousehold(t));
  const draft = { otherParty: "Maya", direction: "we-owe", amount: "300", currency: "USD" };
  const create = await request("debts", { member: "mom", method: "POST", body: draft });
  assert.equal(create.status, 201);
  const { id } = await create.json() as { id: string };
  const path = `debts/${id}`;
  const record = async (amount: string, repaidOn: string, submissionId = crypto.randomUUID()) => {
    const response = await request(`${path}/repayments`, { member: "mom", method: "POST", submissionId, body: { amount, repaidOn } });
    assert.equal(response.status, 201);
    return response.json() as Promise<import("../shared/debts.ts").Debt>;
  };
  const debtCorrection = await request(path, { member: "dad", method: "PATCH", body: { ...draft, otherParty: "Lina", revision: 0 } });
  assert.equal(debtCorrection.status, 200);
  const first = (await record("210", "2026-04-12")).repayments[0];
  const firstCorrection = await request(`${path}/repayments/${first.id}`, { member: "dad", method: "PATCH",
    body: { amount: "200", repaidOn: first.repaidOn, revision: first.revision },
  });
  assert.equal(firstCorrection.status, 200);
  const finalKey = crypto.randomUUID();
  const remaining = await record("90", "2026-04-13", finalKey);
  const final = remaining.repayments[0];
  const repaymentPath = `${path}/repayments/${final.id}`;
  const correct = await request(repaymentPath, { member: "dad", method: "PATCH", body: { amount: "100", repaidOn: "2026-04-13", revision: final.revision } });
  assert.equal(correct.status, 200);
  const settled = await correct.json() as import("../shared/debts.ts").Debt;
  assert.equal(settled.remainingBalance, "0");
  assert.equal(settled.repayments[0].corrections.length, 1);

  const deletion = await request(repaymentPath, { member: "dad", method: "DELETE", body: {
    revision: settled.repayments[0].revision, debtRevision: settled.revision,
  } });
  assert.equal(deletion.status, 200);
  const { debt } = await deletion.json() as { debt: import("../shared/debts.ts").Debt };
  assert.equal(debt.remainingBalance, "100");
  assert.deepEqual(debt.repayments, settled.repayments.slice(1));
  assert.equal(debt.repayments[0].corrections.length, 1);
  assert.deepEqual(debt.corrections, settled.corrections);
  assert.equal(debt.corrections.length, 1);
  assert.deepEqual(await (await request(path, { member: "viewer" })).json(), debt);
  assert.equal((await request(repaymentPath, { member: "mom", method: "PATCH", body: { amount: "95", repaidOn: "2026-04-13", revision: 1 } })).status, 404);
  assert.equal((await request(`${path}/repayments`, { member: "mom", method: "POST", submissionId: finalKey, body: { amount: "90", repaidOn: "2026-04-13" } })).status, 409);
  const submissionReview = await request(`${path}/repayments/submissions/${finalKey}`, { member: "mom" });
  assert.equal(submissionReview.status, 410);
  assert.deepEqual(await submissionReview.json(), { error: "debt-submission-deleted" });
  assert.deepEqual(await (await request(path, { member: "viewer" })).json(), debt);
});

test("Deleting a Debt removes its records together and leaves Wallet Balances and all financial reports intact", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const invitation = "5b".repeat(32);
  await addPilotInvitation(db, invitation, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token: invitation } })).status, 200);
  const month = "2026-04";
  assert.equal((await request("expenses", { member: "mom", method: "POST", body: {
    amount: "20", currency: "USD", category: "groceries", paidOn: "2026-04-12", payerId: "mom",
  } })).status, 201);
  assert.equal((await request("income", { member: "dad", method: "POST", body: {
    amount: "50", currency: "USD", category: "income-salary", receivedOn: "2026-04-12",
  } })).status, 201);
  assert.equal((await request(`monthly-budgets?month=${month}`, { member: "mom", method: "PATCH", body: {
    overallLimit: "100", revision: 0,
  } })).status, 200);
  assert.equal((await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(), body: [
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "500", isDefault: true },
  ] })).status, 200);
  const paths = ["wallets", "transactions", `transactions?month=${month}`, `expenses?month=${month}`, `income?month=${month}`, `monthly-budgets?month=${month}`];
  const draft = { otherParty: "Maya", direction: "owed-to-us", amount: "350", currency: "USD" };
  const someOtherDebt = await request("debts", { member: "mom", method: "POST", body: { ...draft, otherParty: "Karim" } });
  assert.equal(someOtherDebt.status, 201);
  const kept = await someOtherDebt.json() as Debt;
  const keptPayment = await request(`debts/${kept.id}/repayments`, { member: "mom", method: "POST", body: { amount: "20", repaidOn: "2026-04-13" } });
  assert.equal(keptPayment.status, 201);
  const keptWithRepayment = await keptPayment.json() as Debt;
  const key = crypto.randomUUID();
  const save = () => request("debts", { member: "mom", method: "POST", submissionId: key, body: draft });
  const created = await save();
  assert.equal(created.status, 201);
  const { id } = await created.json() as Debt;
  const path = `debts/${id}`;
  const correctedDebt = await request(path, { member: "dad", method: "PATCH", body: { ...draft, otherParty: "Lina", revision: 0 } });
  assert.equal(correctedDebt.status, 200);
  const repaid = await request(`${path}/repayments`, { member: "mom", method: "POST", body: { amount: "100", repaidOn: "2026-04-14" } });
  assert.equal(repaid.status, 201);
  const repayment = (await repaid.json() as Debt).repayments[0];
  const repaymentPath = `${path}/repayments/${repayment.id}`;
  const corrected = await request(repaymentPath, { member: "dad", method: "PATCH", body: { amount: "90", repaidOn: repayment.repaidOn, revision: 0 } });
  assert.equal(corrected.status, 200);
  const debt = await corrected.json() as Debt;
  assert.equal(debt.corrections.length, 1);
  assert.equal(debt.repayments[0].corrections.length, 1);
  const before = await readWorkspaceViews(request, paths);
  const remove = (member?: string) => request(path, { member, method: "DELETE", body: debtDeletionReview(debt) });
  const removeRepayment = (member: string) => request(repaymentPath, { member, method: "DELETE", body: repaymentDeletionReview(debt, debt.repayments[0]) });

  assert.equal((await remove()).status, 401);
  assert.equal((await remove("viewer")).status, 403);
  assert.equal((await removeRepayment("viewer")).status, 403);
  assert.equal((await remove("pilot-other")).status, 404);
  assert.equal((await removeRepayment("pilot-other")).status, 404);
  await db.prepare("UPDATE household_members SET active = 0 WHERE id = 'dad'").run();
  assert.equal((await remove("dad")).status, 403);
  assert.equal((await removeRepayment("dad")).status, 403);

  const keptRepayment = keptWithRepayment.repayments[0];
  const cleared = await request(`debts/${kept.id}/repayments/${keptRepayment.id}`, { member: "mom", method: "DELETE",
    body: repaymentDeletionReview(keptWithRepayment, keptRepayment),
  });
  assert.equal(cleared.status, 200);
  assert.deepEqual(await cleared.json(), { deleted: true, debt: kept });
  assert.deepEqual(await readWorkspaceViews(request, paths), before);

  const deleted = await remove("mom");
  assert.equal(deleted.status, 200);
  assert.deepEqual(await deleted.json(), { deleted: true });
  assert.equal((await request(path, { member: "viewer" })).status, 404);
  assert.equal((await removeRepayment("mom")).status, 404);
  assert.equal((await save()).status, 409);
  const submissionReview = await request(`debts/submissions/${key}`, { member: "mom" });
  assert.equal(submissionReview.status, 410);
  assert.deepEqual(await submissionReview.json(), { error: "debt-submission-deleted" });
  assert.deepEqual(await (await request("debts", { member: "viewer" })).json(), [kept]);
  assert.deepEqual(await readWorkspaceViews(request, paths), before);
});

test("Debt deletion rejects concurrent changes to the reviewed record and repayment collection", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const input = { otherParty: "Maya", direction: "owed-to-us", amount: "100", currency: "USD" };
  const created = await request("debts", { member: "mom", method: "POST", body: input });
  assert.equal(created.status, 201);
  const original = await created.json() as Debt;
  const path = `debts/${original.id}`;
  const pay = () => request(`${path}/repayments`, { member: "mom", method: "POST", body: { amount: "20", repaidOn: "2026-04-14" } });

  // Run the competing operation after the deletion reads its review and before its guarded statement reaches D1.
  function delayedDelete(change: () => Promise<Response>, expected: number) {
    return localRequests(new Proxy(db, {
      get(target, key) {
        if (key === "batch") return async (statements: D1PreparedStatement[]) => {
          assert.equal((await change()).status, expected);
          return target.batch(statements);
        };
        if (key === "prepare") return (sql: string) => {
          const statement = target.prepare(sql);
          if (!sql.startsWith("DELETE FROM debts")) return statement;
          return { bind: (...values: unknown[]) => ({
            async run() {
              assert.equal((await change()).status, expected);
              return statement.bind(...values).run();
            },
          }) };
        };
        const value = Reflect.get(target, key);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }));
  }
  const remove = (from: typeof request, debt: Debt) => from(path, { member: "dad", method: "DELETE", body: debtDeletionReview(debt) });
  assert.equal((await remove(delayedDelete(pay, 201), original)).status, 409);
  const withRepayment = await (await request(path, { member: "viewer" })).json() as Debt;
  assert.equal(withRepayment.repayments.length, 1);
  const repayment = withRepayment.repayments[0];
  const repaymentPath = `${path}/repayments/${repayment.id}`;
  const changeRepayment = () => request(repaymentPath, { member: "mom", method: "PATCH",
    body: { amount: "30", repaidOn: repayment.repaidOn, revision: repayment.revision },
  });
  assert.equal((await remove(delayedDelete(changeRepayment, 200), withRepayment)).status, 409);
  const afterCorrection = await (await request(path, { member: "viewer" })).json() as Debt;
  assert.equal(afterCorrection.remainingBalance, "70");

  const changeDebt = () => request(path, { member: "mom", method: "PATCH",
    body: { ...input, otherParty: "Lina", revision: afterCorrection.revision },
  });
  const staleRepayment = await delayedDelete(changeDebt, 200)(repaymentPath, { member: "dad", method: "DELETE",
    body: repaymentDeletionReview(afterCorrection, afterCorrection.repayments[0]),
  });
  assert.equal(staleRepayment.status, 409);
  const latest = await (await request(path, { member: "viewer" })).json() as Debt;
  assert.equal(latest.otherParty, "Lina");
  assert.equal(latest.remainingBalance, "70");
  assert.equal((await remove(request, afterCorrection)).status, 409);
  assert.equal((await remove(request, latest)).status, 200);
});

test("Failed Debt deletion rolls back its repayments, history, and deletion receipt", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const draft = { otherParty: "Maya", direction: "we-owe", amount: "100", currency: "USD" };
  const key = crypto.randomUUID();
  const save = () => request("debts", { member: "mom", method: "POST", submissionId: key, body: draft });
  const created = await save();
  assert.equal(created.status, 201);
  const { id } = await created.json() as Debt;
  const path = `debts/${id}`;
  const repaid = await request(`${path}/repayments`, { member: "dad", method: "POST", body: { amount: "100", repaidOn: "2026-04-14" } });
  assert.equal(repaid.status, 201);
  const repayment = (await repaid.json() as Debt).repayments[0];
  const repaymentPath = `${path}/repayments/${repayment.id}`;
  const corrected = await request(repaymentPath, { member: "dad", method: "PATCH", body: { amount: "90", repaidOn: repayment.repaidOn, revision: 0 } });
  assert.equal(corrected.status, 200);
  const debt = await corrected.json() as Debt;
  const remove = () => request(path, { member: "mom", method: "DELETE", body: debtDeletionReview(debt) });
  await db.prepare(`CREATE TRIGGER fail_debt_removal BEFORE DELETE ON debt_repayments BEGIN
    SELECT RAISE(ABORT, 'simulated repayment deletion failure');
  END`).run();
  assert.equal((await remove()).status, 500);
  assert.deepEqual(await (await request(path, { member: "viewer" })).json(), debt);
  assert.equal((await save()).status, 201);
  await db.prepare("DROP TRIGGER fail_debt_removal").run();
  assert.equal((await remove()).status, 200);
  assert.equal((await save()).status, 409);
});

test("A failed updated-balance read rolls repayment deletion and its Corrections back", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const created = await request("debts", { member: "mom", method: "POST", body: {
    otherParty: "Maya", direction: "we-owe", amount: "100", currency: "USD",
  } });
  const { id } = await created.json() as Debt;
  const path = `debts/${id}`;
  const paid = await request(`${path}/repayments`, { member: "dad", method: "POST", body: { amount: "100", repaidOn: "2026-04-14" } });
  const { id: repaymentId } = (await paid.json() as Debt).repayments[0];
  const repaymentPath = `${path}/repayments/${repaymentId}`;
  const corrected = await request(repaymentPath, { member: "dad", method: "PATCH", body: { amount: "90", repaidOn: "2026-04-14", revision: 0 } });
  assert.equal(corrected.status, 200);
  const debt = await corrected.json() as Debt;
  assert.equal(debt.repayments[0].corrections.length, 1);
  const brokenReadDb = new Proxy(db, {
    get(target, key) {
      if (key === "batch") return (statements: D1PreparedStatement[]) =>
        target.batch([statements[0], target.prepare("SELECT json('invalid JSON')")]);
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const body = repaymentDeletionReview(debt, debt.repayments[0]);
  const rejected = await localRequests(brokenReadDb)(repaymentPath, { member: "dad", method: "DELETE", body });
  assert.equal(rejected.status, 500);
  assert.deepEqual(await (await request(path, { member: "viewer" })).json(), debt);
  const deleted = await request(repaymentPath, { member: "dad", method: "DELETE", body });
  assert.equal(deleted.status, 200);
  assert.equal((await deleted.json() as { debt: Debt }).debt.remainingBalance, "100");
});

test("The Workspace open Debt count follows settlement, reopening and deletion across both directions", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const count = (member?: string) => request("debts/open-count", { member });
  const expectCount = async (expected: number, member = "viewer") => {
    const response = await count(member);
    assert.equal(response.status, 200);
    const summary = await response.json() as { count: number; workspaceId: string };
    assert.equal(summary.count, expected);
    assert.ok(summary.workspaceId);
  };
  assert.equal((await count()).status, 401);
  await expectCount(0);

  const create = async (otherParty: string, direction: string, amount: string, currency = "USD", member = "mom") => {
    const response = await request("debts", { member, method: "POST", body: { otherParty, direction, amount, currency } });
    assert.equal(response.status, 201);
    return response.json() as Promise<Debt>;
  };
  const repay = async (debt: Debt, amount: string) => {
    const response = await request(`debts/${debt.id}/repayments`, { member: "dad", method: "POST",
      body: { amount, repaidOn: "2026-04-13" } });
    assert.equal(response.status, 201);
    return response.json() as Promise<Debt>;
  };
  const borrowing = await create("Maya", "we-owe", "300");
  const lend = await create("Karim", "owed-to-us", "999999999999.99", "LBP");
  const lastPiaster = await repay(lend, "999999999999.98");
  assert.equal(lastPiaster.remainingBalance, "0.01");
  await repay(await create("Lina", "we-owe", "50"), "50");
  await expectCount(2);
  await expectCount(2, "mom");
  await expectCount(2, "dad");

  const token = "5c".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).status, 200);
  await expectCount(0, "pilot-other");
  await create("Other Debt", "we-owe", "100", "USD", "pilot-other");
  await expectCount(1, "pilot-other");
  await expectCount(2);

  const settled = await repay(borrowing, "300");
  await expectCount(1);
  const repayment = settled.repayments[0];
  const repaymentPath = `debts/${borrowing.id}/repayments/${repayment.id}`;
  const corrected = await request(repaymentPath, { member: "dad", method: "PATCH",
    body: { amount: "280", repaidOn: repayment.repaidOn, revision: repayment.revision } });
  assert.equal(corrected.status, 200);
  await expectCount(2);

  const settledAgain = await repay(await corrected.json() as Debt, "20");
  await expectCount(1);
  const final = settledAgain.repayments.find(entry => entry.amount === "20")!;
  const removed = await request(`debts/${borrowing.id}/repayments/${final.id}`, { member: "mom", method: "DELETE",
    body: repaymentDeletionReview(settledAgain, final) });
  assert.equal(removed.status, 200);
  await expectCount(2);

  for (const debt of [lastPiaster, (await removed.json() as { debt: Debt }).debt]) {
    const response = await request(`debts/${debt.id}`, { member: "mom", method: "DELETE", body: debtDeletionReview(debt) });
    assert.equal(response.status, 200);
  }
  await expectCount(0);
  await expectCount(1, "pilot-other");
  await db.prepare("UPDATE household_members SET active = 0 WHERE id = 'viewer'").run();
  assert.equal((await count("viewer")).status, 403);
});

test("Workspace members can review exact Savings Goal targets before Wallet setup", async t => {
  const request = localRequests(await testHousehold(t));
  const submissionId = crypto.randomUUID();
  const draft = { name: "  Family trip ", targetAmount: "١٬٢٥٠٫٠٥", currency: "USD", deadline: "2020-02-29" };
  const save = (member: string, body = draft) => request("savings-goals", { member, method: "POST", body, submissionId });
  assert.equal((await request("savings-goals")).status, 401);
  assert.deepEqual(await (await request("savings-goals", { member: "viewer" })).json(), {
    goals: [], fundingCurrencies: [], trackingActive: false,
  });
  assert.equal((await save("viewer")).status, 403);
  for (const [body, error] of [
    [{ targetAmount: "0" }, "amount"], [{ targetAmount: "-2" }, "amount"], [{ targetAmount: "5.001" }, "amount"],
    [{ targetAmount: "1e3" }, "amount"], [{ targetAmount: 10 }, "amount"], [{ currency: "EUR" }, "currency"],
    [{ name: " " }, "goal-name"], [{ deadline: "2026-02-29" }, "goal-deadline"],
  ] as const) {
    const response = await save("mom", { ...draft, ...body } as typeof draft);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error });
  }
  const creation = await save("dad");
  assert.equal(creation.status, 201);
  const goal = await creation.json() as { id: string };
  assert.ok(goal.id);
  assert.deepEqual(goal, {
    id: goal.id, name: "Family trip", targetAmount: "1250.05", currency: "USD",
    deadline: "2020-02-29", savedAmount: "0", revision: 0,
  });
  assert.deepEqual(await (await save("dad")).json(), goal);
  assert.equal((await save("dad", { ...draft, name: "Another trip" })).status, 409);
  const lbp = await request("savings-goals", { member: "mom", method: "POST", submissionId: crypto.randomUUID(),
    body: { name: "New fridge", targetAmount: "999999999999.99", currency: "LBP" } });
  assert.equal(lbp.status, 201);
  const secondGoal = await lbp.json() as { targetAmount: string; deadline: string | null };
  assert.equal(secondGoal.targetAmount, "999999999999.99");
  assert.equal(secondGoal.deadline, null);
  const overview = await (await request("savings-goals", { member: "viewer" })).json() as { goals: unknown[]; trackingActive: boolean };
  assert.equal(overview.trackingActive, false);
  assert.equal(overview.goals.length, 2);
  assert.ok(overview.goals.some(entry => JSON.stringify(entry) === JSON.stringify(goal)));
});

test("Savings Goal edits preserve Workspace isolation and require current write access", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const goals = "savings-goals";
  const create = (member: string) => request(goals, { member, method: "POST", submissionId: crypto.randomUUID(),
    body: { name: "School fees", targetAmount: "200", currency: "USD", deadline: "2025-09-01" } });
  const { id } = await (await create("mom")).json() as { id: string };
  const path = `${goals}/${id}`;
  const draft = { name: "Tuition", targetAmount: "20000000.25", currency: "LBP", deadline: null as string | null, revision: 0 };
  const edit = (member: string, body = draft) => request(path, { member, method: "PATCH", body });

  const token = "a1".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).status, 200);
  assert.deepEqual(await (await request(goals, { member: "pilot-other" })).json(), {
    goals: [], fundingCurrencies: [], trackingActive: false,
  });
  assert.equal((await create("pilot-other")).status, 201);
  assert.equal((await edit("pilot-other")).status, 404);
  assert.equal((await edit("viewer")).status, 403);
  assert.equal((await edit("dad", { ...draft, targetAmount: "0" })).status, 400);
  const edited = await edit("dad");
  assert.equal(edited.status, 200);
  const { revision: _, ...fields } = draft;
  const expected = { id, ...fields, revision: 1, savedAmount: "0" };
  assert.deepEqual(await edited.json(), expected);
  assert.equal((await edit("mom")).status, 409);
  const addedDeadline = await edit("mom", { ...draft, revision: 1, deadline: "2040-02-29" });
  assert.equal(addedDeadline.status, 200);

  const activation = await request("wallets/activate", { member: "mom", method: "POST", submissionId: crypto.randomUUID(),
    body: [{ name: "USD Cash", currency: "USD", type: "cash", openingBalance: "100", isDefault: true }] });
  assert.equal(activation.status, 200);
  assert.deepEqual(await (await request(goals, { member: "viewer" })).json(), {
    goals: [{ ...expected, revision: 2, deadline: "2040-02-29" }], fundingCurrencies: ["USD"], trackingActive: true,
  });
  assert.equal((await create("dad")).status, 201);

  await db.prepare("UPDATE household_members SET workspace_role = 'viewer' WHERE id = 'dad'").run();
  assert.equal((await edit("dad", { ...draft, revision: 2 })).status, 403);
  assert.equal((await request(goals, { member: "dad" })).status, 200);
  await db.prepare("UPDATE household_members SET active = 0 WHERE id = 'dad'").run();
  assert.equal((await request(goals, { member: "dad" })).status, 403);
  assert.equal((await create("dad")).status, 403);
  assert.equal((await edit("dad", { ...draft, revision: 2 })).status, 403);
});

test("Savings Contributions share exact Wallet capacity across goals and can be safely retried", async t => {
  const request = localRequests(await testHousehold(t));
  const write = (path: string, body: object, member = "mom", submissionId: string = crypto.randomUUID()) =>
    request(path, { member, method: "POST", body, submissionId });
  const activation = await write("wallets/activate", [
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "500", isDefault: true },
    { name: "Bank", currency: "USD", type: "bank", openingBalance: "200", isDefault: false },
    { name: "Lira", currency: "LBP", type: "cash", openingBalance: "90000000.25", isDefault: true },
  ]);
  assert.equal(activation.status, 200);
  const { wallets } = await activation.json() as import("../shared/wallets.ts").WalletOverview;
  const wallet = (name: string) => wallets.find(entry => entry.name === name)!;
  const create = async (name: string, currency = "USD", targetAmount = "180") => {
    const response = await write("savings-goals", { name, currency, targetAmount });
    assert.equal(response.status, 201);
    return await response.json() as import("../shared/savings-goals.ts").SavingsGoal;
  };
  const trip = await create("Trip");
  const school = await create("School");
  const lira = await create("School in Lira", "LBP", "90000000.25");
  const contributions = (id: string) => `savings-goals/${id}/contributions`;
  const fund = (goal: typeof trip, walletId: string, amount: string, member?: string, key?: string) =>
    write(contributions(goal.id), { walletId, amount, currency: goal.currency, recordedAt: "2001-01-01T00:00:00.000Z" }, member, key);
  const reports = ["transactions", "income?month=2026-12", "expenses?month=2026-12", "monthly-budgets?month=2026-12"];
  const read = async (path: string) => {
    const response = await request(path, { member: "viewer" });
    assert.equal(response.status, 200, path);
    return response.json();
  };
  const before = await Promise.all(reports.map(read));
  assert.equal((await fund(trip, wallet("Cash").id, "200")).status, 201);
  assert.equal((await fund(school, wallet("Cash").id, "150", "dad")).status, 201);
  const review = await read(contributions(trip.id)) as import("../shared/savings-goals.ts").SavingsContributionReview;
  assert.equal(review.currency, "USD");
  assert.deepEqual(review.wallets, [
    { id: wallet("Bank").id, name: "Bank", available: "200" },
    { id: wallet("Cash").id, name: "Cash", available: "150" },
  ]);
  assert.equal((await fund(trip, wallet("Lira").id, "1")).status, 409);
  assert.equal((await fund(trip, wallet("Cash").id, "0")).status, 400);
  assert.equal((await fund(trip, wallet("Cash").id, "150.01")).status, 409);
  assert.equal((await fund(trip, wallet("Cash").id, "75.01", "viewer")).status, 403);
  const keys = [crypto.randomUUID(), crypto.randomUUID()];
  const started = Date.now();
  const race = await Promise.all(keys.map(key => fund(trip, wallet("Cash").id, "١٠٠٫٠١", "dad", key)));
  assert.deepEqual(race.map(result => result.status).sort(), [201, 409]);
  const winner = race.findIndex(response => response.status === 201);
  const saved = await race[winner].json() as import("../shared/savings-goals.ts").SavingsActivityEntry;
  const retried = await fund(trip, wallet("Cash").id, "100.01", "dad", keys[winner]);
  assert.deepEqual(await retried.json(), saved);
  assert.equal((await request(`${contributions(trip.id)}/submissions/${keys[winner]}`, { member: "viewer" })).status, 403);
  const receipt = await request(`${contributions(trip.id)}/submissions/${keys[winner]}`, { member: "dad" });
  assert.deepEqual(await receipt.json(), { contribution: saved });
  assert.ok(Date.parse(saved.recordedAt) >= started - 1);
  assert.equal(saved.recordedBy.id, "dad");
  assert.deepEqual(saved.wallet, { id: wallet("Cash").id, name: "Cash" });
  assert.equal((await fund(trip, wallet("Cash").id, "49.99")).status, 201);
  assert.equal((await fund(trip, wallet("Bank").id, "25.25")).status, 201);
  const staleCurrency = await write(contributions(lira.id), { walletId: wallet("Lira").id, amount: "1", currency: "USD" });
  assert.equal(staleCurrency.status, 409);
  assert.deepEqual(await staleCurrency.json(), { error: "goal-currency-changed" });
  assert.equal((await fund(lira, wallet("Lira").id, "90,000,000.25")).status, 201);
  const overview = await read("savings-goals") as import("../shared/savings-goals.ts").SavingsGoals;
  assert.equal(overview.goals.find((goal: typeof trip) => goal.id === trip.id)?.savedAmount, "375.25");
  assert.equal(overview.goals.find((goal: typeof lira) => goal.id === lira.id)?.savedAmount, "90000000.25");
  const edit = (currency: string, targetAmount: string) => request(`savings-goals/${trip.id}`, {
    member: "dad", method: "PATCH", body: { name: "Trip", currency, targetAmount, revision: trip.revision },
  });
  assert.equal((await edit("LBP", "400")).status, 409);
  const edited = await edit("USD", "400");
  assert.equal(edited.status, 200);
  assert.equal((await edited.json() as typeof trip).savedAmount, "375.25");
  const history = await read(contributions(trip.id)) as import("../shared/savings-goals.ts").SavingsContributionReview;
  assert.equal(history.contributions.length, 4);
  assert.deepEqual(history.earmarks, [
    { wallet: { id: wallet("Bank").id, name: "Bank" }, amount: "25.25" },
    { wallet: { id: wallet("Cash").id, name: "Cash" }, amount: "350" },
  ]);
  assert.deepEqual(await Promise.all(reports.map(read)), before);
  const after = await read("wallets") as import("../shared/wallets.ts").WalletOverview;
  assert.deepEqual(after.wallets.map(({ name, balance }: { name: string; balance: string }) => [name, balance]), [["Bank", "200"], ["Cash", "500"], ["Lira", "90000000.25"]]);
});

test("Savings Contributions prevent Wallet retirement and stay private to their Workspace", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const save = (path: string, body: object, member = "mom", method = "POST", send = request) =>
    send(path, { member, method, body, submissionId: crypto.randomUUID() });
  const setup = await save("wallets/activate", [
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "200", isDefault: true },
    { name: "Spare", currency: "USD", type: "bank", openingBalance: "30", isDefault: false },
    { name: "Empty", currency: "USD", type: "cash", openingBalance: "0", isDefault: false },
    { name: "Race Wallet", currency: "USD", type: "cash", openingBalance: "0", isDefault: false },
  ]);
  assert.equal(setup.status, 200);
  const { wallets: [cash, empty, raceWallet, spare] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const created = await save("savings-goals", { name: "Reserve", currency: "USD", targetAmount: "100" });
  const goal = await created.json() as import("../shared/savings-goals.ts").SavingsGoal;
  const path = `savings-goals/${goal.id}/contributions`;
  const fund = (walletId: string, member = "dad") => save(path, { walletId, amount: "20", currency: "USD" }, member);
  const previewPath = (id: string) => `wallets/${id}/deletion`;
  const preview = async (id: string) => {
    const response = await request(previewPath(id), { member: "mom" });
    assert.equal(response.status, 200);
    return await response.json() as import("../shared/wallets.ts").WalletDeletionPreview;
  };
  const cashReview = await preview(cash.id);
  const prevented = await duringBatchWrite(db, delayed => save(previewPath(cash.id), { reviewToken: cashReview.reviewToken }, "mom", "DELETE", delayed),
    () => fund(cash.id), { changeStatus: 201 });
  assert.equal(prevented.status, 409);
  assert.deepEqual(await prevented.json(), { error: "wallet-savings-earmarked" });
  assert.equal((await request(previewPath(cash.id), { member: "mom" })).status, 409);
  assert.equal((await save(`wallets/${cash.id}`, { revision: cash.revision }, "mom", "DELETE")).status, 409);

  const retired = await preview(spare.id);
  const outcomes = await Promise.all([
    save(previewPath(spare.id), { reviewToken: retired.reviewToken }, "mom", "DELETE"),
    fund(spare.id),
  ]);
  assert.equal(outcomes.filter(response => response.ok).length, 1);
  assert.equal(outcomes.find(response => !response.ok)?.status, 409);

  assert.equal((await save(`wallets/${empty.id}/archive`, { revision: empty.revision, archived: true }, "mom", "PATCH")).status, 200);
  assert.equal((await fund(empty.id)).status, 409);
  const racingArchive = await duringBatchWrite(db, delayed =>
    save(`wallets/${raceWallet.id}/archive`, { revision: raceWallet.revision, archived: true }, "mom", "PATCH", delayed), async () => {
    const income = await save("income", { walletId: raceWallet.id, amount: "25", currency: "USD", receivedOn: raceWallet.openingDate,
      category: "income-salary", includedInOpeningBalance: false }, "dad");
    assert.equal(income.status, 201);
    assert.equal((await fund(raceWallet.id)).status, 201);
    return save("expenses", { walletId: raceWallet.id, amount: "25", currency: "USD", paidOn: raceWallet.openingDate,
      category: "groceries", payerId: "dad", includedInOpeningBalance: false }, "dad");
  }, { readBatches: 1, changeStatus: 201 });
  assert.equal(racingArchive.status, 409);
  assert.deepEqual(await racingArchive.json(), { error: "wallet-savings-earmarked" });
  const expense = await save("expenses", { walletId: cash.id, amount: "200", currency: "USD", paidOn: cash.openingDate,
    category: "savings", payerId: "dad", includedInOpeningBalance: false }, "dad");
  assert.equal(expense.status, 201);
  const balance = await request(`wallets/${cash.id}`, { member: "viewer" });
  assert.equal((await balance.json() as import("../shared/wallets.ts").Wallet).balance, "0");
  const archive = await save(`wallets/${cash.id}/archive`, { revision: cash.revision, archived: true }, "mom", "PATCH");
  assert.equal(archive.status, 409);
  assert.deepEqual(await archive.json(), { error: "wallet-savings-earmarked" });
  const history = await request(`transactions?month=${cash.openingDate.slice(0, 7)}`, { member: "viewer" });
  assert.equal((await history.json() as TransactionHistoryPage).summary.netCashFlow, "-200.00");

  const token = "a2".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await save("pilot-invitations/accept", { token }, "pilot-other")).status, 200);
  assert.equal((await request(path, { member: "pilot-other" })).status, 404);
  assert.equal((await fund(cash.id, "pilot-other")).status, 404);
  const foreign = await save("wallets/activate", [{ name: "Foreign cash", currency: "USD", type: "cash", openingBalance: "100", isDefault: true }], "pilot-other");
  assert.equal(foreign.status, 200);
  const { wallets: [foreignWallet] } = await foreign.json() as import("../shared/wallets.ts").WalletOverview;
  assert.equal((await fund(foreignWallet.id)).status, 409);
  const renamed = await save(`wallets/${cash.id}`, { name: "New cash name", revision: cash.revision,
    currency: "USD", openingBalance: "200", isDefault: true, type: "cash" }, "mom", "PATCH");
  assert.equal(renamed.status, 200);
  const details = await request(path, { member: "viewer" });
  const activity = await details.json() as import("../shared/savings-goals.ts").SavingsContributionReview;
  assert.equal(activity.contributions.find(entry => entry.wallet.id === cash.id)?.wallet.name, "Cash");
  assert.equal(activity.earmarks.find(entry => entry.wallet.id === cash.id)?.wallet.name, "New cash name");
  await db.prepare("UPDATE household_members SET active = 0 WHERE id = 'dad'").run();
  assert.equal((await fund(cash.id)).status, 403);
  assert.equal((await request(path, { member: "dad" })).status, 403);
});

test("Savings Releases free exact capacity only from the selected goal and Wallet", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const post = (path: string, body: object, member = "dad", submissionId: string = crypto.randomUUID()) =>
    request(path, { member, method: "POST", body, submissionId });
  const read = async (path: string, member = "viewer") => {
    const response = await request(path, { member });
    assert.equal(response.status, 200, path);
    return response.json();
  };
  const setup = await post("wallets/activate", [
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "500", isDefault: true },
    { name: "Bank", currency: "USD", type: "bank", openingBalance: "100", isDefault: false },
    { name: "Lira", currency: "LBP", type: "cash", openingBalance: "9000000.25", isDefault: true },
  ], "mom");
  assert.equal(setup.status, 200);
  const { wallets: [bank, cash, lira] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const create = async (name: string, currency = "USD") => {
    const response = await post("savings-goals", { name, currency, targetAmount: "200" });
    assert.equal(response.status, 201);
    return response.json() as Promise<import("../shared/savings-goals.ts").SavingsGoal>;
  };
  const trip = await create("Trip");
  const school = await create("School");
  const reserve = await create("Reserve", "LBP");
  const activity = (goalId = trip.id) => `savings-goals/${goalId}/contributions`;
  const releases = (goalId = trip.id) => `savings-goals/${goalId}/releases`;
  const input = (walletId: string, amount: string, currency = "USD") => ({ walletId, amount, currency });
  assert.equal((await post(activity(), input(cash.id, "250.05"))).status, 201);
  assert.equal((await post(activity(school.id), input(cash.id, "100"))).status, 201);
  assert.equal((await post(activity(reserve.id), input(lira.id, "9000000.25", "LBP"))).status, 201);
  const reports = ["transactions", "income?month=2026-12", "expenses?month=2026-12", "monthly-budgets?month=2026-12"];
  const before = await Promise.all(reports.map(path => read(path)));
  assert.equal((await post(releases(), input(cash.id, "1"), "viewer")).status, 403);
  assert.equal((await post(releases(), input(bank.id, "1"))).status, 409);
  assert.equal((await post(releases(), input(cash.id, "250.06"))).status, 409);
  assert.equal((await post(releases(), input(cash.id, "0.001"))).status, 400);
  const stamp = Date.now();
  const partial = await post(releases(), input(cash.id, "٦٠٫٠٥"), "mom");
  assert.equal(partial.status, 201);
  const entry = await partial.json() as { id: string; amount: string; recordedAt: string; recordedBy: { id: string }; wallet: { id: string; name: string } };
  assert.equal(entry.amount, "60.05");
  assert.equal(entry.recordedBy.id, "mom");
  assert.ok(Date.parse(entry.recordedAt) >= stamp - 1);
  assert.deepEqual(entry.wallet, { id: cash.id, name: cash.name });
  const current = await read("savings-goals") as import("../shared/savings-goals.ts").SavingsGoals;
  assert.equal(current.goals.find(goal => goal.id === trip.id)?.savedAmount, "190");
  const review = await read(activity()) as import("../shared/savings-goals.ts").SavingsContributionReview;
  assert.equal(review.wallets.find(wallet => wallet.id === cash.id)?.available, "210");
  assert.deepEqual(review.earmarks, [{ wallet: { id: cash.id, name: "Cash" }, amount: "190" }]);

  const keys = [crypto.randomUUID(), crypto.randomUUID()];
  const competing = await Promise.all(keys.map(key => post(releases(), input(cash.id, "190"), "dad", key)));
  assert.deepEqual(competing.map(response => response.status).sort(), [201, 409]);
  const winner = competing.findIndex(response => response.ok);
  const winnerEntry = await competing[winner].json();
  assert.deepEqual(await (await post(releases(), input(cash.id, "190"), "dad", keys[winner])).json(), winnerEntry);
  assert.deepEqual(await read(`${releases()}/submissions/${keys[winner]}`, "dad"), { release: winnerEntry });
  const updated = await read("savings-goals") as import("../shared/savings-goals.ts").SavingsGoals;
  const releasedGoal = updated.goals.find(goal => goal.id === trip.id);
  assert.equal(releasedGoal?.savedAmount, "0");
  assert.equal(releasedGoal?.currencyLocked, true);
  const history = await read(activity()) as { activity: { kind: string; amount: string }[]; earmarks: unknown[] };
  assert.deepEqual(history.activity.map(({ kind, amount }) => [kind, amount]), [
    ["release", "190"], ["release", "60.05"], ["contribution", "250.05"],
  ]);
  assert.deepEqual(history.earmarks, []);
  assert.equal((await post(releases(school.id), input(cash.id, "100.01"))).status, 409);
  assert.equal((await post(releases(reserve.id), input(lira.id, "9000000.25", "LBP"))).status, 201);
  const snapshot = await read("wallets") as import("../shared/wallets.ts").WalletOverview;
  assert.deepEqual(snapshot.wallets.map(wallet => wallet.balance), ["100", "500", "9000000.25"]);
  assert.deepEqual(await Promise.all(reports.map(path => read(path))), before);
  await db.prepare("UPDATE household_members SET active = 0 WHERE id = 'dad'").run();
  assert.equal((await post(releases(), input(cash.id, "1"))).status, 403);
  assert.equal((await request(activity(), { member: "dad" })).status, 403);
});

test("Savings Releases allow explicit Wallet moves and preserve activity after Wallet retirement", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const write = (path: string, body: object, member = "mom", method = "POST") =>
    request(path, { member, method, body, submissionId: crypto.randomUUID() });
  const setup = await write("wallets/activate", [
    { name: "Bank", currency: "USD", type: "bank", openingBalance: "0", isDefault: true },
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "150", isDefault: false },
    { name: "Spare", currency: "USD", type: "cash", openingBalance: "50", isDefault: false },
  ]);
  assert.equal(setup.status, 200);
  const { wallets: [bank, cash, spare] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const created = await write("savings-goals", { name: "Trip", currency: "USD", targetAmount: "125" });
  assert.equal(created.status, 201);
  const goal = await created.json() as import("../shared/savings-goals.ts").SavingsGoal;
  const path = `savings-goals/${goal.id}`;
  const contribute = (walletId: string, amount: string) => write(`${path}/contributions`, { walletId, amount, currency: "USD" });
  const release = (walletId: string, amount: string, member = "mom") => write(`${path}/releases`, { walletId, amount, currency: "USD" }, member);
  const move = (amount: string) => write("transfers", {
    fromWalletId: cash.id, toWalletId: bank.id, amount, effectiveDate: cash.openingDate, afterOpeningCounts: true, note: null,
  });
  const details = async () => {
    const response = await request(`${path}/contributions`, { member: "viewer" });
    assert.equal(response.status, 200);
    return response.json() as Promise<import("../shared/savings-goals.ts").SavingsContributionReview>;
  };
  const changeArchive = () => write(`wallets/${cash.id}/archive`, { archived: true, revision: cash.revision }, "mom", "PATCH");
  assert.equal((await contribute(cash.id, "125")).status, 201);
  assert.equal((await move("50")).status, 201);
  assert.deepEqual((await details()).earmarks, [{ wallet: { id: cash.id, name: "Cash" }, amount: "125" }]);
  const cashRelease = await release(cash.id, "125", "dad");
  assert.equal(cashRelease.status, 201);
  const cashReleaseEntry = await cashRelease.json() as import("../shared/savings-goals.ts").SavingsActivityEntry;
  assert.equal((await move("100")).status, 201);
  assert.equal((await contribute(bank.id, "125")).status, 201);
  assert.deepEqual((await details()).earmarks, [{ wallet: { id: bank.id, name: "Bank" }, amount: "125" }]);
  assert.equal((await changeArchive()).status, 200);
  assert.equal((await release(cash.id, "0.01")).status, 409);
  const restoreArchivedEarmark = await write(`${path}/activity/${cashReleaseEntry.id}`,
    { walletId: cash.id, amount: "124", currency: "USD", revision: 0 }, "dad", "PATCH");
  assert.equal(restoreArchivedEarmark.status, 409);
  assert.deepEqual(await restoreArchivedEarmark.json(), { error: "wallet-unavailable" });

  assert.equal((await contribute(spare.id, "50")).status, 201);
  const deletion = `wallets/${spare.id}/deletion`;
  assert.equal((await request(deletion, { member: "mom" })).status, 409);
  const spareRelease = await release(spare.id, "50");
  assert.equal(spareRelease.status, 201);
  const spareReleaseEntry = await spareRelease.json() as import("../shared/savings-goals.ts").SavingsActivityEntry;
  const changeCurrency = await write(`wallets/${spare.id}`, {
    name: spare.name, currency: "LBP", openingBalance: "50", isDefault: false, type: "cash",
    revision: spare.revision, reviewedCurrency: true,
  }, "mom", "PATCH");
  assert.equal(changeCurrency.status, 409);
  assert.deepEqual(await changeCurrency.json(), { error: "wallet-currency-referenced" });
  const preview = await request(deletion, { member: "mom" });
  assert.equal(preview.status, 200);
  const { reviewToken } = await preview.json() as import("../shared/wallets.ts").WalletDeletionPreview;
  assert.equal((await write(deletion, { reviewToken }, "mom", "DELETE")).status, 200);
  assert.equal((await request(`wallets/${spare.id}`, { member: "viewer" })).status, 404);
  const restoreDeletedEarmark = await write(`${path}/activity/${spareReleaseEntry.id}`, { revision: 0 }, "mom", "DELETE");
  assert.equal(restoreDeletedEarmark.status, 409);
  assert.deepEqual(await restoreDeletedEarmark.json(), { error: "wallet-unavailable" });
  const history = await details();
  assert.deepEqual(history.activity.map(entry => [entry.kind, entry.wallet.id, entry.wallet.name]), [
    ["release", spare.id, "Spare"], ["contribution", spare.id, "Spare"], ["contribution", bank.id, "Bank"],
    ["release", cash.id, "Cash"], ["contribution", cash.id, "Cash"],
  ]);
  assert.deepEqual(history.wallets.map(wallet => [wallet.id, wallet.available]), [[bank.id, "25"]]);

  const token = "a3".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await write("pilot-invitations/accept", { token }, "pilot-other")).status, 200);
  assert.equal((await release(bank.id, "1", "pilot-other")).status, 404);
});

test("Savings Releases migration preserves existing contribution history and progress", async t => {
  const migration = "db/migrations/0040-savings-releases.sql";
  const db = await testHousehold(t, { migrateBefore: migration });
  const goalId = crypto.randomUUID();
  const walletId = crypto.randomUUID();
  const entryId = crypto.randomUUID();
  const recordedAt = "2026-12-12T12:30:00.000Z";
  await db.batch([
    db.prepare(`INSERT INTO savings_goals (id, workspace_id, name, target_amount, currency, created_at, creation_input)
      VALUES (?, 'demo-household', 'Trip', '100', 'USD', ?, '{}')`).bind(goalId, recordedAt),
    db.prepare(`INSERT INTO savings_contributions (id, goal_id, wallet_id, wallet_name, amount, recorded_by, recorded_at)
      VALUES (?, ?, ?, 'Historical cash', '100.25', 'dad', ?)`).bind(entryId, goalId, walletId, recordedAt),
  ]);
  await applyMigrationsFrom(db, migration);
  const request = localRequests(db);
  const response = await request(`savings-goals/${goalId}/contributions`, { member: "viewer" });
  assert.equal(response.status, 200);
  const { activity } = await response.json() as import("../shared/savings-goals.ts").SavingsContributionReview;
  assert.deepEqual(activity, [{
    id: entryId, kind: "contribution", revision: 0, corrections: [], amount: "100.25", recordedAt, currency: "USD",
    wallet: { id: walletId, name: "Historical cash" }, recordedBy: { id: "dad", name: "Dad", nameAr: "بابا" },
  }]);
  const overview = await request("savings-goals", { member: "viewer" });
  const { goals: [goal] } = await overview.json() as import("../shared/savings-goals.ts").SavingsGoals;
  assert.equal(goal.savedAmount, "100.25");
  assert.equal(goal.currencyLocked, true);
});

test("Savings Goals show the same Wallet shortfall without reducing either goal's earmarks", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const post = (path: string, body: object, member = "dad") =>
    request(path, { member, method: "POST", body, submissionId: crypto.randomUUID() });
  const setup = await post("wallets/activate", [
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "500", isDefault: true },
    { name: "Bank", currency: "USD", type: "bank", openingBalance: "100", isDefault: false },
  ], "mom");
  assert.equal(setup.status, 200);
  const { wallets: [bank, cash] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  async function create(name: string, walletId: string, amount: string) {
    const created = await post("savings-goals", { name, currency: "USD", targetAmount: amount });
    assert.equal(created.status, 201);
    const { id } = await created.json() as import("../shared/savings-goals.ts").SavingsGoal;
    assert.equal((await post(`savings-goals/${id}/contributions`, { walletId, currency: "USD", amount })).status, 201);
    return id;
  }
  const trip = await create("Trip", cash.id, "200");
  const tuition = await create("Tuition", cash.id, "150");
  const unrelated = await create("Unrelated", bank.id, "25");
  const spend = await post("expenses", {
    walletId: cash.id, amount: "200", currency: "USD", paidOn: cash.openingDate,
    category: "groceries", payerId: "dad", includedInOpeningBalance: false,
  });
  assert.equal(spend.status, 201);
  const cashAfter = await request(`wallets/${cash.id}`, { member: "viewer" });
  assert.equal((await cashAfter.json() as import("../shared/wallets.ts").Wallet).balance, "300");

  const readGoals = async (member = "viewer") => {
    const res = await request("savings-goals", { member });
    assert.equal(res.status, 200);
    return (await res.json() as import("../shared/savings-goals.ts").SavingsGoals).goals;
  };
  const warning = { wallet: { id: cash.id, name: "Cash" }, currency: "USD", amount: "50" };
  const goals = await readGoals();
  for (const [id, saved] of [[trip, "200"], [tuition, "150"]]) {
    const goal = goals.find(goal => goal.id === id);
    assert.equal(goal?.savedAmount, saved);
    assert.deepEqual(goal?.shortfalls, [warning]);
  }
  assert.deepEqual(goals.find(goal => goal.id === unrelated)?.shortfalls ?? [], []);
  const detail = await request(`savings-goals/${trip}/contributions`, { member: "viewer" });
  assert.equal(detail.status, 200);
  assert.deepEqual((await detail.json() as import("../shared/savings-goals.ts").SavingsContributionReview).shortfalls, [warning]);

  const token = "a4".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await post("pilot-invitations/accept", { token }, "pilot-other")).status, 200);
  assert.deepEqual(await readGoals("pilot-other"), []);
  assert.equal((await request(`savings-goals/${trip}/contributions`, { member: "pilot-other" })).status, 404);

  const replenished = await post("income", {
    walletId: cash.id, amount: "50", currency: "USD", receivedOn: cash.openingDate,
    category: "income-salary", includedInOpeningBalance: false,
  });
  assert.equal(replenished.status, 201);
  assert.ok((await readGoals()).every(goal => !goal.shortfalls?.length));
});

test("Wallet shortfalls follow Transfers, Balance Adjustments, Corrections and releases", async t => {
  const request = localRequests(await testHousehold(t));
  const write = (path: string, body: object, method = "POST", member = "dad") =>
    request(path, { member, method, body, submissionId: crypto.randomUUID() });
  const setup = await write("wallets/activate", [
    { name: "Bank", currency: "USD", type: "bank", openingBalance: "100", isDefault: false },
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "100", isDefault: true },
    { name: "Other", currency: "USD", type: "bank", openingBalance: "0", isDefault: false },
  ], "POST", "mom");
  assert.equal(setup.status, 200);
  const { wallets: [bank, cash, other] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const created = await write("savings-goals", { name: "Emergency", targetAmount: "100", currency: "USD" });
  assert.equal(created.status, 201);
  const { id } = await created.json() as import("../shared/savings-goals.ts").SavingsGoal;
  const path = `savings-goals/${id}`;
  const savings = (walletId: string, amount: string) => ({ walletId, amount, currency: "USD" });
  assert.equal((await write(`${path}/contributions`, savings(bank.id, "75"))).status, 201);
  assert.equal((await write(`${path}/contributions`, savings(cash.id, "50.25"))).status, 201);
  const check = async (expected: Record<string, string>, saved = "125.25") => {
    const overview = await request("savings-goals", { member: "viewer" });
    assert.equal(overview.status, 200);
    const { goals: [goal] } = await overview.json() as import("../shared/savings-goals.ts").SavingsGoals;
    const activity = await request(`${path}/contributions`, { member: "viewer" });
    assert.equal(activity.status, 200);
    const detail = await activity.json() as import("../shared/savings-goals.ts").SavingsContributionReview;
    const byWallet = (warnings: import("../shared/savings-goals.ts").SavingsShortfall[]) =>
      Object.fromEntries(warnings.map(warning => [warning.wallet.name, warning.amount]));
    assert.equal(goal.savedAmount, saved);
    assert.deepEqual(byWallet(goal.shortfalls ?? []), expected);
    assert.deepEqual(byWallet(detail.shortfalls), expected);
  };
  const transfer = { fromWalletId: bank.id, toWalletId: other.id, effectiveDate: bank.openingDate, afterOpeningCounts: true, amount: "30", note: null };
  const moved = await write("transfers", transfer);
  assert.equal(moved.status, 201);
  const movement = await moved.json() as { id: string; revision: number };
  await check({ Bank: "5" });
  const adjustment = await write("adjustments", {
    walletId: cash.id, currency: "USD", reviewedBalance: "100", reviewedOn: cash.openingDate,
    countedAmount: "49.75", reason: "Counted cash",
  });
  assert.equal(adjustment.status, 201);
  await check({ Bank: "5", Cash: "0.5" });
  const corrected = await write(`transfers/${movement.id}`, { ...transfer, amount: "25", revision: movement.revision }, "PATCH");
  assert.equal(corrected.status, 200);
  await check({ Cash: "0.5" });

  const overdraw = { ...transfer, amount: "76" };
  const confirmation = await write("transfers", overdraw);
  assert.equal(confirmation.status, 409);
  const warning = await confirmation.json() as { error: string; balances: { id: string; balance: string }[] };
  assert.equal(warning.error, "wallet-negative-balance");
  assert.equal(warning.balances.find(wallet => wallet.id === bank.id)?.balance, "-1");
  await check({ Cash: "0.5" });
  assert.equal((await write("transfers", { ...overdraw, confirmedBalances: warning.balances })).status, 201);
  await check({ Bank: "76", Cash: "0.5" });
  assert.equal((await write(`${path}/releases`, savings(cash.id, "0.50"))).status, 201);
  await check({ Bank: "76" }, "124.75");
  assert.equal((await write("income", {
    walletId: bank.id, amount: "76", currency: "USD", receivedOn: bank.openingDate, category: "income-salary", includedInOpeningBalance: false,
  })).status, 201);
  await check({}, "124.75");
});

test("Savings Corrections preserve recorded order and show the release that blocks a change", async t => {
  const db = await testHousehold(t);
  const request = localRequests(db);
  const post = (path: string, body: object) =>
    request(path, { member: "mom", method: "POST", body, submissionId: crypto.randomUUID() });
  const setup = await post("wallets/activate", [
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "250", isDefault: true },
  ]);
  assert.equal(setup.status, 200);
  const { wallets: [cash] } = await setup.json() as import("../shared/wallets.ts").WalletOverview;
  const created = await post("savings-goals", { name: "Trip", currency: "USD", targetAmount: "300" });
  assert.equal(created.status, 201);
  const { id } = await created.json() as import("../shared/savings-goals.ts").SavingsGoal;
  const path = `savings-goals/${id}`;
  const draft = (amount: string) => ({ walletId: cash.id, amount, currency: "USD" });
  const record = async (kind: string, amount: string) => {
    const response = await post(`${path}/${kind}`, draft(amount));
    assert.equal(response.status, 201);
    return response.json() as Promise<import("../shared/savings-goals.ts").SavingsActivityEntry>;
  };
  const first = await record("contributions", "100");
  const release = await record("releases", "80");
  const last = await record("contributions", "100");
  const correct = (amount: string, revision = 0, member = "dad", submissionId?: string) =>
    request(`${path}/activity/${first.id}`, { member, method: "PATCH", body: { ...draft(amount), revision }, submissionId });
  const rejected = await correct("50");
  assert.equal(rejected.status, 409);
  assert.deepEqual(await rejected.json(), { error: "savings-release-conflict", release: {
    id: release.id, wallet: release.wallet, amount: "80", currency: "USD", recordedAt: release.recordedAt,
  } });
  assert.equal((await correct("90", 0, "viewer")).status, 403);
  const token = "a1".repeat(32);
  await addPilotInvitation(db, token, "pilot-other@example.test");
  assert.equal((await request("pilot-invitations/accept", { member: "pilot-other", method: "POST", body: { token } })).status, 200);
  assert.equal((await correct("90", 0, "pilot-other")).status, 404);
  const correctionKey = crypto.randomUUID();
  assert.equal((await correct("90", 0, "dad", correctionKey)).status, 200);
  assert.equal((await correct("95")).status, 409);
  const history = await request(`${path}/contributions`, { member: "viewer" });
  assert.equal(history.status, 200);
  const { activity, earmarks } = await history.json() as import("../shared/savings-goals.ts").SavingsContributionReview;
  assert.deepEqual(activity.map(entry => entry.id), [last.id, release.id, first.id]);
  assert.equal(activity[2].amount, "90");
  assert.equal(activity[2].recordedAt, first.recordedAt);
  assert.deepEqual(activity[2].recordedBy, first.recordedBy);
  assert.equal(activity[2].revision, 1);
  assert.deepEqual(activity[2].corrections[0].previousValues, { amount: "100" });
  assert.equal(activity[2].corrections[0].correctedBy.id, "dad");
  assert.ok(Number.isFinite(Date.parse(activity[2].corrections[0].correctedAt)));
  assert.equal(earmarks[0].amount, "110");
  assert.equal((await correct("95", 1, "mom", crypto.randomUUID())).status, 200);
  const recovered = await request(`${path}/activity/${first.id}/submissions/${correctionKey}`, { member: "dad" });
  assert.deepEqual(await recovered.json(), { saved: true });
  const retry = await correct("90", 0, "dad", correctionKey);
  assert.equal(retry.status, 200);
  const latest = await retry.json() as import("../shared/savings-goals.ts").SavingsActivity;
  assert.equal(latest.amount, "95");
  assert.equal(latest.corrections.length, 2);
  assert.equal((await correct("85", 0, "dad", correctionKey)).status, 409);
});


test("Savings edits and deletions respect Wallet coverage and cannot resurrect deleted activity", async t => {
  const request = localRequests(await testHousehold(t));
  const post = (path: string, body: object, submissionId: string = crypto.randomUUID()) =>
    request(path, { member: "mom", method: "POST", body, submissionId });
  const overview = await post("wallets/activate", [
    { name: "Cash", currency: "USD", type: "cash", openingBalance: "100", isDefault: true },
    { name: "Bank", currency: "USD", type: "bank", openingBalance: "25", isDefault: false },
  ]);
  assert.equal(overview.status, 200);
  const { wallets: [bank, cash] } = await overview.json() as import("../shared/wallets.ts").WalletOverview;
  const create = await post("savings-goals", { name: "Trip", currency: "USD", targetAmount: "100" });
  assert.equal(create.status, 201);
  const goal = await create.json() as import("../shared/savings-goals.ts").SavingsGoal;
  const path = `savings-goals/${goal.id}`;
  const draft = (amount: string, walletId = cash.id) => ({ walletId, amount, currency: "USD" });
  const record = async (kind: string, amount: string, key?: string) => {
    const response = await post(`${path}/${kind}`, draft(amount), key);
    assert.equal(response.status, 201);
    return (await response.json() as import("../shared/savings-goals.ts").SavingsActivityEntry).id;
  };
  const contribution = await record("contributions", "100");
  const releaseKey = crypto.randomUUID();
  const release = await record("releases", "40", releaseKey);
  const reports = ["wallets", "transactions", "income?month=2026-12", "expenses?month=2026-12", "monthly-budgets?month=2026-12"];
  const read = async (path: string) => {
    const response = await request(path, { member: "viewer" });
    assert.equal(response.status, 200, path);
    return response.json();
  };
  const mutate = (id: string, method: "PATCH" | "DELETE", body: object, member = "dad") =>
    request(`${path}/activity/${id}`, { member, method, body });
  const overCapacity = await mutate(contribution, "PATCH", { ...draft("141"), revision: 0 });
  assert.equal(overCapacity.status, 409);
  assert.deepEqual(await overCapacity.json(), { error: "savings-activity-capacity" });
  const movedRelease = await mutate(release, "PATCH", { ...draft("40", bank.id), revision: 0 });
  assert.equal(movedRelease.status, 409);
  const conflict = await movedRelease.json() as { error: string; release: { wallet: { id: string } } };
  assert.equal(conflict.error, "savings-release-conflict");
  assert.equal(conflict.release.wallet.id, cash.id);
  const releaseEdit = await mutate(release, "PATCH", { ...draft("30"), revision: 0 });
  assert.equal(releaseEdit.status, 200);
  const expense = await request("expenses", { member: "dad", method: "POST", submissionId: crypto.randomUUID(),
    body: { currency: "USD", paidOn: cash.openingDate, category: "groceries", payerId: "dad", amount: "20", walletId: cash.id, includedInOpeningBalance: false } });
  assert.equal(expense.status, 201);
  const blocked = await mutate(release, "DELETE", { revision: 1 });
  assert.equal(blocked.status, 409);
  assert.deepEqual(await blocked.json(), { error: "savings-activity-capacity" });
  const before = await Promise.all(reports.map(read));

  assert.equal((await mutate(contribution, "PATCH", { ...draft("80"), revision: 0 })).status, 200);
  assert.equal((await mutate(release, "DELETE", { revision: 0 })).status, 409);
  assert.equal((await mutate(release, "DELETE", {}, "viewer")).status, 403);
  assert.equal((await mutate(release, "DELETE", {})).status, 400);
  const existing = await read(`${path}/contributions`) as import("../shared/savings-goals.ts").SavingsContributionReview;
  assert.equal(existing.activity.find(entry => entry.id === release)?.corrections.length, 1);
  const deletions = await Promise.all([
    mutate(release, "DELETE", { revision: 1 }),
    mutate(release, "DELETE", { revision: 1 }),
  ]);
  for (const response of deletions) {
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { deleted: true });
  }
  assert.equal((await post(`${path}/releases`, draft("40"), releaseKey)).status, 410);
  const deletedSubmission = await request(`${path}/releases/submissions/${releaseKey}`, { member: "mom" });
  assert.equal(deletedSubmission.status, 410);
  assert.deepEqual(await deletedSubmission.json(), { error: "savings-submission-deleted" });
  const after = await read(`${path}/contributions`) as import("../shared/savings-goals.ts").SavingsContributionReview;
  assert.deepEqual(after.activity.map(entry => entry.id), [contribution]);
  assert.equal(after.earmarks[0].amount, "80");
  assert.deepEqual(await Promise.all(reports.map(read)), before);
});
