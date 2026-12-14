import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import localWorker from "./wrangler.local.json" with { type: "json" };

const [database] = localWorker.d1_databases;

export default defineConfig(({ command, isPreview }) => ({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
    cloudflare({
      persistState: { path: ".wrangler/state/v3" },
      ...(command === "serve" && !isPreview ? {
        config: config => ({
          ...config,
          worker: {
            ...config.worker!,
            entrypoint: fileURLToPath(new URL(localWorker.main, import.meta.url)),
            env: {
              ...config.worker?.env,
              [database.binding]: { type: "d1", name: database.database_name, id: database.database_id },
              OPENAI_API_KEY: { type: "secret" },
            },
          },
        }),
      } : {}),
    }),
  ],
}));
