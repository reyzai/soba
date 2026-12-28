import { PROJECT_ID } from '@soba/config';
import { z } from 'zod';

import { dropProjectId, findProjectId } from '#server/project-board.ts';

const MAX_LENGTH = 255;

// `branch:<git branch>` for the board of CI, or `live:<person ID>:<hash of the git branch>` for the
// live board of one person. The name of a live board stands in addresses, and the logs keep those. So
// it holds no email, no name of a person and no name of a branch. A board of an earlier time has no
// hash. People can open it, and nobody publishes to it. No git branch holds a line break or a `\`, and
// an address with an encoded `\` runs no service worker.
const NAME_IN_PROJECT = /^(?:branch:[^\\\p{Cc}\p{Zl}\p{Zp}]+|live:[\w-]+(?::[\da-f]{16})?)$/u;

// The ID of a project can stand before the name.
export const BOARD_NAME = z
  .string()
  .refine((name) => PROJECT_ID.nullable().safeParse(findProjectId(name)).success)
  .refine((name) => {
    const nameInProject = dropProjectId(name);

    return nameInProject.length <= MAX_LENGTH && NAME_IN_PROJECT.test(nameInProject);
  });
