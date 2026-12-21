import { isAdmin } from "@every-app/sdk/server";
import {
  and,
  asc,
  eq,
  exists,
  inArray,
  isNull,
  notExists,
  sql,
  type SQL,
} from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  competitors,
  orgSettings,
  posts,
  replies,
  profileSnapshots,
  profiles,
  projects,
} from "@/db/schema";
import { parseHandle, toUrl } from "@/lib/handles";
import { PLATFORMS, PLATFORM_SPECS, type Platform } from "@/lib/platforms";
import { discoverSocials, isPublicUrl } from "./discover";
import { MAX_PROFILES, ProfileError, type Profile } from "./profiles";
import { isTimeZone, type Member } from "./settings";
import type { Source } from "./scrape";
import { readMany, utcDate } from "./snapshot";
import type { Discovered } from "./socialLinks";

// Projects, their own accounts and their competitors. Every function takes
// the organization from the signed-in user and checks each id the client
// sends against it: an id from another organization is NotFound.

export class NotFound extends Error {
  constructor(what: string) {
    super(`No ${what} with that id.`);
  }
}

type Project = typeof projects.$inferSelect;
type Competitor = typeof competitors.$inferSelect;

const id = z.string().uuid();
const name = z.string().trim().min(1, "Enter a name").max(80);
const handle = z.string().trim().max(200);

export const projectIdInput = z.object({ projectId: id }).strict();
/** "example.com" or a full http(s) URL; empty is none. */
const website = z
  .string()
  .trim()
  .max(2048)
  .transform((value, ctx) => {
    if (!value) return null;
    const url = toUrl(value);
    if (url && isPublicUrl(url)) return url.href;
    ctx.addIssue({
      code: "custom",
      message: "Enter a website like example.com",
    });
    return z.NEVER;
  });

export const findSocialsInput = z.object({ website }).strict();

export const createProjectInput = z
  .object({
    name,
    website: website.optional(),
    /** The browser's, kept as the organization's when it has no settings yet. */
    timezone: z.string().refine(isTimeZone).optional(),
  })
  .strict();
export const renameProjectInput = z.object({ projectId: id, name }).strict();
export const addProfileInput = z
  .object({
    projectId: id.describe("The project, from list_projects"),
    platform: z.enum(PLATFORMS),
    handle: handle
      .min(1, "Enter a handle or profile URL")
      .describe("A handle (routeloop or @routeloop) or a profile URL"),
    competitor: name
      .optional()
      .describe(
        "The competitor's name: the account joins it, made when the project has none by that name. Left out: the project's own account.",
      ),
  })
  .strict();

export const addAccountsInput = z
  .object({
    projectId: id,
    handles: z.partialRecord(z.enum(PLATFORMS), handle),
  })
  .strict();
export const editHandleInput = z
  .object({ profileId: id, handle: handle.min(1) })
  .strict();
/**
 * Only the platforms that change: a handle adds or replaces that account, an
 * empty one removes it. `before`: the accounts as the form showed them.
 */
export const competitorInput = z
  .object({
    projectId: id,
    competitorId: id.optional(),
    name,
    handles: z.partialRecord(z.enum(PLATFORMS), handle),
    before: z.partialRecord(z.enum(PLATFORMS), handle).default({}),
  })
  .strict();
export const competitorIdInput = z
  .object({ projectId: id, competitorId: id })
  .strict();

/** The project when it is the organization's; check it before using anything read beside it. */
export async function findProject(
  orgId: string,
  projectId: string,
): Promise<Project | null> {
  const [row] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.orgId, orgId), eq(projects.id, projectId)));
  return row ?? null;
}

async function assertProject(
  orgId: string,
  projectId: string,
): Promise<Project> {
  const row = await findProject(orgId, projectId);
  if (!row) throw new NotFound("project");
  return row;
}

async function findCompetitor(
  orgId: string,
  projectId: string,
  competitorId: string,
): Promise<Competitor | null> {
  const [row] = await db
    .select()
    .from(competitors)
    .where(
      and(
        eq(competitors.orgId, orgId),
        eq(competitors.projectId, projectId),
        eq(competitors.id, competitorId),
      ),
    );
  return row ?? null;
}

