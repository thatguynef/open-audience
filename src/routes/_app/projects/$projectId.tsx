import { Outlet, createFileRoute } from "@tanstack/react-router";
import { PageMain } from "@/client/components/AppShell";
import { periodSearch } from "@/lib/periods";

export const Route = createFileRoute("/_app/projects/$projectId")({
  validateSearch: periodSearch,
  component: ProjectLayout,
});

function ProjectLayout() {
  return (
    <PageMain>
      <Outlet />
    </PageMain>
  );
}
