import { DEFAULT_PERIOD } from "@/lib/periods";
import {
  Link,
  createFileRoute,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import {
  AddAccountDialog,
  prefillFor,
} from "@/client/components/AccountDialogs";
import {
  EmptyState,
  LoadError,
  tableHead,
  tableRow,
} from "@/client/components/bits";
import {
  ActivityCard,
  Card,
  DeltaCell,
  GrowthCard,
  PeriodStrip,
  ReadFailed,
  ShareCard,
  UpdatedFooter,
  formatAverage,
  formatRate,
  type AudienceRow,
} from "@/client/components/blocks";
import { AccountsIllustration } from "@/client/components/Illustrations";
import { PlatformBadge } from "@/client/components/PlatformIcon";
import { ManageMenu } from "@/client/components/ProjectMenu";
import {
  ReadingState,
  ReadingStatus,
  useReading,
} from "@/client/components/Reading";
import { ProjectHeader, headerAction } from "@/client/components/ProjectHeader";
import { Button } from "@/client/components/ui/button";
import {
  engagementRate,
  ifCovered,
  percentDelta,
  pointDelta,
} from "@/lib/metrics";
import { PLATFORM_SPECS, platformColor } from "@/lib/platforms";
import { getAccountsTab, type AccountsTab } from "@/serverFunctions/projects";
import { appRoute } from "../../../_app";

export const Route = createFileRoute("/_app/projects/$projectId/")({
  loaderDeps: ({ search }) => ({ days: search.days ?? DEFAULT_PERIOD }),
  loader: ({ params, deps }) =>
    getAccountsTab({ data: { projectId: params.projectId, days: deps.days } }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.project.name} · OpenAudience`
          : "OpenAudience",
      },
    ],
  }),
  errorComponent: ({ error }) => (
    <LoadError what="this project" error={error} />
  ),
  component: AccountsPage,
});

type Account = AccountsTab["accounts"][number];

function AccountsPage() {
  const data = Route.useLoaderData();
  const { projects } = appRoute.useLoaderData();
  const [adding, setAdding] = useState(false);
  const router = useRouter();
  const prefill = useRouterState({
    select: (state) => prefillFor(state.location.state, data.project.id),
  });
  const avatarUrl =
    projects.find((project) => project.id === data.project.id)?.avatarUrl ??
    null;
  const { accounts, period } = data;
  const rows = accounts.map(audienceRow);
  const reading = useReading(accounts);
  return (
    <>
      <ProjectHeader
        project={{ ...data.project, avatarUrl }}
        days={period.days}
        accounts={accounts.length}
        competitors={data.competitorCount}
        action={
          <ManageMenu
            projectId={data.project.id}
            name={data.project.name}
            canAddAccount={data.missingPlatforms.length > 0}
            onAddAccount={() => setAdding(true)}
          />
        }
      />
      {reading.all ? (
        <ReadingState gaveUp={reading.gaveUp} />
      ) : accounts.length ? (
        <>
          <PeriodStrip accounts={accounts} />
          <div className="grid gap-4 lg:grid-cols-[1.75fr_1fr]">
            <GrowthCard
              rows={rows}
              chartLabel="Followers gained per account"
              showTotal
              spread
            />
            <ShareCard title="Followers by account" rows={rows} />
          </div>
          <ActivityCard
            rows={rows}
            period={period}
            heatLabel={(row) => `Posts per day on ${row.name}`}
          />
          <Engagement accounts={accounts} period={period} />
          <UpdatedFooter
            lastReadAt={data.lastReadAt}
            status={
              <ReadingStatus
                waiting={reading.waiting}
                gaveUp={reading.gaveUp}
                history={reading.history}
              />
            }
            timezone={period.timezone}
          />
        </>
      ) : (
        <EmptyState
          illustration={<AccountsIllustration />}
          title="Your accounts show up here"
          why="Followers, posts and engagement for each platform."
          action={
            <Button className={headerAction} onClick={() => setAdding(true)}>
              <Plus aria-hidden className="size-3.5" strokeWidth={2.2} />
              Add account
            </Button>
          }
        />
      )}
      <AddAccountDialog
        key={`${data.project.id}${prefill ? ":prefill" : ""}`}
        projectId={data.project.id}
        missing={data.missingPlatforms}
        prefill={prefill}
        open={adding || prefill !== null}
        onOpenChange={(open) => {
          setAdding(open);
          // Dropping the history state keeps a reload from opening it again.
          if (!open && prefill)
            router.history.replace(router.state.location.href);
        }}
      />
    </>
  );
}

function audienceRow(account: Account): AudienceRow {
  const label = PLATFORM_SPECS[account.platform].label;
  return {
    id: account.id,
    name: label,
    color: platformColor(account.platform),
    mark: <PlatformBadge platform={account.platform} />,
    listLabel: (
      <>
        <PlatformBadge platform={account.platform} size={28} />
        <span className="min-w-0 grow truncate text-sm leading-[18px]">
          {label}
        </span>
      </>
    ),
    activityLabel: (
      <>
        <PlatformBadge platform={account.platform} size={20} />
        <span className="truncate">{label}</span>
      </>
    ),
    growth: account.growth,
    current: account.current,
    daily: account.daily,
    postsNote: POSTS_NOTES[account.platform],
  };
}

const POSTS_NOTES: Partial<Record<Account["platform"], string>> = {
  x: "Counted from the profile's post total, replies included.",
  facebook:
    "Facebook returns 3 posts per read, so a busy page can show fewer posts than it published.",
};

function Engagement({
  accounts,
  period,
}: {
  accounts: Account[];
  period: AccountsTab["period"];
}) {
  return (
    <Card title="Engagement" flush headerClassName="pt-5 pb-3">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] table-fixed text-sm">
          <thead>
            <tr className={tableHead}>
              <th className="pl-5 text-left font-normal">Account</th>
              <th className="w-45 text-right font-normal">Eng. rate</th>
              <th className="w-45 text-right font-normal">Views / post</th>
              <th className="w-45 text-right font-normal">Likes / post</th>
              <th className="w-45 pr-5 text-right font-normal">
                Comments / post
              </th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => {
              const { current, previous } = account;
              const er = engagementRate(current);
              const perPostCell = (
                key: "viewsPerPost" | "likesPerPost" | "commentsPerPost",
                className?: string,
              ) => (
                <DeltaCell
                  className={className}
                  value={formatAverage(current[key])}
                  delta={percentDelta(
                    current[key],
                    ifCovered(previous, previous[key]),
                  )}
                />
              );
              return (
                <tr key={account.id} className={`${tableRow} h-13`}>
                  <td className="pl-5">
                    <span className="flex items-center gap-3">
                      <PlatformBadge platform={account.platform} size={24} />
                      <Link
                        to="/profiles/$profileId"
                        params={{ profileId: account.id }}
                        search={{ days: period.days }}
                        title={`@${account.handle}`}
                        className="leading-[18px] font-medium hover:underline"
                      >
                        {PLATFORM_SPECS[account.platform].label}
                      </Link>
                      {account.lastError ? (
                        <ReadFailed message={account.lastError} />
                      ) : null}
                    </span>
                  </td>
                  <DeltaCell
                    value={formatRate(er)}
                    delta={pointDelta(
                      er,
                      ifCovered(previous, engagementRate(previous)),
                    )}
                    unit="pt"
                  />
                  {perPostCell("viewsPerPost")}
                  {perPostCell("likesPerPost")}
                  {perPostCell("commentsPerPost", "pr-5")}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
