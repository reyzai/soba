import { PROJECT_ID } from '@soba/config';
import { startTransition, useEffect, useState } from 'react';

import type { ProjectAvailability } from '#server/project.ts';

import { readNewProjectRefusal } from './projects.ts';

type Refusal = ProjectAvailability['refusal'];

// A person who types does not ask for each letter.
const ASK_AFTER_MS = 300;

// Asks the server whether it takes a new project with the ID. It asks once for each ID: after the first publish
// the ID is taken, and by the person of this sheet.
export function useNewProjectRefusal(id: string): Refusal {
  const [refusals, setRefusals] = useState<ReadonlyMap<string, Refusal>>(new Map());
  const canAsk = PROJECT_ID.safeParse(id).success && !refusals.has(id);

  useEffect(() => {
    if (!canAsk) {
      return undefined;
    }

    const untilChange = new AbortController();
    const { signal } = untilChange;

    const timer = setTimeout(() => {
      startTransition(async () => {
        const refusal = await readNewProjectRefusal(id, signal);

        if (!signal.aborted && refusal !== undefined) {
          setRefusals((known) => new Map(known).set(id, refusal));
        }
      });
    }, ASK_AFTER_MS);

    return (): void => {
      clearTimeout(timer);
      untilChange.abort();
    };
  }, [canAsk, id]);

  return refusals.get(id) ?? null;
}
