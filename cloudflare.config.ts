export default {
  worker: {
    name: "masroufna",
    entrypoint: "server/index.ts",
    compatibilityDate: "2026-11-01",
    workersDev: false,
    previewUrls: false,
    assets: { runWorkerFirst: ["/api/*"] },
    env: { ASSETS: { type: "assets" } },
  },
};
