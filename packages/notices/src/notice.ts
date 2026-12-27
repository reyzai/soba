import { readFile } from 'node:fs/promises';
import { z } from 'zod';

const NOTICE = z.object({
  // SPDX expressions. The part has all of them at once.
  licenses: z.array(z.string()).readonly(),
  // With the version, when the part has one.
  name: z.string(),
  // Where a person finds the source code of the part.
  source: z.url(),
  text: z.string(),
});

// The licence of one shipped part that somebody else wrote.
export type Notice = Readonly<z.infer<typeof NOTICE>>;

export async function readNotices(file: URL | string): Promise<readonly Notice[]> {
  return z.array(NOTICE).parse(JSON.parse(await readFile(file, 'utf-8')));
}
