import { startTransition } from 'react';

import type { ChangeScope, LocalChanges } from './change-scope.ts';
import type { Screen } from './screens.ts';

import { CHANGE_SCOPES, CHANGES_PATH, LOCAL_CHANGES, VISITS_PATH } from './change-scope.ts';
import { ExternalStore } from './external-store.ts';
import { PAGES_ORIGIN, readAllStories, readJson } from './screens.ts';

export interface LocalChangesState {
  readonly changes: LocalChanges | null;
  readonly hasFailed: boolean;
  readonly scope: ChangeScope | null;
  readonly scopes: readonly ChangeScope[];
  // The pages from before, of each Storybook in `changes`.
  readonly screens: readonly Screen[];
}

const NO_CHANGES = { changes: null, hasFailed: false, screens: [] };

function hasSameStorybooks(one: LocalChanges | null, other: LocalChanges): boolean {
  return JSON.stringify(one?.storybooks) === JSON.stringify(other.storybooks);
}

// What changed on the board of this computer. Its server compares, and this follows.
class LocalChangesStore {
  #isReading = false;
  // A step came while the one before was on its way.
  #isStale = false;
  readonly #store = new ExternalStore<LocalChangesState>({
    ...NO_CHANGES,
    scope: null,
    scopes: [],
  });

  public readonly subscribe = this.#store.subscribe;

  public get state(): LocalChangesState {
    return this.#store.state;
  }

  public show(scope: ChangeScope | null): void {
    if (scope !== this.state.scope) {
      this.#store.update({ ...this.state, ...NO_CHANGES, scope });
      this.readSoon();
    }
  }

  // A new commit or a new question brings another scope.
  public async readScopes(): Promise<void> {
    try {
      const { scopes } = await readJson(CHANGES_PATH, CHANGE_SCOPES);

      this.#store.update({ ...this.state, scopes });
    } catch {
      this.#store.update({ ...this.state, scopes: [] });
    }
  }

  public readonly readSoon = (): void => {
    if (this.#isReading) {
      this.#isStale = true;
    } else if (this.state.scope !== null) {
      this.#isReading = true;
      this.#readInTransition(this.state.scope);
    }
  };

  #readInTransition(scope: ChangeScope): void {
    startTransition(async () => this.#read(scope));
  }

  async #read(scope: ChangeScope): Promise<void> {
    const reading = await this.#readChanges(scope).catch(() => ({
      ...NO_CHANGES,
      hasFailed: true,
    }));

    this.#isReading = false;

    if (scope !== this.state.scope || this.#isStale) {
      this.#isStale = false;
      this.readSoon();
    }

    if (scope === this.state.scope && reading !== null) {
      this.#store.update({ ...this.state, ...reading });
    }
  }

  async #readChanges(
    scope: ChangeScope,
  ): Promise<Pick<LocalChangesState, 'changes' | 'hasFailed' | 'screens'> | null> {
    const changes = await readJson(`${CHANGES_PATH}/${scope}`, LOCAL_CHANGES);
    const { changes: known, screens } = this.state;

    // After a new build, the marks from before stay until the next ones are here.
    if (known?.isDone === true && !changes.isDone) {
      return null;
    }

    return {
      changes,
      hasFailed: false,
      screens: hasSameStorybooks(known, changes) ? screens : await this.#readScreens(changes),
    };
  }

  async #readScreens({ storybooks }: LocalChanges): Promise<readonly Screen[]> {
    const { problem, screens } = await readAllStories(
      storybooks.map(({ path, prefix }) => ({
        build: 0,
        listsUrl: path,
        pagesUrl: `${PAGES_ORIGIN}${path}`,
        prefix,
      })),
    );

    // Without all stories from before, a state that was there would look new.
    if (problem !== null) {
      throw new Error('Some stories from before did not load.');
    }

    return screens;
  }
}

export const localChanges = new LocalChangesStore();

async function postVisit(): Promise<void> {
  try {
    await fetch(VISITS_PATH, {
      body: JSON.stringify({ isOpen: document.visibilityState === 'visible' }),
      headers: { 'content-type': 'application/json' },
      // The window can close right after it.
      keepalive: true,
      method: 'POST',
    });
  } catch {
    // The server of this computer ended.
  }
}

function sendVisit(): void {
  startTransition(postVisit);
}

// Tells the server when the person looks at the board.
export function watchVisits(): () => void {
  const untilEnd = new AbortController();

  sendVisit();
  document.addEventListener('visibilitychange', sendVisit, { signal: untilEnd.signal });

  return (): void => {
    untilEnd.abort();
  };
}
