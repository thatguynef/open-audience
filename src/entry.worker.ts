import tanstackEntry from "@tanstack/react-start/server-entry";
import { everyApp } from "@every-app/sdk/server";
import { openSource } from "./server/gateway";
import { snapshotAll } from "./server/snapshot";
import { tools } from "./tools";

export { HistoryWorkflow } from "./server/historyWorkflow";

// everyApp() verifies the identity the Gateway sent before any request reaches
// the app (a request from anywhere else is a 401), and serves the tools.
const app = everyApp<Env>(
  async (request) => withFrameGuard(await tanstackEntry.fetch(request)),
  {
    tools,
  },
);

/**
 * No third-party page may frame an app page and trick a click on, say,
 * Delete project. Only HTML, and only when the route set no policy itself.
 */
function withFrameGuard(response: Response): Response {
  const isHtml = (response.headers.get("content-type") ?? "").startsWith(
    "text/html",
  );
  if (!isHtml || response.headers.has("content-security-policy"))
    return response;
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", "frame-ancestors 'self'");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  ...app,
  // The daily snapshot (cloudflare.config.ts). No user: each organization's
  // profiles are read as its background work.
  async scheduled(_controller: ScheduledController, env: Env) {
    const totals = await snapshotAll(
      (orgId) => () => openSource(env, orgId, { background: true }),
    );
    console.log("daily snapshot", totals);
  },
};
