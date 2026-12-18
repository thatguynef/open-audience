import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers";
import { openSource } from "./gateway";
import { readHistory, type HistoryStep } from "./snapshot";

interface HistoryParams {
  orgId: string;
  profileId: string;
  /** The handle it started for: after an edit, the new handle's own workflow takes over. */
  handle: string;
}

/** Every page is counted against the handle's cap before it is sent, so a retry never takes it past. */
const STEP = {
  retries: {
    limit: 2,
    delay: "30 seconds" as const,
    backoff: "constant" as const,
  },
  timeout: "3 minutes" as const,
};

/** About two hours of paging at most; the daily read goes on from there. */
const MAX_STEPS = 120;
/** The first read takes up to half a minute after the save. */
const MAX_WAITS = 10;
/** Steps in a row whose page failed for now (a 5xx, a timeout, a rate limit) before the daily read takes over. */
const MAX_FAILURES = 4;
/** The wait after the first failure, doubled after each next one: 2, 4, then 8 minutes. */
const BACKOFF_SECONDS = 120;

/**
 * Reads a new account's older posts after its first read, a minute of
 * paging per step, until it reaches 90 days back, the handle's cost cap or
 * the day's budget. Work on the organization's behalf: no one is signed in.
 */
export class HistoryWorkflow extends WorkflowEntrypoint<Env, HistoryParams> {
  async run(event: WorkflowEvent<HistoryParams>, step: WorkflowStep) {
    const { orgId, profileId, handle } = event.payload;
    let waits = 0;
    let failures = 0;
    for (let index = 0; index < MAX_STEPS; index++) {
      const result: HistoryStep = await step.do(`page-${index}`, STEP, () =>
        readHistory(
          () => openSource(this.env, orgId, { background: true }),
          orgId,
          profileId,
          { handle },
        ),
      );
      if (result.state === "waiting") {
        if (++waits > MAX_WAITS) return;
        await step.sleep(`wait-${index}`, "15 seconds");
      } else if (result.state === "retry") {
        // A step that got pages in before its failure starts the count again.
        failures = result.pages > 1 ? 1 : failures + 1;
        if (failures >= MAX_FAILURES) return;
        const backoff = BACKOFF_SECONDS * 2 ** (failures - 1);
        await step.sleep(
          `retry-${index}`,
          `${Math.max(result.waitSeconds + 1, backoff)} seconds`,
        );
      } else if (result.state === "more" && result.pages) {
        failures = 0;
      } else return;
    }
  }
}
