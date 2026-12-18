import {
  ConfigurationError,
  integrationFetch,
  integrationStatus,
} from "@every-app/sdk/server";
import { ScrapeError, type Source } from "./scrape";

// Profiles are read through treg, which the Gateway holds the token for and
// bills each call to the team's prepaid treg balance.
const TREG = "treg";

type Target = { background: true; organizationId: string } | undefined;

interface SetupState {
  ready: boolean;
  /** What to set and how, as the Gateway words it. */
  setup: string | null;
  command: string | null;
}

export async function profileDataSetup(
  env: object,
  target?: Target,
): Promise<SetupState> {
  try {
    const { ready, setup, command } = await integrationStatus({
      env,
      provider: TREG,
      for: target,
    });
    return ready
      ? { ready: true, setup: null, command: null }
      : { ready: false, setup, command };
  } catch (error) {
    if (!(error instanceof ConfigurationError)) throw error;
    return {
      ready: false,
      setup: "Put TREG_API_TOKEN in .dev.vars to read profiles locally.",
      command: null,
    };
  }
}

/**
 * The Gateway's fetch for treg: it adds the token it holds. Throws a `stop`
 * ScrapeError when treg isn't set up, before anything is claimed. Inside a
 * request the calls are the signed-in person's; only the cron passes
 * `background`, for work done on the organization's behalf.
 */
export async function openSource(
  env: object,
  orgId: string,
  { background = false }: { background?: boolean } = {},
): Promise<Source> {
  const target: Target = background
    ? { background: true, organizationId: orgId }
    : undefined;
  const { ready, setup } = await profileDataSetup(env, target);
  if (!ready)
    throw new ScrapeError(
      setup ?? "Set TREG_API_TOKEN on the Gateway.",
      "stop",
    );
  if (import.meta.env.DEV && "TREG_API_TOKEN" in env) {
    const fake = await import("./fakeTreg");
    if (env.TREG_API_TOKEN === fake.FAKE_TREG_TOKEN)
      return { fetch: fake.fakeTreg };
  }
  return {
    fetch: integrationFetch({ env, provider: TREG, for: target }),
  };
}
