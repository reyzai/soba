import type { z } from 'zod';

import { listObjects } from '#server/list-objects.ts';

// The metadata of the objects of a prefix, by the name of the board that ends the key of each one.
export async function readBoardMetadata<Schema extends z.ZodType>(
  stories: R2Bucket,
  prefix: string,
  schema: Schema,
): Promise<ReadonlyMap<string, z.infer<Schema>>> {
  const objects = await listObjects(stories, { include: ['customMetadata'], prefix });

  return new Map(
    objects.map(({ customMetadata, key }) => [
      key.slice(prefix.length),
      schema.parse(customMetadata),
    ]),
  );
}
