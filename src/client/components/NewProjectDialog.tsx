import { useNavigate } from "@tanstack/react-router";
import { useState, type RefObject } from "react";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { createProject } from "@/serverFunctions/projects";
import { FormDialog, prefillState } from "./AccountDialogs";

export function NewProjectDialog({
  open,
  onOpenChange,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus?: RefObject<HTMLElement | null>;
}) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setName("");
          setWebsite("");
        }
      }}
      title="New project"
      submit="Create project"
      className="sm:max-w-sm"
      finalFocus={finalFocus}
      disabled={!name.trim()}
      onSubmit={async () => ({
        error: null,
        ...(await createProject({
          data: {
            name,
            website,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          },
        })),
      })}
      onDone={({ projectId, handles }) =>
        navigate({
          to: "/projects/$projectId",
          params: { projectId },
          state: Object.keys(handles).length
            ? prefillState({ projectId, handles })
            : undefined,
        })
      }
    >
      <div className="grid gap-1.5">
        <Label htmlFor="project-name">Name</Label>
        <Input
          id="project-name"
          autoFocus
          maxLength={80}
          placeholder="Routeloop"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="project-website">Website</Label>
        <Input
          id="project-website"
          type="text"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          maxLength={2048}
          placeholder="example.com"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      </div>
    </FormDialog>
  );
}