async function assertCompetitor(
  orgId: string,
  projectId: string,
  competitorId: string,
): Promise<Competitor> {
  const row = await findCompetitor(orgId, projectId, competitorId);
  if (!row) throw new NotFound("competitor");
  return row;
}

export async function assertProfile(
  orgId: string,
  profileId: string,
): Promise<Profile> {
  const [row] = await db
    .select()
    .from(profiles)
    .where(and(eq(profiles.orgId, orgId), eq(profiles.id, profileId)));
  if (!row) throw new NotFound("account");
  return row;
}

export function listProjects(orgId: string): Promise<Project[]> {
  return db
    .select()
    .from(projects)
    .where(eq(projects.orgId, orgId))
    .orderBy(asc(projects.createdAt), asc(projects.id));
}

export async function createProject(
  orgId: string,
  input: { name: string; website?: string | null; timezone?: string },
) {
  const insert = db
    .insert(projects)
    .values({
      id: crypto.randomUUID(),
      orgId,
      name: input.name.trim(),
      website: input.website ?? null,
    })
    .returning();
  if (!input.timezone) return (await insert)[0]!;
  const [[row]] = await db.batch([
    insert,
    db
      .insert(orgSettings)
      .values({ orgId, timezone: input.timezone })
      .onConflictDoNothing(),
  ]);
  return row!;
}

/**
 * A new project website's accounts, for the person to confirm before anything
 * is added, and its icon, kept as the project's picture. Reads the site once.
 */
export async function discoverProjectSocials(
  project: Project,
  fetcher: typeof fetch = fetch,
): Promise<Discovered> {
  if (!project.website) return { handles: {}, iconUrl: null };
  const found = await discoverSocials(project.website, fetcher);
  if (found.iconUrl) {
    await db
      .update(projects)
      .set({ iconUrl: found.iconUrl })
      .where(
        and(eq(projects.orgId, project.orgId), eq(projects.id, project.id)),
      );
  }
  return found;
}

export async function renameProject(
  orgId: string,
  input: { projectId: string; name: string },
): Promise<void> {
  await assertProject(orgId, input.projectId);
  await db
    .update(projects)
    .set({ name: input.name.trim() })
    .where(and(eq(projects.orgId, orgId), eq(projects.id, input.projectId)));
}

/** Deletes the project with its accounts, competitors and their history: an owner or admin only, as deleting all data is. */
export async function deleteProject(
  user: Member,
  projectId: string,
): Promise<void> {
  if (!isAdmin(user))
    throw new ProfileError(
      "Only an owner or admin of the team can delete a project.",
    );
  await assertProject(user.orgId, projectId);
  await db
    .delete(projects)
    .where(and(eq(projects.orgId, user.orgId), eq(projects.id, projectId)));
}

/** The handle in `input`, or null when it isn't one for this platform. */
function tryParse(platform: Platform, input: string): string | null {
  const parsed = parseHandle(input, platform);
  return parsed && parsed.platform === platform ? parsed.handle : null;
}

const notAHandle = (platform: Platform) =>
  `That doesn't look like a ${PLATFORM_SPECS[platform].label} handle or profile URL.`;

function parse(platform: Platform, input: string): string {
  const handle = tryParse(platform, input);
  if (handle === null) throw new ProfileError(notAHandle(platform));
  return handle;
}

async function findByHandle(orgId: string, platform: Platform, handle: string) {
  const [row] = await db
    .select()
    .from(profiles)
    .where(
      and(
        eq(profiles.orgId, orgId),
        eq(profiles.platform, platform),
        eq(profiles.handle, handle),
      ),
    );
  return row ?? null;
}

/** A handle lives in one place per organization; say where it already is. */
const trackedIn = (profile: Profile, projectName: string | undefined) =>
  projectName
    ? `@${profile.handle} is already tracked in ${projectName}.`
    : `@${profile.handle} is already tracked.`;

