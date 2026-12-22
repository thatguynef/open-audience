import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

const path = (to) => fileURLToPath(new URL(to, import.meta.url));

export default defineConfig({
  // Also in wrangler.jsonc.
  site: "https://openaudience.sh",
  trailingSlash: "always",
  devToolbar: { enabled: false },
  // The page's CSS goes in its HTML: one request less before it shows.
  build: { assets: "assets", inlineStylesheets: "always" },
  vite: {
    // The sample data as a string for JSON.parse, which is quicker than a literal.
    json: { stringify: true },
    // Only the demo's CSS imports Tailwind; the landing page is plain CSS.
    plugins: [tailwindcss()],
    resolve: {
      alias: [
        // The demo runs the app's own pages; its server calls answer from data.json.
        {
          find: /^@\/serverFunctions\//,
          replacement: path("./src/demo/serverFunctions/"),
        },
        { find: /^@\//, replacement: path("../src/") },
      ],
    },
    server: { fs: { allow: [path("..")] } },
  },
});
