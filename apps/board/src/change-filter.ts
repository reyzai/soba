import type { PairComparison, VersionChanges } from '#server/version-changes.ts';

import type { ChangeScope, LocalChanges } from './change-scope.ts';
import type { BoardChanges } from './state-changes.ts';

import { isFirstBoard } from './boards.ts';

export interface ChangeFilter {
  // Null for every state of the board.
  readonly scope: ChangeScope | null;
  // The ones that this board can answer.
  readonly scopes: readonly ChangeScope[];
  readonly setScope: (scope: ChangeScope | null) => void;
  // How far the comparison is, or why it has no answer.
  readonly status: string | null;
}

export const NO_FILTER: ChangeFilter = {
  scope: null,
  scopes: [],
  setScope: () => undefined,
  status: null,
};

const SCOPE_LABELS: Readonly<Record<ChangeScope, string>> = {
  branch: 'Whole branch',
  commit: 'Last commit',
  question: 'Since my last question',
  uncommitted: 'Uncommitted',
  visit: 'Since my last visit',
};

// The board of the default branch has no branch to look at. Its baseline is its version before.
export function toScopeLabel(scope: ChangeScope, board: string | undefined): string {
  if (scope === 'branch' && board !== undefined && isFirstBoard(board)) {
    return 'Since the last version';
  }

  // The person who shares a board asks the agent, and everybody looks at it.
  return scope === 'question' && board !== undefined
    ? 'Since the last question'
    : SCOPE_LABELS[scope];
}

export function describeProgress(changes: LocalChanges | null): string | null {
  return changes?.isDone === true ? changes.problem : 'Preparing the comparison…';
}

// A change of this code marks no page, because it would mark them all.
export function describeSharedCode({ sharedStorybooks }: BoardChanges): string | null {
  return sharedStorybooks.length === 0
    ? null
    : `Code that nearly every page of ${sharedStorybooks.join(' and ')} uses changed too.`;
}

// They import the changed code, and only a look at a page tells if it runs that code.
export function describeWaitingPages({ uncheckedIds }: BoardChanges): string | null {
  return uncheckedIds.size === 0
    ? null
    : `Pages without an answer until somebody opens them: ${String(uncheckedIds.size)}.`;
}

const STATUS_TEXTS = {
  done: null,
  failed: 'The comparison failed. Some changes can be missing.',
  stopped: 'The computer that shares is gone. Some changes can be missing.',
} as const;

function describeStatus({ checkedCount, stateCount, status }: PairComparison): string | null {
  if (status !== 'running') {
    return STATUS_TEXTS[status];
  }

  return stateCount === 0
    ? 'Preparing the comparison…'
    : `Comparing the pages: ${String(checkedCount)} of ${String(stateCount)}`;
}

// The same for a board that somebody shares. A publisher from before tells only the end.
export function describeComparison(changes: VersionChanges | null): string | null {
  const { changedIds = null, comparison = null } = changes ?? {};

  if (comparison === null) {
    return changedIds === null ? 'Comparing the pages…' : null;
  }

  const status = describeStatus(comparison);

  return comparison.isEarlier
    ? ['These are the changes of an earlier version.', status].filter(Boolean).join(' ')
    : status;
}