async function alreadyTracked(profile: Profile): Promise<ProfileError> {
  const [project] = await db
    .select({ name: projects.name })
    .from(projects)
    .where(
      and(
        eq(projects.orgId, profile.orgId),
        eq(projects.id, profile.projectId),
      ),
    );
  return new ProfileError(trackedIn(profile, project?.name));
}

/**
 * One INSERT that counts the organization's profiles as it writes: at
 * MAX_PROFILES the id comes out NULL and the insert fails, so two adds at
 * once can't pass the cap and a batch it is in rolls back whole.
 */
function insertProfile(row: {
  id: string;
  orgId: string;
  projectId: string;
  competitorId: string | null;
  platform: Platform;
  handle: string;
}) {
  return db.insert(profiles).values({
    ...row,
    id: sql`CASE WHEN (SELECT count(*) FROM ${profiles} WHERE ${profiles.orgId} = ${row.orgId}) < ${MAX_PROFILES} THEN ${row.id} END`,
  });
}

/**
 * Fails the batch it opens, which D1 then rolls back whole, unless
 * `condition` holds; `refusing` reports it as a change made meanwhile.
 */
const abortUnless = (condition: SQL) =>
  db
    .insert(competitors)
    .select(sql`SELECT NULL, '', '', '', '' WHERE NOT (${condition})`);

/** Runs a write, turning the database's refusals (the cap, one account per platform) into messages. */
async function refusing<T>(
  platform: Platform | null,
  write: () => Promise<T>,
): Promise<T> {
  try {
    return await write();
  } catch (error) {
    let said = "";
    for (
      let cause: unknown = error;
      cause instanceof Error;
      cause = cause.cause
    )
      said += `${cause.message}\n`;
    const account = platform
      ? `a ${PLATFORM_SPECS[platform].label} account`
      : "an account on that platform";
    if (/NOT NULL constraint failed: profiles\.id/.test(said)) {
      throw new ProfileError(
        `Your team tracks ${MAX_PROFILES} accounts across its projects, the most OpenAudience reads a day. Remove one to add another.`,
      );
    }
    if (/UNIQUE constraint failed: profiles\.project_id/.test(said)) {
      throw new ProfileError(`This project already has ${account}.`);
    }
    if (/UNIQUE constraint failed: profiles\.competitor_id/.test(said)) {
      throw new ProfileError(`This competitor already has ${account}.`);
    }
    if (/NOT NULL constraint failed: competitors\.id/.test(said))
      throw changedMeanwhile();
    if (/UNIQUE constraint failed: profiles\.org_id/.test(said)) {
      throw new ProfileError(`That account is already tracked.`);
    }
    if (/UNIQUE constraint failed: competitors\.project_id/.test(said))
      throw new NameTaken();
    throw error;
  }
}

class NameTaken extends ProfileError {
  constructor() {
    super("This project already has a competitor by that name.");
  }
}

/** Refusals for some of the handles entered, by platform; nothing was saved. */
export class FieldErrors extends ProfileError {
  constructor(readonly fields: Partial<Record<Platform, string>>) {
    super(Object.values(fields).join(" "));
  }
}

/**
 * Adds own accounts, one per platform the project doesn't have yet, in one
 * batch: a refused handle saves none of them. Returns the profiles to read.
 */
