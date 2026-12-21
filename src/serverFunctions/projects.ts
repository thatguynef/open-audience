import { createServerFn } from "@tanstack/react-start";
import { env, waitUntil } from "cloudflare:workers";
import { ConfigurationError, gatewayUrl, isAdmin } from "@every-app/sdk/server";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { z } from "zod";
import type { Platform } from "@/lib/platforms";
import { discoverSocials } from "@/server/discover";
import { exportData as exportFiles, exportInput } from "@/server/export";
import { openSource, profileDataSetup } from "@/server/gateway";
import { ProfileError, profileIdInput } from "@/server/profiles";
import * as projects from "@/server/projects";
import * as settings from "@/server/settings";
import { readMany, refreshOne, unreadIds } from "@/server/snapshot";
import type { Discovered } from "@/server/socialLinks";
import {
  accountPage,
  accountInput,
  accountsTab,
  competitionTab,
  shellProjects,
  tabInput,
} from "@/server/tabs";

// Behind ensureUserMiddleware: `context.user` is the person the Gateway
// signed in, and every query takes their organization. Ids from the client
// are checked against it in src/server/projects.ts.

/** A refusal the person can act on comes back as `error`; anything else throws. */
async function attempt<T>(
  run: () => Promise<T>,
): Promise<
  | { error: string; fields?: Partial<Record<Platform, string>> }
  | (T & { error: null })
> {
  try {
    return { ...(await run()), error: null };
  } catch (error) {
    if (error instanceof projects.FieldErrors)
      return { error: error.message, fields: error.fields };
    if (error instanceof ProfileError) return { error: error.message };
    throw error;
  }
}

const source = (orgId: string) => () => openSource(env, orgId);

/**
 * Reads new and re-handled accounts in their workflows, which no time limit
 * cuts short, so a save never waits on a platform; the page shows them as
 * reading meanwhile. Without the workflows, they're read after the answer.
 */
function readLater(
  orgId: string,
  accounts: Parameters<typeof projects.readNew>[2],
): void {
  waitUntil(
    projects
      .startHistory(env, orgId, [
        ...(accounts.added ?? []),
        ...(accounts.changed ?? []),
      ])
      .then(async (started) => {
        if (started) return;
        const { readError } = await projects.readNew(
          source(orgId),
          orgId,
          accounts,
        );
        if (readError) console.warn("first read without a workflow", readError);
      })
      .catch((error: unknown) => console.error("first read", error)),
  );
}

export const getShell = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context: { user } }) => {
    const [list, setup, { timezone }] = await Promise.all([
      shellProjects(user.orgId),
      profileDataSetup(env),
      settings.getSettings(user.orgId),
    ]);
    return { projects: list, setup, isAdmin: isAdmin(user), timezone };
  });

export const getAccountsTab = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => tabInput.parse(data))
  .handler(({ data, context: { user } }) => accountsTab(user.orgId, data));

export const getCompetitionTab = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => tabInput.parse(data))
  .handler(({ data, context: { user } }) => competitionTab(user.orgId, data));

export const getAccountDetail = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => accountInput.parse(data))
  .handler(({ data, context: { user } }) => accountPage(user.orgId, data));

/** Makes the project, then reads its website for accounts to offer and its icon; adds no account. */
export const createProject = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.createProjectInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    const project = await projects.createProject(user.orgId, data);
    let handles: Discovered["handles"] = {};
    try {
      ({ handles } = await projects.discoverProjectSocials(project));
    } catch {
      // The project is made either way; a site that can't be read offers nothing.
    }
    return { projectId: project.id, handles };
  });

/** A competitor's website read for its accounts, to fill the form; adds nothing. */
export const findSocials = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.findSocialsInput.parse(data))
  .handler(async ({ data }) => {
    if (!data.website) return { handles: {} };
    try {
      return { handles: (await discoverSocials(data.website)).handles };
    } catch {
      return { handles: {} };
    }
  });

export const renameProject = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.renameProjectInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    await projects.renameProject(user.orgId, data);
    return null;
  });

export const deleteProject = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.projectIdInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    await projects.deleteProject(user, data.projectId);
    return null;
  });

/** Adds every filled platform in one save, or none when a handle is refused. */
export const addAccounts = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.addAccountsInput.parse(data))
  .handler(({ data, context: { user } }) =>
    attempt(async () => {
      readLater(user.orgId, {
        added: await projects.addAccounts(user.orgId, data),
      });
      return {};
    }),
  );

export const editAccountHandle = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.editHandleInput.parse(data))
  .handler(({ data, context: { user } }) =>
    attempt(async () => {
      const profile = await projects.editAccountHandle(user.orgId, data);
      readLater(user.orgId, { changed: profile ? [profile] : [] });
      return {};
    }),
  );

export const removeAccount = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => profileIdInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    await projects.removeAccount(user.orgId, data.profileId);
    return null;
  });

export const upsertCompetitor = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.competitorInput.parse(data))
  .handler(({ data, context: { user } }) =>
    attempt(async () => {
      const { added, changed } = await projects.upsertCompetitor(
        user.orgId,
        data,
      );
      readLater(user.orgId, { added, changed });
      return {};
    }),
  );

export const removeCompetitor = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.competitorIdInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    await projects.removeCompetitor(user.orgId, data);
    return null;
  });

export const getSettingsPage = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context: { user } }) => {
    const [picked, state, setup] = await Promise.all([
      settings.getSettings(user.orgId),
      settings.readState(user.orgId),
      profileDataSetup(env),
    ]);
    return {
      settings: picked,
      state,
      connected: setup.ready,
      isAdmin: isAdmin(user),
      mcpUrl: gatewayAddress("/mcp"),
      tokensUrl: gatewayAddress("/admin/tokens"),
    };
  });

/** The Gateway's one MCP address, which serves this app's tools; null on a Worker no deploy built. */
function gatewayAddress(path: string): string | null {
  try {
    return gatewayUrl(env, path);
  } catch (error) {
    if (error instanceof ConfigurationError) return null;
    throw error;
  }
}

export const updateSettings = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => settings.settingsInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    await settings.updateSettings(user, data);
    return null;
  });

/** Reads what isn't read or tried today, 2 at a time, starting none after 25 seconds. */
export const readNow = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .handler(async ({ context: { user } }) => {
    const { results: _, ...totals } = await readMany(
      source(user.orgId),
      user.orgId,
      await unreadIds(user.orgId),
      { concurrency: 2, deadline: Date.now() + 25_000 },
    );
    return totals;
  });

/** Refresh now on the account page: a full read of one account, at most once an hour. */
export const refreshAccount = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => profileIdInput.parse(data))
  .handler(({ data, context: { user } }) =>
    refreshOne(source(user.orgId), user.orgId, data.profileId),
  );

export const exportData = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => exportInput.parse(data))
  .handler(({ data, context: { user } }) => exportFiles(user.orgId, data));

export const deleteAllData = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) =>
    z
      .object({ confirm: z.literal(true) })
      .strict()
      .parse(data),
  )
  .handler(async ({ context: { user } }) => {
    await settings.deleteAllData(user);
    return null;
  });

export type AccountsTab = Awaited<ReturnType<typeof getAccountsTab>>;
export type AccountDetail = Awaited<ReturnType<typeof getAccountDetail>>;
export type SettingsPage = Awaited<ReturnType<typeof getSettingsPage>>;
