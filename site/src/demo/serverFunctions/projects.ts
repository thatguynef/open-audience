// Stands in for src/serverFunctions/projects.ts: the same calls, answered
// from data.json (`pnpm demo:data`). Nothing is saved.
import type * as settings from "@/server/settings";
import type * as tabs from "@/server/tabs";
import type { Period } from "@/lib/periods";
import type { Platform } from "@/lib/platforms";
import json from "../data.json";

export type AccountsTab = Awaited<ReturnType<typeof tabs.accountsTab>>;
type CompetitionTab = Awaited<ReturnType<typeof tabs.competitionTab>>;
export type AccountDetail = Awaited<ReturnType<typeof tabs.accountPage>>;
export interface SettingsPage {
  settings: settings.Settings;
  state: Awaited<ReturnType<typeof settings.readState>>;
  connected: boolean;
  isAdmin: boolean;
  mcpUrl: string | null;
  tokensUrl: string | null;
}

type ByPeriod<T> = Record<string, Record<Period, T>>;

const data = json as unknown as {
  shell: Awaited<ReturnType<typeof tabs.shellProjects>>;
  accounts: ByPeriod<AccountsTab>;
  competition: ByPeriod<CompetitionTab>;
  account: ByPeriod<AccountDetail>;
  settings: Pick<SettingsPage, "settings" | "state">;
};

const READ_ONLY =
  "This demo can't save changes. Install OpenAudience to use your own accounts.";

/** Refused, in the words the app's dialogs show. Typed loosely: it stands for every write. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const refuse = async (_?: unknown): Promise<any> => {
  throw new Error(READ_ONLY);
};

type Tab = { data: { projectId: string; days: Period } };

export const getShell = async () => ({
  projects: data.shell,
  setup: { ready: true as const, command: "", setup: null },
  isAdmin: true,
  timezone: data.settings.settings.timezone,
});
export const getAccountsTab = async ({ data: { projectId, days } }: Tab) =>
  data.accounts[projectId]![days];
export const getCompetitionTab = async ({ data: { projectId, days } }: Tab) =>
  data.competition[projectId]![days];
export const getAccountDetail = async ({
  data: { profileId, days },
}: {
  data: { profileId: string; days: Period };
}) => data.account[profileId]![days];
export const getSettingsPage = async (): Promise<SettingsPage> => ({
  ...data.settings,
  connected: true,
  isAdmin: true,
  mcpUrl: "https://apps.example.com/mcp",
  tokensUrl: null,
});

export const refreshAccount = async (_: { data: { profileId: string } }) => {
  await new Promise((done) => setTimeout(done, 1400));
  return { ok: true as const, posts: 0, error: null };
};
export const findSocials = async (_: unknown) => ({
  handles: {} as Partial<Record<Platform, string>>,
});

export const createProject = refuse;
export const renameProject = refuse;
export const deleteProject = refuse;
export const addAccounts = refuse;
export const editAccountHandle = refuse;
export const removeAccount = refuse;
export const upsertCompetitor = refuse;
export const removeCompetitor = refuse;
export const updateSettings = refuse;
export const readNow = refuse;
export const exportData = refuse;
export const deleteAllData = refuse;
