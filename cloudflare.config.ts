import { defineConfig } from "cf/config";

const d1Id = process.env.MASROUFNA_D1_ID;
const issuer = process.env.MASROUFNA_ACCESS_ISSUER;
const audience = process.env.MASROUFNA_ACCESS_AUDIENCE;

if ((d1Id || issuer || audience) && !(d1Id && issuer && audience)) {
  throw new Error("Set the Masroufna database ID, Access issuer, and Access audience together.");
}

const hosting = d1Id && issuer && audience ? {
  DB: { type: "d1" as const, name: "masroufna", id: d1Id },
  ACCESS_ISSUER: { type: "text" as const, value: issuer },
  ACCESS_AUDIENCE: { type: "text" as const, value: audience },
} : {};

export default defineConfig({
  worker: {
    name: d1Id ? "masroufna" : "masroufna-local",
    entrypoint: "server/index.ts",
    compatibilityDate: "2026-11-01",
    workersDev: !!d1Id,
    previewUrls: false,
    assets: { runWorkerFirst: ["/app", "/app/*", "/api", "/api/*"] },
    env: { ASSETS: { type: "assets" }, ...hosting },
  },
});
