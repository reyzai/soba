import { z } from 'zod';

// A page is not trusted, so these bound what it can fill. A page of a big product has some thousand functions.
const MAX_NAMES = 20_000;
const MAX_CLASS_LENGTH = 200;
const MAX_SCRIPTS = 50;
const MAX_TEXT_LENGTH = 500;

// What the page of a story used while it showed, and what it looked like.
export const PAGE_USE = z.object({
  classes: z.array(z.string().max(MAX_CLASS_LENGTH)).max(MAX_NAMES),
  // The IDs of the code map.
  functions: z.array(z.string().regex(/^[\w-]{8}$/u)).max(MAX_NAMES),
  // Two pages with the same print look the same. Null for a page that did not stop to change.
  print: z
    .string()
    .regex(/^[\da-f]{64}$/u)
    .nullable(),
  // The scripts that the page starts with. Each build gives them other names.
  scripts: z.array(z.string().max(MAX_TEXT_LENGTH)).max(MAX_SCRIPTS),
  // The size, the theme and the language. Only prints of the same view can be compared.
  view: z.string().max(MAX_TEXT_LENGTH),
});

export type PageUse = z.infer<typeof PAGE_USE>;
