import { asc, eq, getTableColumns, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  competitors,
  posts,
  profileSnapshots,
  profiles,
  projects,
} from "@/db/schema";

export const exportInput = z
  .object({ format: z.enum(["csv", "json"]) })
  .strict();

// Accounts, their daily snapshots and their posts' latest numbers. Post history is left out: it can run to 400k rows.

const accountFields = {
  id: profiles.id,
  project: projects.name,
  competitor: competitors.name,
  platform: profiles.platform,
  handle: profiles.handle,
  own: isNull(profiles.competitorId),
  displayName: profiles.displayName,
  lastSnapshotAt: profiles.lastSnapshotAt,
};
const followerFields = getTableColumns(profileSnapshots);
const postFields = {
  profileId: posts.profileId,
  postId: posts.postId,
  url: posts.url,
  publishedAt: posts.publishedAt,
  views: posts.views,
  likes: posts.likes,
  comments: posts.comments,
  shares: posts.shares,
  text: posts.text,
};

function accountRows(orgId: string) {
  return db
    .select(accountFields)
    .from(profiles)
    .leftJoin(projects, eq(projects.id, profiles.projectId))
    .leftJoin(competitors, eq(competitors.id, profiles.competitorId))
    .where(eq(profiles.orgId, orgId))
    .orderBy(asc(profiles.createdAt));
}

function followerRows(orgId: string) {
  return db
    .select(followerFields)
    .from(profileSnapshots)
    .innerJoin(profiles, eq(profiles.id, profileSnapshots.profileId))
    .where(eq(profiles.orgId, orgId))
    .orderBy(asc(profileSnapshots.date));
}

function postRows(orgId: string) {
  return db
    .select(postFields)
    .from(posts)
    .innerJoin(profiles, eq(profiles.id, posts.profileId))
    .where(eq(profiles.orgId, orgId))
    .orderBy(asc(posts.publishedAt));
}

/** A cell a spreadsheet won't run: text starting like a formula gets a leading quote. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv(columns: string[], rows: Record<string, unknown>[]): string {
  return [columns, ...rows.map((row) => columns.map((column) => row[column]))]
    .map((line) => line.map(csvCell).join(","))
    .join("\n");
}

interface ExportFile {
  filename: string;
  type: string;
  body: string;
}

/** Everything in one request: one JSON file, or one CSV file per table. */
export async function exportData(
  orgId: string,
  input: z.infer<typeof exportInput>,
): Promise<ExportFile[]> {
  const [accounts, followers, postList] = await Promise.all([
    accountRows(orgId),
    followerRows(orgId),
    postRows(orgId),
  ]);
  if (input.format === "json") {
    return [
      {
        filename: "openaudience.json",
        type: "application/json",
        body: JSON.stringify({ accounts, followers, posts: postList }),
      },
    ];
  }
  const csv = (
    table: string,
    fields: object,
    rows: Record<string, unknown>[],
  ): ExportFile => ({
    filename: `openaudience-${table}.csv`,
    type: "text/csv",
    body: toCsv(Object.keys(fields), rows),
  });
  return [
    csv("accounts", accountFields, accounts),
    csv("followers", followerFields, followers),
    csv("posts", postFields, postList),
  ];
}
