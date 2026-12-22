import "./demo.css";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { toast, Toaster } from "sonner";
import { useThemePreference } from "@/client/lib/theme";
import { Route as App } from "@/routes/_app";
import { Route as Home } from "@/routes/_app/index";
import { Route as Account } from "@/routes/_app/profiles/$profileId";
import { Route as Project } from "@/routes/_app/projects/$projectId";
import { Route as Accounts } from "@/routes/_app/projects/$projectId/index";
import { Route as Competition } from "@/routes/_app/projects/$projectId/competition";
import { Route as Settings } from "@/routes/_app/settings";
import { getGatewayUrl } from "@/serverFunctions/gateway";

function Root() {
  const { themePreference } = useThemePreference();
  return (
    <>
      <Outlet />
      <Toaster theme={themePreference} position="bottom-right" />
    </>
  );
}

const root = createRootRoute({
  loader: () => getGatewayUrl(),
  staleTime: Infinity,
  component: Root,
});

// The app's routes with their ids and paths, as src/routeTree.gen.ts sets them.
/* eslint-disable @typescript-eslint/no-explicit-any */
const under = (route: any, parent: any, options: object) =>
  route.update({ ...options, getParentRoute: () => parent } as any);
const app = under(App, root, { id: "/_app" });
const project = under(Project, app, {
  id: "/projects/$projectId",
  path: "/projects/$projectId",
});
const routeTree = root.addChildren([
  app.addChildren([
    under(Home, app, { id: "/", path: "/" }),
    under(Settings, app, { id: "/settings", path: "/settings" }),
    under(Account, app, {
      id: "/profiles/$profileId",
      path: "/profiles/$profileId",
    }),
    project.addChildren([
      under(Accounts, project, { id: "/", path: "/" }),
      under(Competition, project, { id: "/competition", path: "/competition" }),
    ]),
  ]),
]);

const router = createRouter({
  routeTree,
  // In memory: a click in the demo adds nothing to the page's Back button.
  history: createMemoryHistory({ initialEntries: ["/"] }),
});

// Made-up accounts link nowhere real, and other sites can't open in this frame.
document.addEventListener(
  "click",
  (event) => {
    const link = (event.target as Element).closest?.("a[href]");
    if (!(link instanceof HTMLAnchorElement)) return;
    if (link.origin === location.origin) return;
    event.preventDefault();
    if (link.hostname === "everyapp.com")
      window.open(link.href, "_blank", "noopener");
    else toast("Sample data: these accounts and posts aren't real.");
  },
  true,
);

// The first click brings the whole window into view: the page scrolls until
// the demo is at the top. One already there, or scrolled past, stays put.
const GAP = 20;
document.addEventListener("click", () => {
  const top = window.frameElement?.getBoundingClientRect().top ?? 0;
  if (top > GAP) window.parent.scrollBy({ top: top - GAP });
});

createRoot(document.getElementById("demo")!).render(
  <StrictMode>
    <RouterProvider router={router as any} />
  </StrictMode>,
);
