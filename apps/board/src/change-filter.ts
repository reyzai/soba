import type { ChangeScope, LocalChanges } from './change-scope.ts';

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
  if (changes === null || (!changes.isDone && changes.stateCount === 0)) {
    return 'Preparing the comparison…';
  }

  const { checkedCount, isDone, problem, stateCount } = changes;

  return isDone ? problem : `Comparing ${String(checkedCount)} of ${String(stateCount)}`;
}
