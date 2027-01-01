import type { ScopeStart, VersionChanges } from '#server/version-changes.ts';

import type { ChangeScope } from './change-scope.ts';
import type { BoardVersion, Stories } from './screens.ts';
import type { ComparedStates } from './state-changes.ts';
import type { StateChanges } from './use-version-changes.ts';
import type { VersionPair } from './use-version-starts.ts';

import { describeComparison } from './change-filter.ts';
import { CHANGE_SCOPE } from './change-scope.ts';
import { useSeenVersion } from './use-seen-version.ts';
import { useVersionChanges } from './use-version-changes.ts';
import { usePairChanges, useVersionStarts } from './use-version-starts.ts';

interface PublishedChanges extends StateChanges {
  readonly scopes: readonly ChangeScope[];
  readonly status: string | null;
}

interface Moments {
  readonly earlier: BoardVersion | null;
  readonly starts: readonly ScopeStart[];
}

// The versions of a scope. Null for the ones that only the server can name.
function findPair(
  scope: ChangeScope,
  version: BoardVersion | null,
  { earlier, starts }: Moments,
): VersionPair | null {
  if (version === null) {
    return null;
  }

  if (scope === 'visit') {
    return earlier === null ? null : { ...version, before: earlier.version, now: version.version };
  }

  const start = starts.find((other) => other.scope === scope);

  return start === undefined
    ? null
    : { ...version, before: start.before, now: start.now ?? version.version };
}

function toComparedStates(answer: VersionChanges | null): ComparedStates | undefined {
  const { changedIds = null, comparison = null } = answer ?? {};

  return changedIds === null ? (comparison ?? undefined) : { changedIds, checkedIds: null };
}

// The changes on a board of a server. Its publisher compares the pages, and the server knows which version was when.
export function usePublishedChanges(
  stories: Stories | undefined,
  scope: ChangeScope | null,
): PublishedChanges {
  const version = stories?.version ?? null;
  const starts = useVersionStarts(version);
  const earlier = useSeenVersion(version);

  // Without a filter, the marks on the pages tell the whole branch.
  const pair = findPair(scope ?? 'branch', version, { earlier, starts });
  const answer = usePairChanges(pair);

  const published = useVersionChanges(stories, {
    before: pair?.before ?? null,
    compared: toComparedStates(answer),
  });

  // The changes of another scope say nothing about the branch, so its option stays.
  const hasBaseline =
    (published.changes?.states.size ?? 0) > 0 || (scope !== null && scope !== 'branch');

  const started = new Set<ChangeScope>(starts.map((start) => start.scope));

  const scopes = CHANGE_SCOPE.options.filter(
    (option) =>
      started.has(option) ||
      (option === 'branch' && hasBaseline) ||
      (option === 'visit' && earlier !== null),
  );

  return {
    ...published,
    scopes,
    // A board that CI publishes has no starts, and nobody compares its pages.
    status: starts.length > 0 ? describeComparison(answer) : null,
  };
}
