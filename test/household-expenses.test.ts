import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
  for (const path of ["db/migrations/0001-household-expenses.sql", "db/local-parents.sql"]) {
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
  const november = await service.reviewMonth("2026-11");
  assert.equal(november.length, 2);
  assert.equal(november[0].id, bill.id);
  assert.deepEqual(november[0].billingMonths, { from: "2026-01", through: "2026-03" });
  assert.equal(november[0].payment.originalAmount, "900000");
  assert.equal(november[0].payment.rate, "90000");
  assert.equal(november[0].payment.usdEquivalent, "10.00");
  assert.deepEqual(await service.reviewMonth("2026-03"), []);
});

test("signed-out visitors, unapproved identities, and a child cannot access household Expenses", async t => {
  const db = await testHousehold(t);
  const input = { category: "groceries", payerId: "mom", paidOn: "2026-11-23", currency: "USD", amount: "20" };
  const recorded = await householdExpenses(db, "local-mom").record(input);
  for (const [identity, status] of [[null, 401], ["visitor", 403], ["local-child", 403]] as const) {
    const service = householdExpenses(db, identity);
    await assert.rejects(service.record(input), { status });
    await assert.rejects(service.lookup(recorded.id), { status });
    await assert.rejects(service.reviewMonth("2026-11"), { status });
  }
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
  assert.deepEqual(await service.reviewMonth("2026-11"), []);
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