export async function addAccounts(
  orgId: string,
  input: z.infer<typeof addAccountsInput>,
): Promise<Profile[]> {
  const entered = PLATFORMS.flatMap((platform) => {
    const value = input.handles[platform]?.trim();
    return value ? [{ platform, handle: tryParse(platform, value) }] : [];
  });
  if (!entered.length) throw new ProfileError("Add at least one account.");
  const handles = entered.flatMap((entry) => entry.handle ?? []);
  const [project, own, sameHandles] = await Promise.all([
    findProject(orgId, input.projectId),
    db
      .select()
      .from(profiles)
      .where(
        and(
          eq(profiles.orgId, orgId),
          eq(profiles.projectId, input.projectId),
          isNull(profiles.competitorId),
        ),
      ),
    handles.length
      ? db
          .select()
          .from(profiles)
          .where(
            and(eq(profiles.orgId, orgId), inArray(profiles.handle, handles)),
          )
      : [],
  ]);
  if (!project) throw new NotFound("project");
  const tracked = (platform: Platform, handle: string | null) =>
    sameHandles.find(
      (row) => row.platform === platform && row.handle === handle,
    );
  const clashIds = [
    ...new Set(
      entered.flatMap(
        ({ platform, handle }) => tracked(platform, handle)?.projectId ?? [],
      ),
    ),
  ];
  const projectNames = new Map(
    clashIds.length
      ? (
          await db
            .select({ id: projects.id, name: projects.name })
            .from(projects)
            .where(
              and(eq(projects.orgId, orgId), inArray(projects.id, clashIds)),
            )
        ).map((row) => [row.id, row.name])
      : [],
  );
  const fields: Partial<Record<Platform, string>> = {};
  for (const { platform, handle } of entered) {
    const existing = tracked(platform, handle);
    if (handle === null) fields[platform] = notAHandle(platform);
    else if (own.some((row) => row.platform === platform)) {
      fields[platform] =
        `This project already has a ${PLATFORM_SPECS[platform].label} account.`;
    } else if (existing)
      fields[platform] = trackedIn(
        existing,
        projectNames.get(existing.projectId),
      );
  }
  if (Object.keys(fields).length) throw new FieldErrors(fields);
  const added = entered.map(({ platform, handle }) => ({
    id: crypto.randomUUID(),
    platform,
    handle: handle!,
  }));
  await refusing(added.length === 1 ? added[0]!.platform : null, () =>
    db.batch(
      added.map((row) =>
        insertProfile({
          ...row,
          orgId,
          projectId: project.id,
          competitorId: null,
        }),
      ) as unknown as Parameters<typeof db.batch>[0],
    ),
  );
  return db
    .select()
    .from(profiles)
    .where(
      and(
        eq(profiles.orgId, orgId),
        inArray(
          profiles.id,
          added.map((row) => row.id),
        ),
      ),
    );
}

/**
 * A new handle on the same account: its history stays, and it can be read
 * today, within the day's budget, unless that handle was tried today. Applies
 * only while the handle is still the one the edit started from. The old
 * handle's picture and name go with it; forgetToday removes its posts and
 * today's reading.
 */
function rehandleProfile(profile: Profile, handle: string) {
  return db
    .update(profiles)
    .set({
      handle,
      displayName: null,
      avatarUrl: null,
      lastSnapshotAt: null,
      lastAttemptAt: null,
      lastError: null,
      paused: false,
      historyCursor: null,
      postsFrom: null,
      catchUpUntil: null,
      backfillAt: null,
      repliesReadAt: null,
      repliesCursor: null,
      repliesFrom: null,
    })
    .where(
      and(
        eq(profiles.orgId, profile.orgId),
        eq(profiles.id, profile.id),
        eq(profiles.handle, profile.handle),
      ),
    )
    .returning();
}

/**
 * Runs after rehandleProfile in its batch, and only once the account has the
 * new handle, which may not be read again today.
 */
function forgetToday(profile: Profile, handle: string, now: Date) {
  const rehandled = db
    .select({ id: profiles.id })
    .from(profiles)
    .where(
      and(
        eq(profiles.orgId, profile.orgId),
        eq(profiles.id, profile.id),
        eq(profiles.handle, handle),
      ),
    );
  return [
    db
      .delete(profileSnapshots)
      .where(
        and(
          inArray(profileSnapshots.profileId, rehandled),
          eq(profileSnapshots.date, utcDate(now)),
        ),
      ),
    db.delete(posts).where(inArray(posts.profileId, rehandled)),
    db.delete(replies).where(inArray(replies.profileId, rehandled)),
  ];
}

const changedMeanwhile = () =>
  new ProfileError(
    "This account changed while you edited it. Reload and try again.",
  );

