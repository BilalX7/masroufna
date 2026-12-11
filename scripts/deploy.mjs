import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import config from "../cloudflare.config.ts";

if (!config.worker.workersDev) {
  console.error("Set MASROUFNA_D1_ID, MASROUFNA_ACCESS_ISSUER, and MASROUFNA_ACCESS_AUDIENCE before deploying.");
  process.exit(1);
}

const cli = fileURLToPath(new URL("../node_modules/cf/bin/cf", import.meta.url));
const { status, error } = spawnSync(process.execPath, [cli, "deploy", ...process.argv.slice(2)], { stdio: "inherit" });
if (error) console.error(error.message);
process.exitCode = status ?? 1;
