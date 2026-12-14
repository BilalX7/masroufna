import { spawnSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { pilotFragment } from "../shared/pilot-invitations.ts";

const [command, ...args] = process.argv.slice(2);
const remote = args.at(-1) === "--remote";
if (remote) args.pop();
const week = 7 * 24 * 60 * 60 * 1_000;
const wrangler = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
const sqlString = value => `'${value.replaceAll("'", "''")}'`;

function execute(statement) {
  const target = remote ? ["masroufna", "--remote"] : ["DB", "--local", "--config", "wrangler.local.json", "--persist-to", ".wrangler/state/v3"];
  const result = spawnSync(process.execPath, [wrangler, "d1", "execute", ...target, "--command", statement, "--json"], {
    encoding: "utf8",
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.trim() || "The D1 command failed.");
  const [response] = JSON.parse(result.stdout);
  if (!response?.success) throw new Error("D1 did not confirm the change.");
  return response.results;
}

function issue(rawEmail, rawOrigin) {
  const email = rawEmail.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@\x00-\x1f]+@[^\s@\x00-\x1f]+\.[^\s@\x00-\x1f]+$/.test(email)) throw new Error("Enter the invited email address.");
  const url = new URL(rawOrigin);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
      (remote ? url.protocol !== "https:" || loopback : !loopback || url.protocol !== "http:")) {
    throw new Error(remote ? "Enter the HTTPS origin of the hosted app." : "Enter the HTTP origin of the loopback dev server.");
  }
  const id = randomUUID();
  const token = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(token).digest("hex");
  const expires = Date.now() + week;
  execute(`INSERT INTO pilot_invitations (id, token_hash, invited_identity, expires_at)
    VALUES (${sqlString(id)}, ${sqlString(hash)}, ${sqlString(`access:${email}`)}, ${expires})`);
  url.hash = new URLSearchParams({ [pilotFragment]: token }).toString();
  console.log(`Invitation ID ${id}\nExpires ${new Date(expires).toISOString()}\n${url.href}`);
}

function withdraw(id) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) throw new Error("Enter the invitation ID printed when issuing it.");
  const changed = execute(`UPDATE pilot_invitations SET withdrawn_at = ${Date.now()}
    WHERE id = ${sqlString(id)} AND accepted_member_id IS NULL AND withdrawn_at IS NULL RETURNING id`);
  if (!changed.length) throw new Error("No unused, unwithdrawn invitation matched that ID.");
  console.log(`Withdrew invitation ${id}`);
}

try {
  if (command === "issue" && args.length === 2) issue(...args);
  else if (command === "withdraw" && args.length === 1) withdraw(...args);
  else throw new Error("Use: npm run pilot:invite -- issue <email> <app-origin> [--remote]\n  or npm run pilot:invite -- withdraw <invitation-id> [--remote]");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
