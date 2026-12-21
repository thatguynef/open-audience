import { defineConfig } from "cf/config";
import { everyAppWorker } from "@every-app/sdk/cloudflare";
import * as entrypoint from "./src/entry.worker.ts" with { type: "cf-worker" };
import manifest from "./everyapp.config.ts";

// The Worker is built from everyapp.config.ts: its bindings, its identity
// keys, its name. Nothing the Worker imports may be imported here: in dev the
// Cloudflare Vite plugin hides this file's imports from the Worker.
export default defineConfig((ctx) => ({
  worker: everyAppWorker({
    manifest,
    entrypoint,
    ctx,
    // The daily snapshot of every profile (src/server/snapshot.ts), then
    // runs that read what it left unread, such as a read treg answered 5xx.
    crons: ["0,20,40 6 * * *", "0 8 * * *"],
    // A project's website is fetched like any visitor would, never through
    // the zone's origin. The Gateway is reached through its service binding.
    compatibilityFlags: ["global_fetch_strictly_public"],
  }),
}));
