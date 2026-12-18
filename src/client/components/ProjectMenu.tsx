import { useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { buttonVariants } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { appRoute } from "@/routes/_app";
import { deleteProject, renameProject } from "@/serverFunctions/projects";
import { FormDialog, prefillState } from "./AccountDialogs";
import { ConfirmDialog } from "./blocks";
import { headerAction } from "./ProjectHeader";

/** History state that opens "Add competitor" on the project's Competition tab. */
interface AddCompetitorState {
  addCompetitor?: string;
}

export const addsCompetitor = (state: unknown, projectId: string) =>
  (state as AddCompetitorState).addCompetitor === projectId;

/**
 * The header's "Manage" menu, the same on every tab: adding an account or a
 * competitor (on the other tab, it goes there and opens the form), renaming
 * the project and, for an owner or admin, deleting it.
 */
export function ManageMenu({
  projectId,
  name,
  canAddAccount,
  onAddAccount,
  onAddCompetitor,
}: {
  projectId: string;
  name: string;
  /** False once the project has an account on every platform. */
  canAddAccount: boolean;
  /** The current tab's own form; left out on the other tab. */
  onAddAccount?: () => void;
  onAddCompetitor?: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState(name);
  const navigate = useNavigate();
  const router = useRouter();
  const { projects, isAdmin } = appRoute.useLoaderData();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(buttonVariants(), headerAction, "pl-3")}
        >
          Manage
          <ChevronDown aria-hidden className="size-3.5" strokeWidth={2.2} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {canAddAccount ? (
            <DropdownMenuItem
              onClick={
                onAddAccount ??
                (() =>
                  navigate({
                    to: "/projects/$projectId",
                    params: { projectId },
                    state: prefillState({ projectId, handles: {} }),
                  }))
              }
            >
              Add account
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            onClick={
              onAddCompetitor ??
              (() =>
                navigate({
                  to: "/projects/$projectId/competition",
                  params: { projectId },
                  state: { addCompetitor: projectId } as never,
                }))
            }
          >
            Add competitor
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              setNewName(name);
              setRenaming(true);
            }}
          >
            Rename project
          </DropdownMenuItem>
          {isAdmin ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setConfirming(true)}
              >
                Delete project
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <FormDialog
        open={renaming}
        onOpenChange={setRenaming}
        title="Rename project"
        submit="Save"
        className="sm:max-w-sm"
        disabled={!newName.trim() || newName.trim() === name}
        onSubmit={async () => {
          await renameProject({ data: { projectId, name: newName } });
          return { error: null };
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="rename-project">Name</Label>
          <Input
            id="rename-project"
            autoFocus
            maxLength={80}
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
          />
        </div>
      </FormDialog>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete ${name}?`}
        body="Its accounts, competitors and their history are deleted for good."
        action="Delete project"
        onConfirm={async () => {
          await deleteProject({ data: { projectId } });
          const next = projects.find((project) => project.id !== projectId);
          await navigate(
            next
              ? {
                  to: "/projects/$projectId",
                  params: { projectId: next.id },
                  search: {},
                }
              : { to: "/" },
          );
          await router.invalidate();
        }}
      />
    </>
  );
}
