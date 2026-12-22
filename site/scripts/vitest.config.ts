import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Writes the demo's data: `pnpm demo:data` in site/.
export default defineConfig({
  root: fileURLToPath(new URL("../..", import.meta.url)),
  resolve: {
    alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) },
  },
  test: { include: ["site/scripts/demo-data.ts"], testTimeout: 60_000 },
});
