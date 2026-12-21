import {
  Link,
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { ChevronRight, MoreHorizontal } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { EditHandleDialog } from "@/client/components/AccountDialogs";
import {
  EngagementCard,
  PostingCard,
  PostsCard,
} from "@/client/components/AccountCards";
import { PageMain } from "@/client/components/AppShell";
import { Avatar, LoadError, focusRing } from "@/client/components/bits";
import {
  ConfirmDialog,
  GrowthCard,
  PeriodStrip,
  UpdatedFooter,
  readWarning,
  clockTime,
  errorText,
} from "@/client/components/blocks";
import { PageHeader } from "@/client/components/PageHeader";
import { PlatformBadge } from "@/client/components/PlatformIcon";
import { Track } from "@/client/components/ProjectHeader";
import { buttonVariants } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import {
  DEFAULT_PERIOD,
  PERIODS,
  PERIOD_LABELS,
  periodSearch,
} from "@/lib/periods";
import { PLATFORM_SPECS, platformColor } from "@/lib/platforms";
import {
  getAccountDetail,
  refreshAccount,
  removeAccount,
  type AccountDetail,
} from "@/serverFunctions/projects";
import { ReadingStatus, useReading } from "@/client/components/Reading";

export const Route = createFileRoute("/_app/profiles/$profileId")({
  validateSearch: periodSearch,
  loaderDeps: ({ search }) => ({ days: search.days ?? DEFAULT_PERIOD }),
  loader: ({ params, deps }) =>
    getAccountDetail({
      data: { profileId: params.profileId, days: deps.days },
    }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `${PLATFORM_SPECS[loaderData.account.platform].label} @${
              loaderData.account.handle
            } · OpenAudience`
          : "OpenAudience",
      },
    ],
  }),
  errorComponent: ({ error }) => (
    <PageMain>
      <LoadError what="this account" error={error} />
    </PageMain>
  ),
  component: ProfilePage,
});

function ProfilePage() {
  const detail = Route.useLoaderData();
  const navigate = useNavigate({ from: Route.fullPath });
  const { account, period, project } = detail;
  const reading = useReading([account]);
  const platform = PLATFORM_SPECS[account.platform].label;
  const color = platformColor(account.platform);
  return (
    <PageMain style={{ "--illustration": color } as CSSProperties}>
      <PageHeader
        backLink={
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-[13px] leading-4 text-muted-foreground"
          >
            <Link
              to="/projects/$projectId"
              params={{ projectId: project.id }}
              search={{ days: period.days }}
              className="hover:text-foreground"
            >
              {project.name}
            </Link>
            <ChevronRight aria-hidden className="size-3 text-faint" />
            <Link
              to={
                detail.isOwn
                  ? "/projects/$projectId"
                  : "/projects/$projectId/competition"
              }
              params={{ projectId: project.id }}
              search={{ days: period.days }}
              className="hover:text-foreground"
            >
              {detail.isOwn ? "Accounts" : "Competition"}
            </Link>
            <ChevronRight aria-hidden className="size-3 text-faint" />
            <span aria-current="page" className="text-foreground">
              {platform}
            </span>
          </nav>
        }
        title={
          <span className="flex items-center gap-3.5">
            <span className="relative size-10 shrink-0">
              <Avatar
                src={account.avatarUrl}
                name={account.displayName ?? account.handle}
                className="size-10 text-xs"
                eager
              />
              <span className="absolute -right-1 -bottom-1 flex rounded-full bg-panel p-0.5">
                <PlatformBadge platform={account.platform} size={16} />
              </span>
            </span>
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
              <span className="truncate">{platform}</span>
              <a
                href={account.url}
                target="_blank"
                rel="noreferrer"
                className="text-base leading-5 font-normal tracking-normal text-muted-foreground hover:text-foreground hover:underline"
              >
                @{account.handle}
              </a>
            </span>
          </span>
        }
        actions={
          <>
            <Track
              label="Period"
              options={PERIODS.map((days) => ({
                value: days,
                label: PERIOD_LABELS[days],
              }))}
              value={period.days}
              onChange={(days) => navigate({ search: { days } })}
            />
            {detail.isOwn ? (
              <Link
                to="/projects/$projectId/competition"
                params={{ projectId: project.id }}
                search={{ days: period.days, platform: account.platform }}
                className={buttonVariants({ variant: "outline" })}
              >
                Compare
              </Link>
            ) : null}
            <AccountMenu detail={detail} />
          </>
        }
      />
      <PeriodStrip accounts={[account]} replies={detail.replies} />
      <div className="grid items-start gap-4 lg:auto-rows-[minmax(25.25rem,auto)] lg:grid-cols-[1.67fr_1fr]">
        <GrowthCard
          rows={[
            {
              id: account.id,
              name: `@${account.handle}`,
              color,
              growth: account.growth,
              current: account.current,
            },
          ]}
          chartLabel={`Followers gained by @${account.handle} per day`}
          showTotal
          legend={false}
          className="self-stretch"
        />
        <PostingCard
          platform={account.platform}
          posts={account.current.posts}
          daily={account.daily}
          period={period}
        />
      </div>
      <EngagementCard
        platform={account.platform}
        engagement={detail.engagement}
      />
      <PostsCard
        platform={account.platform}
        top={detail.bestPosts}
        recent={detail.newestPosts}
        days={period.days}
        lastPostAt={detail.lastPostAt}
        onShowLonger={() => navigate({ search: { days: 90 } })}
      />
      <UpdatedFooter
        lastReadAt={account.lastSnapshotAt}
        warning={account.lastError ? readWarning(account.lastError) : undefined}
        reading={reading.waiting > 0}
        status={
          <ReadingStatus
            waiting={reading.waiting}
            gaveUp={reading.gaveUp}
            history={reading.history}
          />
        }
        timezone={period.timezone}
      />
    </PageMain>
  );
}

