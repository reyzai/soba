import type { z } from 'zod';

// Another board or an earlier visit wrote the text, so a text that breaks the schema holds nothing.
export function readJson<Schema extends z.ZodType>(
  schema: Schema,
  text: string,
): z.infer<Schema> | null {
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}
