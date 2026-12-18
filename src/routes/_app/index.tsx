import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { PageMain } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/bits";
import { ProjectsIllustration } from "@/client/components/Illustrations";
import { NewProjectDialog } from "@/client/components/NewProjectDialog";
import { Button } from "@/client/components/ui/button";
import { getShell } from "@/serverFunctions/projects";

export const Route = createFileRoute("/_app/")({
  // A fresh list, not the shell's: right after a delete the shell still holds the deleted project.
  loader: async () => {
    const [first] = (await getShell()).projects;
    if (first)
      throw redirect({
        to: "/projects/$projectId",
        params: { projectId: first.id },
        replace: true,
      });
    return null;
  },
  head: () => ({ meta: [{ title: "OpenAudience" }] }),
  component: Home,
});

/** The way to make the first project; with one, the loader sends there. */
function Home() {
  const [creating, setCreating] = useState(false);
  return (
    <PageMain>
      <EmptyState
        className="-mb-4 min-h-[calc(100dvh-4rem)] lg:-mb-9 lg:min-h-[calc(100dvh-4.5rem)]"
        illustration={<ProjectsIllustration />}
        title="Your projects show up here"
        why="A project holds one product's accounts and its competitors."
        action={
          <Button onClick={() => setCreating(true)}>
            Create your first project
          </Button>
        }
      />
      <NewProjectDialog open={creating} onOpenChange={setCreating} />
    </PageMain>
  );
}