/** Refresh now, and for an own account Edit handle and Remove account. */
function AccountMenu({ detail }: { detail: AccountDetail }) {
  const { account, project, refresh, period } = detail;
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  // Opening the menu renders it again, so a wait that ended meanwhile lifts.
  const [menuOpen, setMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const waiting =
    refresh.nextAt !== null && Date.parse(refresh.nextAt) > Date.now();
  const label = PLATFORM_SPECS[account.platform].label;
  async function refreshNow() {
    setRefreshing(true);
    // A read takes several seconds: the toast shows it's under way, then what came of it.
    const id = toast.loading(`Refreshing @${account.handle}…`);
    try {
      const result = await refreshAccount({ data: { profileId: account.id } });
      await router.invalidate();
      if (result.ok) toast.success(`Refreshed @${account.handle}`, { id });
      else toast.error(result.error, { id });
    } catch (cause) {
      toast.error(errorText(cause), { id });
      await router.invalidate();
    } finally {
      setRefreshing(false);
    }
  }
  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger
          aria-label={`${label} account menu`}
          className={cn(
            buttonVariants({ variant: "outline", size: "icon" }),
            focusRing,
          )}
        >
          <MoreHorizontal aria-hidden className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem
            disabled={waiting || refreshing}
            onClick={refreshNow}
            className="justify-between gap-3"
          >
            Refresh now
            <span className="font-mono text-[11px] leading-4 text-faint">
              {waiting
                ? `after ${clockTime(
                    new Date(refresh.nextAt!),
                    period.timezone,
                  )}`
                : `~$${refresh.dollars.toFixed(3)}`}
            </span>
          </DropdownMenuItem>
          {detail.isOwn ? (
            <>
              <DropdownMenuItem onClick={() => setEditing(true)}>
                Edit handle
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setRemoving(true)}
              >
                Remove account
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {editing ? (
        <EditHandleDialog account={account} open onOpenChange={setEditing} />
      ) : null}
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title={`Remove ${label} account?`}
        body="Its history will be deleted."
        action="Remove"
        onConfirm={async () => {
          await removeAccount({ data: { profileId: account.id } });
          await router.navigate({
            to: "/projects/$projectId",
            params: { projectId: project.id },
            search: { days: period.days },
          });
          await router.invalidate();
        }}
      />
    </>
  );
}
