import type { z } from 'zod';

import { readJson } from './read-json.ts';

// The browser keeps the choices of a person between visits. One that blocks the data of a site throws at
// each use of the storage, and the choices then hold until the window closes.

export function readSavedChoice<Schema extends z.ZodType>(
  schema: Schema,
  key: string,
): z.infer<Schema> | null {
  try {
    return readJson(schema, localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function saveChoice(key: string, text: string): void {
  try {
    localStorage.setItem(key, text);
  } catch {
    // The person keeps the choice in this window.
  }
}
