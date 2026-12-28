import { z } from 'zod';

import { PROJECT_CLAIM } from '#server/project.ts';

// The path of each file of a version, and the SHA-256 of its content.
export const MANIFEST = z.object({
  files: z.record(z.string().min(1), z.string().regex(/^[\da-f]{64}$/u)),
});

export type Manifest = z.infer<typeof MANIFEST>;

export const NEW_VERSION = MANIFEST.extend(PROJECT_CLAIM.shape);

export const CREATED_VERSION = z.object({
  id: z.string(),
  // The hashes of the files that the board does not hold.
  missing: z.array(z.string()),
});

export type CreatedVersion = z.infer<typeof CREATED_VERSION>;
