import type { NamedAnchor } from '@soba/bridge';

import type { BoardThread } from './board-thread.ts';

import { toPinName } from './open-comment.ts';

// The elements that these comments point at. A comment on an empty place has none.
export function listThreadAnchors(threads: readonly BoardThread[]): readonly NamedAnchor[] {
  return threads.flatMap(({ anchor, id }) =>
    anchor?.element ? [{ ...anchor.element, name: toPinName(id) }] : [],
  );
}