/** Fixes a handle in place, so the account keeps its history; null when it is the same handle. */
export async function editAccountHandle(
  orgId: string,
  input: z.infer<typeof editHandleInput>,
  now = new Date(),
): Promise<Profile | null> {
  const profile = await assertProfile(orgId, input.profileId);
  const parsed = parse(profile.platform, input.handle);
  if (parsed === profile.handle) return null;
  const existing = await findByHandle(orgId, profile.platform, parsed);
  if (existing) throw await alreadyTracked(existing);
  // Another edit to the same handle meanwhile: this one must not delete what that one read.
  const [, [row]] = await refusing(profile.platform, () =>
    db.batch([
      abortUnless(
        exists(
          db
            .select({ id: profiles.id })
            .from(profiles)
            .where(
              and(
                eq(profiles.orgId, profile.orgId),
                eq(profiles.id, profile.id),
                eq(profiles.handle, profile.handle),
              ),
            ),
        ),
      ),
      rehandleProfile(profile, parsed),
      ...forgetToday(profile, parsed, now),
    ]),
  );
  if (!row) throw changedMeanwhile();
  return row;
}

/** Stops tracking an account and deletes its history; a competitor left with no account goes too. */
export async function removeAccount(
  orgId: string,
  profileId: string,
): Promise<void> {
  const profile = await assertProfile(orgId, profileId);
  const removeProfile = db
    .delete(profiles)
    .where(and(eq(profiles.orgId, orgId), eq(profiles.id, profile.id)));
  if (!profile.competitorId) {
    await removeProfile;
    return;
  }
  await db.batch([
    removeProfile,
    db.delete(competitors).where(
      and(
        eq(competitors.orgId, orgId),
        eq(competitors.id, profile.competitorId),
        notExists(
          db
            .select({ id: profiles.id })
            .from(profiles)
            .where(
              and(
                eq(profiles.orgId, orgId),
                eq(profiles.competitorId, profile.competitorId),
              ),
            ),
        ),
      ),
    ),
  ]);
}

/**
 * Adds a competitor, or changes one: its name and the platforms the form
 * changed. A handle adds or replaces that platform's account (a replaced one
 * keeps its history), an empty one removes it, and a platform left out stays
 * as it is, so a form opened before a teammate's change can't undo it. One
 * batch, so a save lands whole. Returns the accounts to read. Without
 * `replace`, a platform the competitor has an account on is refused.
 */
