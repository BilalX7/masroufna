import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test, type TestContext } from "node:test";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { householdExpenses } from "../server/household-expenses.ts";
import localWorker from "../server/local.ts";

async function testHousehold(t: TestContext) {
  const worker = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    d1Databases: ["DB"],
  }));
  t.after(() => worker.dispose());
  const db = await worker.getD1Database("DB");
  const migrations = (await readdir(new URL("../db/migrations/", import.meta.url))).filter(file => file.endsWith(".sql")).sort();
  for (const path of [...migrations.map(file => `db/migrations/${file}`), "db/local-parents.sql"]) {
    const sql = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
    await db.batch(sql.split(";").map(s => s.trim()).filter(Boolean).map(s => db.prepare(s)));
  }
  return db as unknown as D1Database;
}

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
  const edit = { ...input, revision: original.revision, category: "other", amount: "450000" };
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
    parent: null, parents: [{ id: "dad", name: "Dad", nameAr: "بابا" }], localSignIn: true,
  });
  const signedIn = await localWorker.fetch(new Request(`${origin}/api/local/sign-in`, {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ parentId: "dad" }),
  }), env);
  assert.equal(signedIn.status, 200);
  assert.match(signedIn.headers.get("Set-Cookie") ?? "", /^masroufna-local=dad;/);
});
