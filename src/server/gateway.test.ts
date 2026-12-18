import { describe, expect, it, vi } from "vitest";

const ready = vi.hoisted(() => ({ treg: false }));
/** Outside a request, as in the cron, the SDK refuses a call with no `for`. */
const outside = vi.hoisted(() => ({ request: false }));
vi.mock("@every-app/sdk/server", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  integrationStatus: async ({ for: target }: { for?: object }) => {
    if (outside.request && !target)
      throw new Error("integrationStatus was called with no `for`.");
    return { ready: ready.treg, setup: "Set the token.", command: null };
  },
  integrationFetch: () => fetch,
}));

const { openSource } = await import("./gateway");

describe("openSource", () => {
  it("stops the cron's run with the setup steps when no token is set", async () => {
    ready.treg = false;
    outside.request = true;
    try {
      await expect(
        openSource({}, "org", { background: true }),
      ).rejects.toMatchObject({ kind: "stop", message: /Set the token/ });
    } finally {
      outside.request = false;
    }
  });

  it("opens treg's fetch once its token is set", async () => {
    ready.treg = true;
    expect(await openSource({}, "org")).toEqual({ fetch });
  });
});
