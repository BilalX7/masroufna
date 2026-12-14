import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test, type TestContext } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import type { MonthReview, Session } from "../shared/expenses.ts";
import { householdExpenses } from "../server/household-expenses.ts";
import hostedWorker from "../server/index.ts";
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

function seedLegacyVoid(db: D1Database, id: string, reason: string) {
  return db.prepare("INSERT INTO expense_voids (expense_id, voided_by, voided_at, reason) VALUES (?, 'dad', ?, ?)")
    .bind(id, "2026-12-01T12:00:00.000Z", reason).run();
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
  await db.prepare(`INSERT INTO household_members (id, household_id, identity_id, role, name, name_ar)
    VALUES ('other-parent', 'other-household', 'local-other-parent', 'parent', 'Other parent', 'والد آخر')`).run();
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

test("hosted requests require an Access application token and an active household parent", async t => {
  const db = await testHousehold(t);
  await db.prepare("UPDATE household_members SET identity_id = ? WHERE id = 'mom'").bind("access:mom@example.test").run();
  await householdExpenses(db, "local-dad").record({
    category: "groceries", payerId: "dad", paidOn: "2026-11-18", currency: "USD", amount: "20",
  });
  const env = {
    DB: db,
    ACCESS_ISSUER: "https://masroufna-tests.cloudflareaccess.com",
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
  const get = (path: string, assertion?: string) => hostedWorker.fetch(new Request(`https://masroufna.example.test${path}`, {
    headers: assertion ? { "Cf-Access-Jwt-Assertion": assertion } : { Cookie: "masroufna-local=mom" },
  }), env);

  assert.equal((await get("/")).status, 200);
  assert.equal((await get("/app")).status, 303);
  const november = "/api/expenses?month=2026-11";
  assert.equal((await get(november)).status, 401);
  assert.equal((await get(november, await token("mom@example.test", "different-app"))).status, 401);
  assert.equal((await get(november, await token("mom@example.test", env.ACCESS_AUDIENCE, "0s"))).status, 401);
  assert.equal((await get(november, await token("unapproved@example.test"))).status, 403);
  const approved = await token("Mom@example.test");
  const [header, claims, signature] = approved.split(".");
  const invalidSignature = (signature[0] === "A" ? "B" : "A") + signature.slice(1);
  assert.equal((await get(november, `${header}.${claims}.${invalidSignature}`)).status, 401);
  const app = await get("/app", approved);
  assert.equal(app.status, 200);
  assert.equal(app.headers.get("Cache-Control"), "no-store");
  const session = await get("/api/session", approved);
  assert.equal((await session.json() as Session).parent?.id, "mom");
  const response = await get(november, approved);
  assert.equal(response.status, 200);
  assert.equal((await response.json() as MonthReview).convertedTotal, "20.00");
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
    parent: null, parents: [{ id: "dad", name: "Dad", nameAr: "بابا" }], localSignIn: true,
  });
  const signedIn = await localWorker.fetch(new Request(`${origin}/api/local/sign-in`, {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ parentId: "dad" }),
  }), env);
  assert.equal(signedIn.status, 200);
  assert.match(signedIn.headers.get("Set-Cookie") ?? "", /^masroufna-local=dad;/);
});
