import type { Context } from 'hono';
import type { z } from 'zod';

import type { AppEnv } from '#server/middleware.ts';

// Answers nothing for a body that is no JSON, or that the schema refuses.
export async function readBody<Schema extends z.ZodType>(
  context: Context<AppEnv>,
  schema: Schema,
): Promise<z.infer<Schema> | undefined> {
  return schema.safeParse(await context.req.json().catch(() => undefined)).data;
}