export async function upsertCompetitor(
  orgId: string,
  input: z.input<typeof competitorInput>,
  { replace = true } = {},
): Promise<{ competitor: Competitor; added: Profile[]; changed: Profile[] }> {
  const changes = PLATFORMS.flatMap((platform) => {
    const value = input.handles[platform]?.trim();
    if (value === undefined) return [];
    return [{ platform, handle: value ? parse(platform, value) : null }];
  });
  const handles = changes.flatMap((change) => change.handle ?? []);
  const [project, current, accounts, sameHandles] = await Promise.all([
    findProject(orgId, input.projectId),
    input.competitorId
      ? findCompetitor(orgId, input.projectId, input.competitorId)
      : null,
    input.competitorId
      ? db
          .select()
          .from(profiles)
          .where(
            and(
              eq(profiles.orgId, orgId),
              eq(profiles.competitorId, input.competitorId),
            ),
          )
      : [],
    handles.length
      ? db
          .select()
          .from(profiles)
          .where(
            and(eq(profiles.orgId, orgId), inArray(profiles.handle, handles)),
          )
      : [],
  ]);
  if (!project) throw new NotFound("project");
  if (input.competitorId && !current) throw new NotFound("competitor");
  for (const { platform, handle } of changes) {
    const existing = sameHandles.find(
      (row) => row.platform === platform && row.handle === handle,
    );
    if (existing && (!current || existing.competitorId !== current.id))
      throw await alreadyTracked(existing);
  }
  const byPlatform = new Map(
    accounts.map((profile) => [profile.platform, profile]),
  );
  for (const { platform } of replace ? [] : changes) {
    const taken = byPlatform.get(platform);
    if (taken)
      throw new ProfileError(
        `${input.name.trim()} already has a ${
          PLATFORM_SPECS[platform].label
        } account, @${taken.handle}. Edit the competitor to replace it.`,
      );
  }
  for (const { platform } of changes) {
    if (
      (byPlatform.get(platform)?.handle ?? "") !==
      (input.before?.[platform] ?? "")
    )
      throw changedMeanwhile();
  }
  const added = changes.flatMap(({ platform, handle }) =>
    handle && !byPlatform.has(platform) ? [{ platform, handle }] : [],
  );
  const removed = changes.flatMap(({ platform, handle }) =>
    handle === null ? (byPlatform.get(platform) ?? []) : [],
  );
  const changed = changes.flatMap(({ platform, handle }) => {
    const profile = byPlatform.get(platform);
    return profile && handle && handle !== profile.handle
      ? [{ profile, handle }]
      : [];
  });
  if (accounts.length + added.length - removed.length < 1)
    throw new ProfileError("Add at least one account.");
  const competitorId = current?.id ?? crypto.randomUUID();
  const addedIds = added.map(() => crypto.randomUUID());
  // A save from a form opened before a teammate's change fails whole unless
  // the competitor and the accounts this save removes or renames are as they
  // were read.
  const unchanged = current && [
    exists(
      db
        .select({ id: competitors.id })
        .from(competitors)
        .where(
          and(eq(competitors.orgId, orgId), eq(competitors.id, current.id)),
        ),
    ),
    ...[...removed, ...changed.map(({ profile }) => profile)].map((profile) =>
      exists(
        db
          .select({ id: profiles.id })
          .from(profiles)
          .where(
            and(
              eq(profiles.orgId, orgId),
              eq(profiles.id, profile.id),
              eq(profiles.competitorId, current.id),
              eq(profiles.handle, profile.handle),
            ),
          ),
      ),
    ),
  ];
  const writes = [
    current
      ? db
          .update(competitors)
          .set({ name: input.name.trim() })
          .where(
            and(eq(competitors.orgId, orgId), eq(competitors.id, current.id)),
          )
          .returning()
      : db
          .insert(competitors)
          .values({
            id: competitorId,
            orgId,
            projectId: project.id,
            name: input.name.trim(),
          })
          .returning(),
    ...removed.map((profile) =>
      db
        .delete(profiles)
        .where(and(eq(profiles.orgId, orgId), eq(profiles.id, profile.id))),
    ),
    ...changed.map(({ profile, handle }) => rehandleProfile(profile, handle)),
    ...added.map(({ platform, handle }, i) =>
      insertProfile({
        id: addedIds[i]!,
        orgId,
        projectId: project.id,
        competitorId,
        platform,
        handle,
      }),
    ),
    ...changed.flatMap(({ profile, handle }) =>
      forgetToday(profile, handle, new Date()),
    ),
  ];
  // Deletes run first, so the cap counts what the competitor keeps.
  const touched = [
    ...added.map((change) => change.platform),
    ...changed.map(({ profile }) => profile.platform),
  ];
  // Two saves at once can each remove a different account; the last one stays.
  const keepsOne = abortUnless(
    exists(
      db
        .select({ id: profiles.id })
        .from(profiles)
        .where(
          and(
            eq(profiles.orgId, orgId),
            eq(profiles.competitorId, competitorId),
          ),
        ),
    ),
  );
  const checks = unchanged ? [abortUnless(and(...unchanged)!)] : [];
  const statements = [...checks, ...writes, keepsOne];
  const results = (
    (await refusing(touched.length === 1 ? touched[0]! : null, () =>
      db.batch(statements as unknown as Parameters<typeof db.batch>[0]),
    )) as readonly unknown[]
  ).slice(checks.length, checks.length + writes.length);
  const [competitor] = results[0] as Competitor[];
  const rehandled = results
    .slice(1 + removed.length, 1 + removed.length + changed.length)
    .map((rows) => (rows as Profile[])[0]);
  const inserted = addedIds.length
    ? await db
        .select()
        .from(profiles)
        .where(and(eq(profiles.orgId, orgId), inArray(profiles.id, addedIds)))
    : [];
  return {
    competitor: competitor!,
    added: inserted,
    changed: rehandled as Profile[],
  };
}

