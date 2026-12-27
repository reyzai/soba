import { z } from 'zod';

// What the server tells a person about themselves, and nobody else.
export const ACCOUNT = z.object({
  email: z.string(),
  // The end of the sign-in.
  expiresAt: z.iso.datetime(),
  name: z.string(),
});

export type Account = z.infer<typeof ACCOUNT>;
