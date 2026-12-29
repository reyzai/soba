import type { ThreadPlace } from './board-thread.ts';
import type { Screen } from './screens.ts';

import { toTitle } from './place-href.ts';

// Whether the board still has the state of a thread.
export function hasState(screens: readonly Screen[], place: ThreadPlace | null): boolean {
  const screen = screens.find(({ path }) => toTitle(path) === place?.screen);

  return screen?.states.some(({ name }) => name === place?.state) === true;
}
