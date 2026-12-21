import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// Rows belong to the organization (the Gateway's `user.orgId`): the team
// shares one list of profiles, and the daily cron, which has no user,
// snapshots them for that organization.

// Relative, not "@/": drizzle-kit loads this file without the app's aliases.
import { PLATFORMS } from "../lib/platforms";

export type { Platform } from "../lib/platforms";

/** A product with its own accounts and competitors. */
export const projects = sqliteTable(
  "projects",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    name: text("name").notNull(),
    website: text("website"),
    /** The website's icon: the project's picture until an own account has one. */
    iconUrl: text("icon_url"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(current_timestamp)`),
  },
  (table) => [index("projects_org").on(table.orgId)],
);

/** A brand compared with a project: one account per platform. */
export const competitors = sqliteTable(
  "competitors",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(current_timestamp)`),
  },
  (table) => [
    uniqueIndex("competitors_project_name").on(table.projectId, table.name),
  ],
);

export const orgSettings = sqliteTable("org_settings", {
  orgId: text("org_id").primaryKey(),
  timezone: text("timezone").notNull().default("UTC"),
  weekStart: text("week_start", { enum: ["monday", "sunday"] })
    .notNull()
    .default("monday"),
  /** The UTC day `requests` counts: paid requests reserved by reads that day. */
  requestsDate: text("requests_date"),
  requests: integer("requests").notNull().default(0),
});

export const profiles = sqliteTable(
  "profiles",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    handle: text("handle").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** Null for the project's own account. */
    competitorId: text("competitor_id").references(() => competitors.id, {
      onDelete: "cascade",
    }),
    displayName: text("display_name"),
    avatarUrl: text("avatar_url"),
    lastSnapshotAt: text("last_snapshot_at"),
    lastError: text("last_error"),
    /** The claim of the day's read: its ISO time plus a random part. */
    lastAttemptAt: text("last_attempt_at"),
    /** Where reading older posts goes on, until it reaches the oldest period or its cost cap. */
    historyCursor: text("history_cursor"),
    /** How far back its posts are known, once reading older ones reached the oldest period. */
    postsFrom: text("posts_from"),
    /** The newest stored post when a catch-up on new posts stopped short: the next read pages back to it. */
    catchUpUntil: text("catch_up_until"),
    /** While older posts are read in the background: the time of the last step. Daily reads leave them to it. */
    backfillAt: text("backfill_at"),
    /** X only: when its replies were last read up to; null until the first read of them, which pages back 90 days. */
    repliesReadAt: text("replies_read_at"),
    /** X only: where reading older replies goes on. */
    repliesCursor: text("replies_cursor"),
    /** X only: how far back its replies are known, back to 90 days before their first read. */
    repliesFrom: text("replies_from"),
    /** Never read: the platform said it doesn't exist or is private. A new handle clears it. */
    paused: integer("paused", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(current_timestamp)`),
  },
  (table) => [
    uniqueIndex("profiles_org_platform_handle").on(
      table.orgId,
      table.platform,
      table.handle,
    ),
    index("profiles_project").on(table.projectId),
    uniqueIndex("profiles_own_platform")
      .on(table.projectId, table.platform)
      .where(sql`${table.competitorId} IS NULL`),
    uniqueIndex("profiles_competitor_platform").on(
      table.competitorId,
      table.platform,
    ),
  ],
);

/**
 * The UTC day a handle was last tried, apart from its profile row: removing
 * and adding an account again, or renaming it back, doesn't read it twice a day.
 */
export const readAttempts = sqliteTable(
  "read_attempts",
  {
    orgId: text("org_id").notNull(),
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    handle: text("handle").notNull(),
    date: text("date").notNull(),
    /** When the handle's latest read was claimed: Refresh now waits an hour from it. */
    claimedAt: text("claimed_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.platform, table.handle] }),
  ],
);

/**
 * Pages of older posts bought for a handle, whichever account had it: what
 * its cost cap counts. Removing the account or deleting all data keeps it,
 * so adding the handle again doesn't buy its history twice.
 */
export const handleHistory = sqliteTable(
  "handle_history",
  {
    orgId: text("org_id").notNull(),
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    handle: text("handle").notNull(),
    pages: integer("pages").notNull().default(0),
    /** Pages of older X replies: their own cap. */
    replyPages: integer("reply_pages").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.platform, table.handle] }),
  ],
);

/** One row per profile per UTC day; a second run that day replaces it. */
export const profileSnapshots = sqliteTable(
  "profile_snapshots",
  {
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    followers: integer("followers"),
    postsCount: integer("posts_count"),
    /** False when the profile was read but its posts weren't: the day's posts are unknown, not 0. */
    postsRead: integer("posts_read", { mode: "boolean" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.profileId, table.date] })],
);

/** A post as last seen, with its newest metrics. */
export const posts = sqliteTable(
  "posts",
  {
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    postId: text("post_id").notNull(),
    url: text("url").notNull(),
    text: text("text"),
    publishedAt: text("published_at"),
    views: integer("views"),
    likes: integer("likes"),
    comments: integer("comments"),
    shares: integer("shares"),
  },
  (table) => [
    primaryKey({ columns: [table.profileId, table.postId] }),
    index("posts_published").on(table.profileId, table.publishedAt),
  ],
);

/** A post's metrics per day, so a period's gain can be measured. Kept 97 days. */
export const postSnapshots = sqliteTable(
  "post_snapshots",
  {
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    postId: text("post_id").notNull(),
    date: text("date").notNull(),
    views: integer("views"),
    likes: integer("likes"),
    comments: integer("comments"),
    shares: integer("shares"),
  },
  (table) => [
    primaryKey({ columns: [table.profileId, table.postId, table.date] }),
    index("post_snapshots_date").on(table.date),
  ],
);

/**
 * An X account's reply to someone else's post. Those in a thread under the
 * account's own post don't count.
 */
export const replies = sqliteTable(
  "replies",
  {
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    replyId: text("reply_id").notNull(),
    /** The post the thread started from. */
    conversationId: text("conversation_id"),
    publishedAt: text("published_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.profileId, table.replyId] }),
    index("replies_published").on(table.profileId, table.publishedAt),
  ],
);
