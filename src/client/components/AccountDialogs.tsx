import { useRouter, type HistoryState } from "@tanstack/react-router";
import {
  useId,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Spinner } from "@/client/components/ui/spinner";
import { PLATFORMS, PLATFORM_SPECS, type Platform } from "@/lib/platforms";
import {
  addAccounts,
  editAccountHandle,
  findSocials,
  upsertCompetitor,
} from "@/serverFunctions/projects";
import { errorText } from "./blocks";
import { PlatformBadge } from "./PlatformIcon";

type Result = { error: string } | { error: null };

/**
 * A dialog whose form sends once, shows a refusal in place and closes on
 * success. `onDone` gets the answer first, so a navigation it starts lands
 * before the data is reloaded and the page being left isn't loaded again.
 */
export function FormDialog<R extends Result>({
  open,
  onOpenChange,
  title,
  description,
  submit,
  onSubmit,
  onDone,
  disabled = false,
  className = "sm:max-w-120",
  finalFocus,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  submit: string;
  onSubmit: () => Promise<R>;
  onDone?: (result: Exclude<R, { error: string }>) => Promise<unknown>;
  disabled?: boolean;
  className?: string;
  /** Where focus goes when the dialog closes, when it has no trigger to return to. */
  finalFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await onSubmit();
      if (result.error !== null) {
        setError(result.error);
        return;
      }
      onOpenChange(false);
      await onDone?.(result as Exclude<R, { error: string }>);
      await router.invalidate();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setError(null);
      }}
    >
      <DialogContent className={className} finalFocus={finalFocus}>
        <form className="grid gap-4" onSubmit={send}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? (
              <DialogDescription>{description}</DialogDescription>
            ) : null}
          </DialogHeader>
          {children}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </DialogClose>
            <Button type="submit" disabled={busy || disabled}>
              {busy ? <Spinner /> : null}
              {submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function HandleInput({
  platform,
  value,
  onChange,
  autoFocus,
  error,
}: {
  platform: Platform;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  error?: string;
}) {
  const errorId = useId();
  return (
    <div className="grid gap-1">
      <div className="flex items-center gap-2.5">
        <PlatformBadge platform={platform} size={24} />
        <Input
          aria-label={`${PLATFORM_SPECS[platform].label} handle`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          placeholder={PLATFORM_SPECS[platform].placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="pl-[34px] text-[13px] text-destructive"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

type ByPlatform = Partial<Record<Platform, string>>;

/** Handles found on a new project's website, carried to its page in the history state. */
interface Prefill {
  projectId: string;
  handles: ByPlatform;
}

export const prefillState = (prefill: Prefill): HistoryState =>
  ({ prefill }) as HistoryState;

export const prefillFor = (
  state: HistoryState,
  projectId: string,
): ByPlatform | null => {
  const prefill = (state as { prefill?: Prefill }).prefill;
  return prefill?.projectId === projectId ? prefill.handles : null;
};

/**
 * Adds own accounts on the platforms the project doesn't have yet, in one
 * save. Reads them at once. `prefill` fills the fields; nothing is added
 * until the person saves.
 */
export function AddAccountDialog({
  projectId,
  missing,
  prefill,
  open,
  onOpenChange,
}: {
  projectId: string;
  missing: Platform[];
  prefill?: ByPlatform | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [handles, setHandles] = useState<ByPlatform>(prefill ?? {});
  const [errors, setErrors] = useState<ByPlatform>({});
  const filled = Object.fromEntries(
    missing.flatMap((platform) =>
      handles[platform]?.trim() ? [[platform, handles[platform]]] : [],
    ),
  ) as ByPlatform;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setHandles({});
          setErrors({});
        }
      }}
      title="Add account"
      description="Enter a handle or profile link for each platform you use."
      submit="Add account"
      disabled={!Object.keys(filled).length}
      onSubmit={async () => {
        const result = await addAccounts({
          data: { projectId, handles: filled },
        });
        const fields = result.error !== null ? result.fields : undefined;
        setErrors(fields ?? {});
        // Refused handles are shown under their fields, not again below the form.
        return fields ? { ...result, error: "" } : result;
      }}
    >
      <div className="grid gap-2">
        {missing.map((platform, index) => (
          <HandleInput
            key={platform}
            platform={platform}
            value={handles[platform] ?? ""}
            error={errors[platform]}
            autoFocus={index === 0}
            onChange={(value) => {
              setHandles((prev) => ({ ...prev, [platform]: value }));
              setErrors(({ [platform]: _, ...rest }) => rest);
            }}
          />
        ))}
      </div>
    </FormDialog>
  );
}

/** Fixes an account's handle; it keeps its history. */
export function EditHandleDialog({
  account,
  open,
  onOpenChange,
}: {
  account: { id: string; platform: Platform; handle: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [handle, setHandle] = useState(account.handle);
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Edit ${PLATFORM_SPECS[account.platform].label} account`}
      submit="Save"
      disabled={!handle.trim()}
      onSubmit={() =>
        editAccountHandle({ data: { profileId: account.id, handle } })
      }
    >
      <HandleInput
        platform={account.platform}
        value={handle}
        onChange={setHandle}
        autoFocus
      />
    </FormDialog>
  );
}

export interface CompetitorDraft {
  id: string;
  name: string;
  handles: Partial<Record<Platform, string>>;
}

/** Only the platforms the form changed, an emptied one as "": a teammate's change to another platform stays. */
function changedHandles(
  before: Partial<Record<Platform, string>>,
  after: Partial<Record<Platform, string>>,
) {
  return Object.fromEntries(
    PLATFORMS.flatMap((platform) => {
      const value = after[platform]?.trim() ?? "";
      return value === (before[platform] ?? "") ? [] : [[platform, value]];
    }),
  ) as Partial<Record<Platform, string>>;
}

/** Adds or edits a competitor: a name and one handle per platform. */
export function CompetitorDialog({
  projectId,
  competitor,
  open,
  onOpenChange,
}: {
  projectId: string;
  competitor: CompetitorDraft | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = useState(competitor?.name ?? "");
  const [handles, setHandles] = useState<Partial<Record<Platform, string>>>(
    competitor?.handles ?? {},
  );
  const [website, setWebsite] = useState("");
  const [finding, setFinding] = useState(false);
  const [found, setFound] = useState<string | null>(null);
  const label = competitor ? "Save" : "Add competitor";
  async function find() {
    setFinding(true);
    setFound(null);
    try {
      const result = await findSocials({ data: { website } });
      const hits = Object.entries(result.handles) as [Platform, string][];
      // Fills only empty fields: what the person typed stays.
      setHandles((prev) => ({
        ...Object.fromEntries(hits),
        ...Object.fromEntries(
          Object.entries(prev).filter(([, value]) => value?.trim()),
        ),
      }));
      setFound(
        hits.length
          ? `Found ${hits.length === 1 ? "1 account" : `${hits.length} accounts`}. Check them before saving.`
          : "No accounts linked on this site.",
      );
    } catch (cause) {
      setFound(errorText(cause));
    } finally {
      setFinding(false);
    }
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next && !competitor) {
          setName("");
          setHandles({});
          setWebsite("");
          setFound(null);
        }
      }}
      title={competitor ? "Edit competitor" : "Add competitor"}
      submit={label}
      disabled={
        !name.trim() || !Object.values(handles).some((value) => value?.trim())
      }
      onSubmit={() =>
        upsertCompetitor({
          data: {
            projectId,
            competitorId: competitor?.id,
            name,
            handles: changedHandles(competitor?.handles ?? {}, handles),
            before: competitor?.handles ?? {},
          },
        })
      }
    >
      <div className="grid gap-1.5">
        <Label htmlFor="competitor-name">Name</Label>
        <Input
          id="competitor-name"
          autoFocus
          maxLength={80}
          placeholder="Stridemap"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      {competitor ? null : (
        <div className="grid gap-1.5">
          <Label htmlFor="competitor-website">Website</Label>
          <div className="flex gap-2">
            <Input
              id="competitor-website"
              placeholder="example.com"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                if (website.trim() && !finding) void find();
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={!website.trim() || finding}
              onClick={find}
            >
              {finding ? <Spinner /> : null}
              Find accounts
            </Button>
          </div>
          {found ? (
            <p className="text-[13px] leading-4 text-muted-foreground">
              {found}
            </p>
          ) : null}
        </div>
      )}
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-[13px] leading-4 font-medium">
          Accounts
        </legend>
        {PLATFORMS.map((platform) => (
          <HandleInput
            key={platform}
            platform={platform}
            value={handles[platform] ?? ""}
            onChange={(value) =>
              setHandles((prev) => ({ ...prev, [platform]: value }))
            }
          />
        ))}
      </fieldset>
    </FormDialog>
  );
}
