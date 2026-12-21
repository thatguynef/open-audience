import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { CheckIcon, CircleHelp, CopyIcon } from "lucide-react";
import { toast } from "sonner";
import { appRoute } from "@/routes/_app";
import { cn } from "cn";
import { PageMain } from "@/client/components/AppShell";
import { LoadError, StatusPill } from "@/client/components/bits";
import {
  Card,
  ConfirmDialog,
  DAILY_READ_UTC_HOUR,
  clockTime,
  readDay,
} from "@/client/components/blocks";
import { Track } from "@/client/components/ProjectHeader";
import { Button, buttonVariants } from "@/client/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { Spinner } from "@/client/components/ui/spinner";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/client/components/ui/popover";
import { PlatformGlyph } from "@/client/components/PlatformIcon";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import { useThemePreference, type ThemePreference } from "@/client/lib/theme";
import {
  deleteAllData,
  exportData,
  getSettingsPage,
  readNow,
  updateSettings,
  type SettingsPage as Page,
} from "@/serverFunctions/projects";

export const Route = createFileRoute("/_app/settings")({
  loader: () => getSettingsPage(),
  head: () => ({ meta: [{ title: "Settings · OpenAudience" }] }),
  errorComponent: ({ error }) => <LoadError what="settings" error={error} />,
  component: SettingsPage,
});

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card
      title={title}
      aside={action}
      flush
      headerClassName={action ? "pt-3 pb-1" : "pt-4 pb-2"}
    >
      <div className="divide-y divide-border/70">{children}</div>
    </Card>
  );
}

function Row({
  label,
  help,
  children,
}: {
  label: string;
  help?: string;
  children: ReactNode;
}) {
  const title = (
    <span className="flex items-center gap-1.5 text-sm leading-[18px]">
      {label}
      {help ? (
        <Tooltip>
          <TooltipTrigger
            aria-label={help}
            className="rounded-full text-muted-foreground hover:text-foreground"
          >
            <CircleHelp aria-hidden className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent className="max-w-64">{help}</TooltipContent>
        </Tooltip>
      ) : null}
    </span>
  );
  return (
    <div className="flex min-h-13 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2.5">
      {title}
      <div className="flex min-w-0 items-center gap-2 text-[13px] leading-4 text-muted-foreground">
        {children}
      </div>
    </div>
  );
}

/** The dot between two values in a row; a text "·" is barely visible at 13px. */
function Dot() {
  return (
    <span
      aria-hidden
      className="size-[3px] shrink-0 rounded-full bg-current opacity-70"
    />
  );
}

function LastRead({
  iso,
  timezone,
  accounts,
}: {
  iso: string | null;
  timezone: string;
  accounts: number;
}) {
  if (!iso) return <>Not yet</>;
  const when = readDay(iso, timezone);
  return (
    <>
      <span>{`${when[0]!.toUpperCase()}${when.slice(1)}`}</span>
      <Dot />
      <span>{accounts === 1 ? "1 account" : `${accounts} accounts`}</span>
    </>
  );
}

const dollars = (value: number) =>
  value > 0 && value < 0.01 ? "< $0.01" : `$${value.toFixed(2)}`;

