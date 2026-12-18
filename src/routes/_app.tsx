import { Outlet, createFileRoute, getRouteApi } from "@tanstack/react-router";
import { AppShell } from "@/client/components/AppShell";
import { SetupBanner } from "@/client/components/SetupBanner";
import { getShell } from "@/serverFunctions/projects";

export const Route = createFileRoute("/_app")({
  loader: () => getShell(),
  // Every write that changes the sidebar calls router.invalidate().
  staleTime: Infinity,
  component: AppLayout,
});

/** The shell's data for any page inside it. */
export const appRoute = getRouteApi("/_app");

function AppLayout() {
  const { projects, setup, isAdmin } = Route.useLoaderData();
  return (
    <AppShell projects={projects}>
      {setup.ready ? null : (
        <SetupBanner
          command={setup.command}
          hint={setup.setup}
          isAdmin={isAdmin}
        />
      )}
      <Outlet />
    </AppShell>
  );
}
