import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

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
            entrypoint: fileURLToPath(new URL("./server/local.ts", import.meta.url)),
            env: {
              ...config.worker?.env,
              DB: { type: "d1", name: "masroufna-local", id: "4d05ff07-83f4-487c-9923-373ab4f1b533" },
            },
          },
        }),
      } : {}),
    }),
  ],
}));
