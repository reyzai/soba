import { z } from 'zod';

const FIELDS = z.record(z.string(), z.json());

const TARGET = {
  host: z.string().optional(),
  hostname: z.string().optional(),
  region: z.string().optional(),
};

const PLACEMENT = z
  .object({ ...TARGET, mode: z.string().optional(), target: z.array(z.object(TARGET)).default([]) })
  .transform(({ target: [target], ...placement }) => ({ ...placement, ...target }));

/*
 * The settings that a team can change for a Worker in the dashboard, with the names of Wrangler. A deployment
 * resets each one that it does not name.
 */
export const DASHBOARD_SETTINGS = z
  .object({
    cache_options: FIELDS.optional(),
    limits: FIELDS.optional(),
    logpush: z.boolean().optional(),
    observability: FIELDS.optional(),
    placement: PLACEMENT.optional(),
    tail_consumers: z.array(FIELDS).optional(),
  })
  .transform(({ cache_options: cache, placement = {}, ...settings }) => ({
    ...settings,
    ...(cache && { cache }),
    // Cloudflare answers an empty placement for a Worker that runs near each person.
    ...(Object.keys(placement).length > 0 && { placement }),
  }));

export type DashboardSettings = z.infer<typeof DASHBOARD_SETTINGS>;