/** Deletes a competitor with its accounts and their history. */
export async function removeCompetitor(
  orgId: string,
  input: z.infer<typeof competitorIdInput>,
): Promise<void> {
  const competitor = await assertCompetitor(
    orgId,
    input.projectId,
    input.competitorId,
  );
  await db
    .delete(competitors)
    .where(
      and(eq(competitors.orgId, orgId), eq(competitors.id, competitor.id)),
    );
}

/**
 * The tools' way in: an own account of the project, or an account of the
 * competitor named `competitor`, made when the project has none by that name.
 * A handle the team already tracks comes back as it is, with `added: false`.
 */
export async function addProfile(
  orgId: string,
  input: z.infer<typeof addProfileInput>,
): Promise<{ profile: Profile; added: boolean }> {
  const parsed = parse(input.platform, input.handle);
  const existing = await findByHandle(orgId, input.platform, parsed);
  if (existing) return { profile: existing, added: false };
  const project = await assertProject(orgId, input.projectId);
  if (!input.competitor) {
    const [profile] = await addAccounts(orgId, {
      projectId: project.id,
      handles: { [input.platform]: parsed },
    });
    return { profile: profile!, added: true };
  }
  const name = input.competitor.trim();
  const addToNamed = async () => {
    const [named] = await db
      .select()
      .from(competitors)
      .where(
        and(
          eq(competitors.orgId, orgId),
          eq(competitors.projectId, project.id),
          eq(competitors.name, name),
        ),
      );
    // An account a teammate adds meanwhile is refused, never replaced.
    return upsertCompetitor(
      orgId,
      {
        projectId: project.id,
        competitorId: named?.id,
        name,
        handles: { [input.platform]: parsed },
      },
      { replace: false },
    );
  };
  // A competitor made by that name meanwhile gets the account instead.
  const { added } = await addToNamed().catch((error) => {
    if (error instanceof NameTaken) return addToNamed();
    throw error;
  });
  return { profile: added[0]!, added: true };
}

/**
 * Starts reading these accounts' older posts once their first read is in,
 * past the half minute the first read has. Never fails the save: without
 * it, the daily reads go on with them.
 */
/** Starts each account's workflow, which reads it first; false when they couldn't start. */
export async function startHistory(
  env: Env,
  orgId: string,
  accounts: Pick<Profile, "id" | "handle">[],
): Promise<boolean> {
  if (!accounts.length) return true;
  if (!env.HISTORY_WORKFLOW) return false;
  try {
    const { errors } = await env.HISTORY_WORKFLOW.createBatch({
      instances: accounts.map(({ id, handle }) => ({
        id: `${id}-${crypto.randomUUID().slice(0, 8)}`,
        params: { orgId, profileId: id, handle },
      })),
    });
    if (!errors.length) return true;
    console.error("history workflow", errors);
  } catch (error) {
    console.error("history workflow", error);
  }
  return false;
}

/**
 * The first read of new and re-handled accounts, all at once and paging for
 * 18 seconds, when it can't run in their workflows. One the platform says
 * doesn't exist stays, paused, with its error on its card, for the person to
 * fix the handle; older posts the time didn't reach come with the daily read.
 */
export async function readNew(
  open: () => Promise<Source>,
  orgId: string,
  { added = [], changed = [] }: { added?: Profile[]; changed?: Profile[] },
  /** After the answer went back: a Worker keeps that work about 30 s. */
  { background = true } = {},
): Promise<{ readError: string | null }> {
  const ids = [...added, ...changed].map((profile) => profile.id);
  if (!ids.length) return { readError: null };
  const { results, stopped, remaining } = await readMany(open, orgId, ids, {
    concurrency: ids.length,
    deadline: Date.now() + 18_000,
    hardStop: background ? Date.now() + 25_000 : Infinity,
  });
  const failed = ids
    .map((id) => results[id])
    .find((result) => result && !result.ok);
  // A stop that left every account read (their posts handed on) isn't an error.
  return {
    readError: failed && !failed.ok ? failed.error : remaining ? stopped : null,
  };
}
