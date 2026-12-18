import { z } from "zod";
import type { profiles } from "@/db/schema";

/** Each profile costs one or two paid treg calls a day. */
export const MAX_PROFILES = 100;

export const profileIdInput = z
  .object({ profileId: z.string().uuid() })
  .strict();

export type Profile = typeof profiles.$inferSelect;

export class ProfileError extends Error {}
