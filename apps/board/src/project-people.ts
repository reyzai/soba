import type { ProjectPerson } from '#server/people-list.ts';

import { PEOPLE_LIST } from '#server/people-list.ts';

import { ExternalStore, useExternalStore } from './external-store.ts';

const LONGEST_WAIT_MS = 20_000;

interface ProjectPeople {
  // The one who was here last stands first. Null until the first answer.
  readonly people: readonly ProjectPerson[] | null;
  readonly status: 'failed' | 'loading' | 'ready';
}

// The page shows one board from its start to its end, so it knows the people of one project.
const store = new ExternalStore<ProjectPeople>({ people: null, status: 'loading' });

// A list that does not come leaves the last one in place.
export async function loadPeople(board: string): Promise<void> {
  store.update({ ...store.state, status: 'loading' });

  try {
    const response = await fetch(`/api/boards/${encodeURIComponent(board)}/people`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(LONGEST_WAIT_MS),
    });

    if (response.ok) {
      store.update({ people: PEOPLE_LIST.parse(await response.json()).people, status: 'ready' });
    } else {
      store.update({ ...store.state, status: 'failed' });
    }
  } catch {
    store.update({ ...store.state, status: 'failed' });
  }
}

export function useProjectPeople(): ProjectPeople {
  return useExternalStore(store, (state) => state);
}
