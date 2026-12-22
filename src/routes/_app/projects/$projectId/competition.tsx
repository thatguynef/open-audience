import {
  createFileRoute,
  useNavigate,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { z } from "zod";
import {
  CompetitorDialog,
  type CompetitorDraft,
} from "@/client/components/AccountDialogs";
import {
  Avatar,
  EmptyState,
  LoadError,
  focusRing,
  formatCount,
  formatSigned,
  tableHead,
  tableRow,
  touchTarget,
} from "@/client/components/bits";
import {
  ActivityCard,
  Card,
  ConfirmDialog,
  DeltaCell,
  DeltaMark,
  GrowthCard,
  RowMenu,
  ShareCard,
  StatCell,
  StatStrip,
  UpdatedFooter,
  tableFigure,
  formatRate,
  formatAverage,
  formatDecimal,
  type AudienceRow,
} from "@/client/components/blocks";
import { CompetitionIllustration } from "@/client/components/Illustrations";
import {
  ReadingStatus,
  failedReads,
  useReading,
} from "@/client/components/Reading";
import { PlatformGlyph } from "@/client/components/PlatformIcon";
import { ManageMenu, addsCompetitor } from "@/client/components/ProjectMenu";
import {
  ProjectHeader,
  Track,
  headerAction,
} from "@/client/components/ProjectHeader";
import { Button } from "@/client/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import {
  competitionView,
  type CompetitionView as View,
  type PlatformFilter,
} from "@/lib/competition";
import { ifCovered, percentDelta, pointDelta } from "@/lib/metrics";
import { DEFAULT_PERIOD } from "@/lib/periods";
import { PLATFORMS, PLATFORM_SPECS, type Platform } from "@/lib/platforms";
import {
  getCompetitionTab,
  removeCompetitor,
} from "@/serverFunctions/projects";
import { appRoute } from "../../../_app";