/** The monthly estimate; hovering or clicking it shows it per project and account. */
function CostBreakdown({
  dollarsPerMonth,
  costs,
}: {
  dollarsPerMonth: number;
  costs: Page["state"]["costs"];
}) {
  const label = `≈ ${dollars(dollarsPerMonth)} / month`;
  if (!costs.length) return <span>{label}</span>;
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={150}
        className="rounded-sm underline decoration-dotted underline-offset-4 hover:text-foreground"
      >
        {label}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-(--available-height) w-80 gap-3 overflow-y-auto p-3"
      >
        {costs.map((project) => (
          <div key={project.projectId} className="grid gap-1.5">
            <div className="flex items-center justify-between gap-3 text-[13px] font-medium">
              <span className="truncate">{project.project}</span>
              <span className="font-mono">
                {dollars(project.dollarsPerMonth)}
              </span>
            </div>
            <ul className="grid gap-1">
              {project.accounts.map((account) => (
                <li
                  key={account.id}
                  className="flex items-center gap-2 text-xs text-muted-foreground"
                >
                  <PlatformGlyph platform={account.platform} size={12} />
                  <span className="min-w-0 flex-1 truncate">
                    {account.competitor ? `${account.competitor} · ` : ""}@
                    {account.handle}
                  </span>
                  <span className="font-mono">
                    {account.paused
                      ? "Paused"
                      : dollars(account.dollarsPerMonth)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/** treg's mark: two squares on a black tile. */
function TregLogo() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-4 shrink-0">
      <rect width="16" height="16" rx="4" className="fill-foreground" />
      <rect
        x="3.5"
        y="3.5"
        width="5"
        height="5"
        rx="1"
        className="fill-background"
      />
      <rect
        x="7.5"
        y="7.5"
        width="5"
        height="5"
        rx="1"
        className="fill-background"
      />
    </svg>
  );
}

function download(filename: string, type: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SettingsPage() {
  const page = Route.useLoaderData();
  return (
    <PageMain narrow>
      <h1 className="text-[22px] leading-9 font-semibold tracking-[-0.02em]">
        Settings
      </h1>
      <General page={page} />
      <Data page={page} />
      <AiClients mcpUrl={page.mcpUrl} tokensUrl={page.tokensUrl} />
      <Export />
      {page.isAdmin ? <DangerZone /> : null}
    </PageMain>
  );
}

/** Saves only what changed; the controls wait while a save is on its way. */
function useSave() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  async function save(change: Partial<Page["settings"]>) {
    setSaving(true);
    try {
      await updateSettings({ data: change });
      await router.invalidate();
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Couldn't save the setting.",
      );
    } finally {
      setSaving(false);
    }
  }
  return { saving, save };
}

function General({ page }: { page: Page }) {
  const { saving, save } = useSave();
  const { themePreference, setThemePreference } = useThemePreference();
  // Some browsers leave UTC out of their list.
  const [zones] = useState(() => [
    ...new Set([
      "UTC",
      page.settings.timezone,
      ...Intl.supportedValuesOf("timeZone"),
    ]),
  ]);
  return (
    <Section title="General">
      <Row label="Time zone">
        <Select
          value={page.settings.timezone}
          disabled={saving}
          onValueChange={(timezone) => timezone && save({ timezone })}
        >
          <SelectTrigger
            aria-label="Time zone"
            className="gap-2 bg-card pr-2.5 pl-3 text-[13px] leading-4 text-foreground [&_svg]:size-3"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-80">
            {zones.map((zone) => (
              <SelectItem key={zone} value={zone}>
                {zone.replaceAll("_", " ")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Row>
      <Row label="Week starts on">
        <Track
          label="Week starts on"
          value={page.settings.weekStart}
          disabled={saving}
          onChange={(weekStart) => save({ weekStart })}
          options={[
            { value: "monday", label: "Monday" },
            { value: "sunday", label: "Sunday" },
          ]}
        />
      </Row>
      <Row label="Theme">
        <Track<ThemePreference>
          label="Theme"
          value={themePreference}
          onChange={setThemePreference}
          options={[
            { value: "system", label: "System" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
        />
      </Row>
    </Section>
  );
}

function Data({ page }: { page: Page }) {
  const router = useRouter();
  const [reading, setReading] = useState(false);
  const { state, settings } = page;
  const readAt = new Date();
  readAt.setUTCHours(DAILY_READ_UTC_HOUR, 0, 0, 0);
  async function read() {
    setReading(true);
    try {
      const totals = await readNow();
      const parts = [`Read ${totals.read}`];
      if (totals.failed) parts.push(`${totals.failed} failed`);
      if (totals.skipped)
        parts.push(
          `${totals.skipped} skipped: already tried today, paused or over the day's budget`,
        );
      if (totals.remaining)
        parts.push(`${totals.remaining} left for the next daily read`);
      if (totals.stopped) parts.push(`Stopped: ${totals.stopped}`);
      toast(parts.join(" · "));
      await router.invalidate();
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Couldn't read the accounts.",
      );
    } finally {
      setReading(false);
    }
  }
  return (
    <Section
      title="Data"
      action={
        state.unread && page.connected ? (
          <Button variant="outline" size="sm" onClick={read} disabled={reading}>
            {reading ? <Spinner /> : null}
            Read now
          </Button>
        ) : null
      }
    >
      <Row
        label="Daily read"
        help="Followers and posts of every account are read once a day at this time."
      >
        <span className="font-mono">
          {clockTime(readAt, settings.timezone)}
        </span>
        {settings.timezone === "UTC" ? null : (
          <>
            <Dot />
            <span>06:00 UTC</span>
          </>
        )}
      </Row>
      <Row label="Last read">
        <LastRead
          iso={state.lastReadAt}
          timezone={settings.timezone}
          accounts={state.accounts}
        />
      </Row>
      <Row label="Source">
        <span className="flex items-center gap-1.5 font-medium text-foreground">
          <TregLogo />
          treg
        </span>
        {page.connected ? (
          <StatusPill tone="good" bare className="ml-1">
            Connected
          </StatusPill>
        ) : (
          <>
            <StatusPill tone="warning">Not connected</StatusPill>
            <a
              href="https://treg.to"
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Get a treg token
            </a>
          </>
        )}
      </Row>
      <Row
        label="Estimated cost"
        help="Every account read once a day for 30 days, at treg's prices. A new account also costs up to $0.50 once, for its last 90 days of posts, and an X account up to $0.10 more, for its replies."
      >
        <CostBreakdown
          dollarsPerMonth={state.dollarsPerMonth}
          costs={state.costs}
        />
      </Row>
    </Section>
  );
}

/** A first question about a project the team tracks, so the answer has data. */
const firstQuestion = (project: string) =>
  `How did my ${project} social accounts do this week?`;

/** Connect an AI client to the Gateway, which serves this app's tools at its one MCP address. */
type Agent = "claude" | "chatgpt" | "claudeCode" | "other";

/** Connect an AI client to the Gateway, which serves this app's tools at its one MCP address. */
function AiClients({
  mcpUrl,
  tokensUrl,
}: {
  mcpUrl: string | null;
  tokensUrl: string | null;
}) {
  const [agent, setAgent] = useState<Agent>("claude");
  const { projects } = appRoute.useLoaderData();
  const project = projects[0]?.name;
  if (!mcpUrl) return null;
  const steps: Record<Agent, { how: string; copy: ReactNode }> = {
    claude: {
      how: "Settings → Connectors → Add custom connector",
      copy: <Copyable value={mcpUrl} label="Copy the MCP address" />,
    },
    chatgpt: {
      how: "Settings → Apps → Create, with this address",
      copy: <Copyable value={mcpUrl} label="Copy the MCP address" />,
    },
    claudeCode: {
      how: "Run in a terminal, then /mcp → everyapp → Authenticate",
      copy: (
        <Copyable
          value={`claude mcp add --transport http everyapp ${mcpUrl}`}
          label="Copy the Claude Code command"
        />
      ),
    },
    other: {
      how: "Add this address as an HTTP MCP server. If it can't sign in to Every App, give it an access token instead.",
      copy: (
        <>
          <Copyable value={mcpUrl} label="Copy the MCP address" />
          {tokensUrl ? (
            <a
              href={tokensUrl}
              target="_blank"
              rel="noreferrer"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "ml-auto",
              )}
            >
              Create an access token
            </a>
          ) : null}
        </>
      ),
    },
  };
  const { how, copy } = steps[agent];
  return (
    <Section title="AI clients">
      <Row label="Agent">
        <Track<Agent>
          label="Agent"
          value={agent}
          onChange={setAgent}
          options={[
            { value: "claude", label: "Claude" },
            { value: "chatgpt", label: "ChatGPT" },
            { value: "claudeCode", label: "Claude Code" },
            { value: "other", label: "Other" },
          ]}
        />
      </Row>
      <div className="grid gap-2 px-5 py-3 text-[13px] leading-4 text-muted-foreground">
        <p>{how}</p>
        <div className="flex min-w-0 items-center gap-2">{copy}</div>
      </div>
      {project ? (
        <Row label="Try asking">
          <Copyable
            value={firstQuestion(project)}
            label="Copy the question"
            plain
          />
        </Row>
      ) : null}
    </Section>
  );
}

function Copyable({
  value,
  label,
  plain = false,
}: {
  value: string;
  label: string;
  plain?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <>
      <span
        className={
          plain ? "min-w-0 truncate" : "min-w-0 truncate font-mono text-xs"
        }
        title={value}
      >
        {value}
      </span>
      <Button variant="ghost" size="icon-sm" onClick={copy} aria-label={label}>
        {copied ? <CheckIcon /> : <CopyIcon />}
      </Button>
    </>
  );
}

function Export() {
  const [busy, setBusy] = useState<"csv" | "json" | null>(null);
  async function run(format: "csv" | "json") {
    setBusy(format);
    try {
      // One request, then every file at once, so the browser sees them as one download.
      const files = await exportData({ data: { format } });
      for (const file of files) download(file.filename, file.type, file.body);
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Couldn't export the data.",
      );
    } finally {
      setBusy(null);
    }
  }
  return (
    <Section title="Export">
      <Row label="Download all data">
        <Button
          variant="outline"
          size="sm"
          className="text-foreground"
          onClick={() => run("csv")}
          disabled={busy !== null}
        >
          {busy === "csv" ? <Spinner /> : null}
          CSV
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="text-foreground"
          onClick={() => run("json")}
          disabled={busy !== null}
        >
          {busy === "json" ? <Spinner /> : null}
          JSON
        </Button>
      </Row>
    </Section>
  );
}

function DangerZone() {
  const [confirming, setConfirming] = useState(false);
  const navigate = useNavigate();
  const router = useRouter();
  return (
    <Section title="Danger zone">
      <Row label="Delete all data">
        <Button
          variant="outline"
          size="sm"
          className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => setConfirming(true)}
        >
          Delete
        </Button>
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title="Delete all data?"
          body="Every project, account, competitor and their history are deleted for the whole team. This can't be undone."
          action="Delete all data"
          onConfirm={async () => {
            await deleteAllData({ data: { confirm: true } });
            await navigate({ to: "/" });
            await router.invalidate();
          }}
        />
      </Row>
    </Section>
  );
}
