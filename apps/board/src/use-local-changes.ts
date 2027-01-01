import { startTransition, useEffect } from 'react';

import type { ChangeFilter } from './change-filter.ts';
import type { Stories } from './screens.ts';
import type { StateChanges } from './use-version-changes.ts';

import { describeProgress } from './change-filter.ts';
import { useExternalStore } from './external-store.ts';
import { localChanges, watchVisits } from './local-changes.ts';
import { toBoardChanges } from './state-changes.ts';

function setScope(scope: ChangeFilter['scope']): void {
  localChanges.show(scope);
}

function toStorybook(id: string): string {
  return id.slice(0, id.indexOf('/'));
}

// The changes on the board of this computer. A board of a server has none here.
export function useLocalChanges(
  stories: Stories | undefined,
  isLocal: boolean,
): StateChanges & { readonly filter: ChangeFilter } {
  const { changes, hasFailed, scope, scopes, screens } = useExternalStore(
    localChanges,
    (state) => state,
  );

  useEffect(() => (isLocal ? watchVisits() : undefined), [isLocal]);

  // Each build, and each return to the window, can follow a commit or a question.
  useEffect(() => {
    if (!isLocal || stories === undefined) {
      return undefined;
    }

    const untilEnd = new AbortController();

    function readScopes(): void {
      startTransition(async () => localChanges.readScopes());
    }

    readScopes();
    document.addEventListener('visibilitychange', readScopes, { signal: untilEnd.signal });

    return (): void => {
      untilEnd.abort();
    };
  }, [isLocal, stories]);

  const compared = new Set(changes?.storybooks.map(({ prefix }) => prefix));

  // A Storybook without a build from before says nothing about its states.
  const comparedScreens = (stories?.screens ?? []).flatMap((screen) => {
    const states = screen.states.filter(({ id }) => compared.has(toStorybook(id)));

    return states.length === 0 ? [] : [{ ...screen, states }];
  });

  const unchecked = new Set(changes?.uncheckedIds);

  const checkedIds = comparedScreens.flatMap(({ states }) =>
    states.flatMap(({ id }) => (unchecked.has(id) ? [] : [id])),
  );

  return {
    changes:
      isLocal && scope !== null && changes !== null
        ? toBoardChanges(screens, comparedScreens, {
            changedIds: changes.changedIds,
            checkedIds: unchecked.size === 0 ? null : checkedIds,
          })
        : null,
    filter: {
      scope,
      scopes,
      setScope,
      status: hasFailed ? 'The changes did not load.' : describeProgress(changes),
    },
    haveChangesFailed: false,
  };
}