export const Route = createFileRoute("/_app/projects/$projectId/competition")({
  validateSearch: z.object({
    platform: z
      .enum(["all", ...PLATFORMS])
      .optional()
      .catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ days: search.days ?? DEFAULT_PERIOD }),
  loader: ({ params, deps }) =>
    getCompetitionTab({
      data: { projectId: params.projectId, days: deps.days },
    }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.project.name} · Competition · OpenAudience`
          : "OpenAudience",
      },
    ],
  }),
  errorComponent: ({ error }) => (
    <LoadError what="this project" error={error} />
  ),
  component: CompetitionPage,
});

type ShownBrand = View["brands"][number];

function CompetitionPage() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { projects } = appRoute.useLoaderData();
  const router = useRouter();
  const arrivedToAdd = useRouterState({
    select: (state) => addsCompetitor(state.location.state, data.project.id),
  });
  const [picked, setEditing] = useState<CompetitorDraft | "new" | null>(null);
  const editing = picked ?? (arrivedToAdd ? "new" : null);
  const avatarUrl =
    projects.find((project) => project.id === data.project.id)?.avatarUrl ??
    null;
  const competitors = data.brands.length - 1;
  const brandAccounts = data.brands.flatMap((brand) => brand.accounts);
  const reading = useReading(brandAccounts);
  const all = useMemo(() => competitionView(data.brands, "all"), [data.brands]);
  // One platform: its table of brands, not a matrix with one column.
  const filter: PlatformFilter =
    all.platforms.length === 1
      ? all.platforms[0]!
      : search.platform &&
          search.platform !== "all" &&
          all.platforms.includes(search.platform)
        ? search.platform
        : "all";
  const view = useMemo(
    () => (filter === "all" ? all : competitionView(data.brands, filter)),
    [all, data.brands, filter],
  );
  const rows = view.present.map(audienceRow);
  return (
    <>
      <ProjectHeader
        project={{ ...data.project, avatarUrl }}
        days={data.period.days}
        accounts={data.ownCount}
        competitors={competitors}
        action={
          <ManageMenu
            projectId={data.project.id}
            name={data.project.name}
            canAddAccount={data.ownCount < PLATFORMS.length}
            onAddCompetitor={() => setEditing("new")}
          />
        }
        filter={
          competitors && all.platforms.length > 1 ? (
            <Track
              label="Platform"
              value={filter}
              onChange={(platform) =>
                navigate({ search: (prev) => ({ ...prev, platform }) })
              }
              options={[
                { value: "all" as PlatformFilter, label: "All" },
                ...all.platforms.map((platform) => ({
                  value: platform as PlatformFilter,
                  name: PLATFORM_SPECS[platform].label,
                  label: <PlatformGlyph platform={platform} />,
                })),
              ]}
            />
          ) : null
        }
      />
      {competitors ? (
        <>
          <VersusMedian view={view} filter={filter} />
          {filter === "all" ? (
            <FollowersByPlatform
              view={view}
              projectId={data.project.id}
              onEdit={setEditing}
            />
          ) : (
            <Brands
              view={view}
              filter={filter}
              projectId={data.project.id}
              onEdit={setEditing}
            />
          )}
          <div className="grid gap-4 lg:grid-cols-[1.75fr_1fr]">
            <GrowthCard rows={rows} chartLabel="Followers gained per brand" />
            <ShareCard
              title="Share of followers"
              rows={rows}
              rowHeight="h-13"
            />
          </div>
          <ActivityCard
            rows={rows}
            period={data.period}
            heatLabel={(row) => `Posts per day by ${row.name}`}
          />
          <UpdatedFooter
            lastReadAt={data.lastReadAt}
            warning={failedReads(brandAccounts)}
            reading={reading.waiting > 0}
            status={
              <ReadingStatus
                waiting={reading.waiting}
                gaveUp={reading.gaveUp}
                history={reading.history}
              />
            }
            timezone={data.period.timezone}
          />
        </>
      ) : (
        <EmptyState
          illustration={<CompetitionIllustration />}
          title={`Compare ${data.project.name} with its competitors`}
          why="Their followers, posts and engagement next to yours."
          action={
            <Button className={headerAction} onClick={() => setEditing("new")}>
              <Plus aria-hidden className="size-3.5" strokeWidth={2.2} />
              Add competitor
            </Button>
          }
        />
      )}
      {editing ? (
        <CompetitorDialog
          key={editing === "new" ? "new" : editing.id}
          projectId={data.project.id}
          competitor={editing === "new" ? null : editing}
          open
          onOpenChange={(open) => {
            if (open) return;
            setEditing(null);
            // Dropping the history state keeps a reload from opening it again.
            if (arrivedToAdd)
              router.history.replace(router.state.location.href);
          }}
        />
      ) : null}
    </>
  );
}

/**
 * The brand's picture in a ring of its chart colour: on a 32-unit grid a
 * 2-unit ring, a 2-unit gap and a 24-unit disc.
 */
function BrandAvatar({
  brand,
  size,
  ring = true,
}: {
  brand: ShownBrand;
  size: number;
  ring?: boolean;
}) {
  const frame = ring
    ? { padding: size / 16, border: `${size / 16}px solid ${brand.color}` }
    : null;
  return (
    <span
      aria-hidden
      className="shrink-0 rounded-full"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * (ring ? 0.27 : 0.36)),
        ...frame,
      }}
    >
      <Avatar
        src={brand.avatarUrl}
        name={brand.name}
        className="size-full text-[length:inherit]"
      />
    </span>
  );
}

/** The brand in a table: ringed picture, name and "You" on your own. */
function BrandName({ brand }: { brand: ShownBrand }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <BrandAvatar brand={brand} size={28} />
      <span className="truncate text-sm leading-[18px] font-medium">
        {brand.name}
      </span>
      {brand.isOwn ? (
        <span className="flex h-5 shrink-0 items-center rounded-[10px] bg-matrix/14 px-[7px] text-xs leading-4 font-medium text-you-foreground">
          You
        </span>
      ) : null}
    </span>
  );
}

function audienceRow(brand: ShownBrand): AudienceRow {
  return {
    id: brand.id,
    name: brand.name,
    color: brand.color,
    mark: <BrandAvatar brand={brand} size={24} />,
    listLabel: (
      <>
        <BrandAvatar brand={brand} size={32} />
        <span className="min-w-0 grow truncate text-sm leading-[18px]">
          {brand.name}
        </span>
      </>
    ),
    activityLabel: (
      <>
        <BrandAvatar brand={brand} size={20} ring={false} />
        <span className="truncate">{brand.name}</span>
      </>
    ),
    growth: brand.growth,
    current: brand.current,
    daily: brand.daily,
  };
}

/** "▲ ahead" or "▼ behind" the competitors' median. */
function Versus({
  you,
  median,
}: {
  you: number | null;
  median: number | null;
}) {
  if (you === null || median === null || you === median) return null;
  return (
    <DeltaMark value={you - median} label={you > median ? "ahead" : "behind"} />
  );
}

function MedianNote({ text, of }: { text: string; of: number }) {
  if (!of) return null;
  return (
    <Tooltip>
      <TooltipTrigger
        render={<button type="button" />}
        className={`cursor-default underline decoration-dotted decoration-1 underline-offset-4 ${focusRing}`}
      >
        vs {text} for competitors
      </TooltipTrigger>
      <TooltipContent>
        Median of {of === 1 ? "1 competitor" : `${of} competitors`}
      </TooltipContent>
    </Tooltip>
  );
}

function VersusMedian({
  view,
  filter,
}: {
  view: View;
  filter: PlatformFilter;
}) {
  const { you, medians } = view;
  return (
    <StatStrip>
      <StatCell
        label="New followers"
        value={formatSigned(you.current.newFollowers)}
        delta={
          <Versus
            you={you.current.newFollowers}
            median={medians.newFollowers.value}
          />
        }
        note={
          <MedianNote
            text={formatSigned(
              medians.newFollowers.value === null
                ? null
                : Math.round(medians.newFollowers.value),
            )}
            of={medians.newFollowers.of}
          />
        }
      />
      <StatCell
        label="Posts"
        value={formatCount(you.current.posts)}
        delta={<Versus you={you.current.posts} median={medians.posts.value} />}
        note={
          <MedianNote
            text={
              medians.posts.value === null ||
              Number.isInteger(medians.posts.value)
                ? formatCount(medians.posts.value)
                : formatDecimal(medians.posts.value)
            }
            of={medians.posts.of}
          />
        }
      />
      <StatCell
        label="Engagement rate"
        value={formatRate(you.er)}
        delta={<Versus you={you.er} median={medians.er.value} />}
        note={
          <MedianNote text={formatRate(medians.er.value)} of={medians.er.of} />
        }
      />
    </StatStrip>
  );
}

function useCompetitorActions(projectId: string) {
  const router = useRouter();
  const [removing, setRemoving] = useState<ShownBrand | null>(null);
  const confirm = (
    <ConfirmDialog
      open={removing !== null}
      onOpenChange={(open) => (open ? null : setRemoving(null))}
      title={removing ? `Remove ${removing.name}?` : "Remove competitor?"}
      body="Its history will be deleted."
      action="Remove"
      onConfirm={async () => {
        await removeCompetitor({
          data: { projectId, competitorId: removing!.id },
        });
        await router.invalidate();
      }}
    />
  );
  return { setRemoving, confirm };
}

const draftOf = (brand: ShownBrand): CompetitorDraft => ({
  id: brand.id,
  name: brand.name,
  handles: Object.fromEntries(
    PLATFORMS.flatMap((platform) => {
      const account = brand.byPlatform[platform];
      return account ? [[platform, account.handle]] : [];
    }),
  ),
});

function Menu({
  brand,
  onEdit,
  onRemove,
}: {
  brand: ShownBrand;
  onEdit: (draft: CompetitorDraft) => void;
  onRemove: (brand: ShownBrand) => void;
}) {
  if (brand.isOwn) return <span className="size-7 shrink-0" />;
  return (
    <RowMenu
      label={brand.name}
      onEdit={() => onEdit(draftOf(brand))}
      onRemove={() => onRemove(brand)}
    />
  );
}

type Sort<K extends string> = { key: K; direction: "desc" | "asc" } | null;

/**
 * Rows sorted by a column, largest first on the first click and smallest
 * first on the second; a third goes back to you first, then competitors in
 * the order they were added. Missing values always sort last.
 */
function useSorted<K extends string>(
  brands: ShownBrand[],
  valueOf: (brand: ShownBrand, key: K) => number | null,
) {
  const [sort, setSort] = useState<Sort<K>>(null);
  const rows = useMemo(
    () =>
      sort
        ? [...brands].sort((a, b) => {
            const left = valueOf(a, sort.key);
            const right = valueOf(b, sort.key);
            if (left === null || right === null)
              return left === right ? 0 : left === null ? 1 : -1;
            return sort.direction === "desc" ? right - left : left - right;
          })
        : brands,
    [brands, sort, valueOf],
  );
  const toggle = (key: K) =>
    setSort((now) =>
      now?.key !== key
        ? { key, direction: "desc" }
        : now.direction === "desc"
          ? { key, direction: "asc" }
          : null,
    );
  const ariaSort = (key: K) =>
    sort?.key === key
      ? sort.direction === "desc"
        ? "descending"
        : "ascending"
      : undefined;
  return { rows, sort, toggle, ariaSort };
}

/** A column head that sorts: its label, and an arrow while it is the sort. */
function SortButton<K extends string>({
  column,
  sort,
  onToggle,
  name,
  align,
  children,
}: {
  column: K;
  sort: Sort<K>;
  onToggle: (key: K) => void;
  name: string;
  align: "center" | "end";
  children: ReactNode;
}) {
  const active = sort?.key === column;
  const Arrow = active && sort.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onToggle(column)}
      aria-label={`Sort by ${name}`}
      className={`flex w-full items-center gap-1 rounded-sm [text-transform:inherit] [letter-spacing:inherit] hover:text-foreground ${focusRing} ${touchTarget} ${align === "center" ? "justify-center" : "justify-end"} ${active ? "text-foreground" : ""}`}
    >
      {children}
      <Arrow
        aria-hidden
        className={`size-3 shrink-0 ${active ? "" : "hidden"}`}
        strokeWidth={2.2}
      />
    </button>
  );
}

const followersOf = (brand: ShownBrand, platform: Platform) =>
  brand.byPlatform[platform]?.current.followers ?? null;

/** Brands down, platforms across; a cell's tint grows with its share of the biggest account. */
function FollowersByPlatform({
  view,
  projectId,
  onEdit,
}: {
  view: View;
  projectId: string;
  onEdit: (draft: CompetitorDraft) => void;
}) {
  const { setRemoving, confirm } = useCompetitorActions(projectId);
  const { rows, sort, toggle, ariaSort } = useSorted(view.brands, followersOf);
  const max = useMemo(
    () =>
      Math.max(
        1,
        ...view.brands.flatMap((brand) =>
          view.platforms.map((platform) => followersOf(brand, platform) ?? 0),
        ),
      ),
    [view],
  );
  const cellWidth = `${Math.min(150, 760 / view.platforms.length)}px`;
  return (
    <Card title="Followers by platform" flush>
      <div className="overflow-x-auto">
        <table
          className="w-full border-separate border-spacing-0 text-sm"
          style={{ minWidth: 240 + view.platforms.length * 104 }}
        >
          <thead>
            <tr className="h-10 bg-foreground/[0.02] text-[13px] leading-4 text-muted-foreground">
              <th className="border-y border-border pl-5 text-left font-normal">
                Brand
              </th>
              {view.platforms.map((platform) => (
                <th
                  key={platform}
                  aria-sort={ariaSort(platform)}
                  className="border-y border-border px-1 font-normal"
                  style={{ width: cellWidth }}
                >
                  <SortButton
                    column={platform}
                    sort={sort}
                    onToggle={toggle}
                    name={PLATFORM_SPECS[platform].label}
                    align="center"
                  >
                    <PlatformGlyph platform={platform} size={16} />
                  </SortButton>
                </th>
              ))}
              <th className="w-14 border-y border-border pr-5" />
            </tr>
          </thead>
          <tbody>
            {rows.map((brand) => (
              <tr
                key={brand.id}
                className={`group/row h-14 ${brand.isOwn ? "bg-matrix/6" : ""}`}
              >
                <td className="border-b border-border/70 pl-5 group-last/row:border-0">
                  <BrandName brand={brand} />
                </td>
                {view.platforms.map((platform) => {
                  const followers = followersOf(brand, platform);
                  return (
                    <td
                      key={platform}
                      className="border-b border-border/70 px-1 group-last/row:border-0"
                    >
                      <span
                        className={`flex h-8 items-center justify-center rounded-md font-mono text-[13px] leading-4 tabular-nums ${followers === null ? "text-muted-foreground" : ""}`}
                        style={
                          followers === null
                            ? undefined
                            : { backgroundColor: matrixTint(followers / max) }
                        }
                      >
                        {followers === null
                          ? "–"
                          : formatCount(followers, true)}
                      </span>
                    </td>
                  );
                })}
                <td className="border-b border-border/70 pr-5 group-last/row:border-0">
                  <span className="flex justify-end">
                    <Menu
                      brand={brand}
                      onEdit={onEdit}
                      onRemove={setRemoving}
                    />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {confirm}
    </Card>
  );
}

/**
 * A cell's tint from its share of the biggest account, between the theme's
 * --matrix-low and --matrix-high.
 */
const matrixTint = (share: number) =>
  `color-mix(in oklab, var(--matrix) calc(var(--matrix-low) + (var(--matrix-high) - var(--matrix-low)) * ${share.toFixed(3)}), transparent)`;

type BrandColumn =
  | "followers"
  | "newFollowers"
  | "posts"
  | "replies"
  | "er"
  | "viewsPerPost";

const brandValue = (brand: ShownBrand, column: BrandColumn): number | null => {
  if (!brand.accounts.length) return null;
  if (column === "er") return brand.er;
  if (column === "replies") return brand.replies?.current ?? null;
  return brand.current[column];
};

const BRAND_COLUMNS: { key: BrandColumn; label: string }[] = [
  { key: "followers", label: "Followers" },
  { key: "newFollowers", label: "New followers" },
  { key: "posts", label: "Posts" },
  { key: "replies", label: "Replies" },
  { key: "er", label: "Eng. rate" },
  { key: "viewsPerPost", label: "Views / post" },
];

/** One platform: each brand's figures with their change over the previous period. */
function Brands({
  view,
  filter,
  projectId,
  onEdit,
}: {
  view: View;
  filter: PlatformFilter;
  projectId: string;
  onEdit: (draft: CompetitorDraft) => void;
}) {
  const { setRemoving, confirm } = useCompetitorActions(projectId);
  const { rows, sort, toggle, ariaSort } = useSorted(view.brands, brandValue);
  const label = filter === "all" ? "" : PLATFORM_SPECS[filter].label;
  // Only X accounts have replies read.
  const showsReplies = view.present.some((brand) => brand.replies);
  const columns = BRAND_COLUMNS.filter(
    (column) => column.key !== "replies" || showsReplies,
  );
  return (
    <Card title="Brands" flush>
      <div className="overflow-x-auto">
        <table
          className="w-full table-fixed text-sm"
          style={{ minWidth: 200 + columns.length * 120 + 56 }}
        >
          <thead>
            <tr className={tableHead}>
              <th className="pl-5 text-left font-normal">Brand</th>
              {columns.map((column) => (
                <th
                  key={column.key}
                  aria-sort={ariaSort(column.key)}
                  className="w-30 text-right font-normal"
                >
                  <SortButton
                    column={column.key}
                    sort={sort}
                    onToggle={toggle}
                    name={column.label}
                    align="end"
                  >
                    {column.label}
                  </SortButton>
                </th>
              ))}
              <th className="w-14 pr-5" />
            </tr>
          </thead>
          <tbody>
            {rows.map((brand) => {
              if (!brand.accounts.length) {
                return (
                  <tr
                    key={brand.id}
                    className={`${tableRow} h-14 text-muted-foreground`}
                  >
                    <td className="pl-5 [&_[aria-hidden]]:opacity-60">
                      <BrandName brand={brand} />
                    </td>
                    <td
                      colSpan={columns.length}
                      className="text-right text-[13px]"
                    >
                      Not on {label}
                    </td>
                    <td className="pr-5">
                      <span className="flex justify-end">
                        <Menu
                          brand={brand}
                          onEdit={onEdit}
                          onRemove={setRemoving}
                        />
                      </span>
                    </td>
                  </tr>
                );
              }
              const { current, previous } = brand;
              return (
                <tr
                  key={brand.id}
                  className={`${tableRow} h-14 ${brand.isOwn ? "bg-matrix/6 hover:bg-matrix/8" : ""}`}
                >
                  <td className="pl-5">
                    <BrandName brand={brand} />
                  </td>
                  <td className="text-right">
                    <span className={tableFigure}>
                      {formatCount(current.followers, true)}
                    </span>
                  </td>
                  <DeltaCell
                    value={formatSigned(current.newFollowers)}
                    delta={percentDelta(
                      current.newFollowers,
                      ifCovered(previous, previous.newFollowers),
                    )}
                  />
                  <DeltaCell
                    value={formatCount(current.posts)}
                    delta={percentDelta(
                      current.posts,
                      ifCovered(previous, previous.posts),
                    )}
                  />
                  {showsReplies && (
                    <DeltaCell
                      value={formatCount(brand.replies?.current ?? null)}
                      delta={percentDelta(
                        brand.replies?.current ?? null,
                        brand.replies?.previous ?? null,
                      )}
                    />
                  )}
                  <DeltaCell
                    value={formatRate(brand.er)}
                    delta={pointDelta(
                      brand.er,
                      ifCovered(previous, brand.erPrevious),
                    )}
                    unit="pt"
                  />
                  <DeltaCell
                    value={formatAverage(current.viewsPerPost)}
                    delta={percentDelta(
                      current.viewsPerPost,
                      ifCovered(previous, previous.viewsPerPost),
                    )}
                  />
                  <td className="pr-5">
                    <span className="flex justify-end">
                      <Menu
                        brand={brand}
                        onEdit={onEdit}
                        onRemove={setRemoving}
                      />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {confirm}
    </Card>
  );
}
