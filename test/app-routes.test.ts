import assert from "node:assert/strict";
import { test } from "node:test";
import { transactionKinds } from "../shared/transactions.ts";
import { hostedSignInPath, pagePaths, recordPath, screenForPath, transactionPath } from "../src/app/app-routes.ts";

const recordId = "00000000-0000-4000-8000-000000000001";

test("main pages and existing record views can be opened directly from their URLs", () => {
  for (const [type, path] of Object.entries(pagePaths)) {
    assert.deepEqual(screenForPath(path), { type });
  }
  for (const type of ["wallets", "goals", "debts"] as const) {
    assert.deepEqual(screenForPath(recordPath(type, recordId)), { type, recordId });
  }
  for (const transaction of transactionKinds) {
    for (const type of ["detail", "edit"] as const) {
      assert.deepEqual(screenForPath(transactionPath(transaction, recordId, type)), { type, transaction, id: recordId });
    }
  }
  assert.deepEqual(screenForPath("/app/expenses/missing"), { type: "not-found" });
  assert.deepEqual(screenForPath("/app/wallets/%2Fapi"), { type: "not-found" });
});

test("sign-in keeps a private destination on the same origin", () => {
  const origin = "https://masroufna.example";
  const signInFrom = (path: string) => hostedSignInPath(new URL(path, origin));
  assert.equal(signInFrom("/app/goals"), "/app/goals");
  assert.equal(signInFrom("/?returnTo=%2Fapp%2Ftransactions"), "/app/transactions");
  assert.equal(signInFrom("/?returnTo=https%3A%2F%2Fother.example%2Fapp%2Fgoals"), "/app");
  assert.equal(signInFrom("/?returnTo=%2F%2Fother.example%2Fapp%2Fgoals"), "/app");
  assert.equal(signInFrom("/?returnTo=%2Fapi%2Fsession"), "/app");
});
