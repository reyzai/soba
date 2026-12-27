import { z } from 'zod';

const BASELINE = z.object({ board: z.string(), version: z.string() });

export type Baseline = z.infer<typeof BASELINE>;

// Holds null when a version has nothing to compare with.
export const VERSION_BASELINE = z.object({ baseline: BASELINE.nullable() });
