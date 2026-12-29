import type { LoadOptions } from './load-states.ts';
import type { RankedState } from './rank-states.ts';
import type { ScreenState } from './screens.ts';
import type { WokenPages } from './woken-pages.ts';

import { rankStates } from './rank-states.ts';

// The most pages that the board holds, also when more are in view and none of them can give a picture of
// itself. Ten take about 4 GB in WebKit.
const PAGE_LIMIT = 10;

// The same beside a painter. Only the pages that no picture shows need a place then, such as a page that loads forever.
const PAGE_LIMIT_WITH_PAINTER = 4;

// The most pages that stay beside their pictures: those that the person changed or pointed at, and then those that
// the zoom makes larger than their picture. A page in use stays also above this number.
const LIVE_LIMIT = 3;

interface PageNeedsOptions extends Pick<
  LoadOptions,
  | 'findFrame'
  | 'hasPainter'
  | 'isInPartnerView'
  | 'isInUse'
  | 'isLargerThanPicture'
  | 'measureCanvas'
  | 'readPicture'
  | 'readPriorityNames'
> {
  readonly hasPage: (state: ScreenState) => boolean;
  // Other windows covered the board for so long that only the pages that the person changed stay.
  readonly isLongAway: boolean;
  readonly woken: WokenPages;
}

export interface PageNeeds {
  // The most pages that the board holds now.
  readonly limit: number;
  // They keep their page also beside a picture.
  readonly liveNames: ReadonlySet<string>;
  readonly ranked: readonly RankedState[];
  // The states that need a page, in the order in which they get one.
  readonly wanted: readonly RankedState[];
}

// A person who typed in a page, or opened a dialog there, can move away or comment on it. So the page that they used
// last always stays as they left it. The one that they woke last always comes, or its press would be lost. Then the
// page that they used longest ago goes.
function listStayingNames(
  states: readonly ScreenState[],
  { isInUse, isLongAway, readPriorityNames, woken }: PageNeedsOptions,
): readonly string[] {
  const priorityNames = new Set(isLongAway ? [] : readPriorityNames());

  function isLastWoken(name: string): boolean {
    return woken.last === name && (!isLongAway || woken.isTouched(name));
  }

  return states.flatMap(({ name }) =>
    priorityNames.has(name) || isInUse(name) || woken.lastTouched === name || isLastWoken(name)
      ? [name]
      : [],
  );
}

// Adds the first of the others while there is room.
function addNames(names: ReadonlySet<string>, others: readonly string[]): ReadonlySet<string> {
  const room = Math.max(0, LIVE_LIMIT - names.size);

  return names.union(new Set(others.filter((name) => !names.has(name)).slice(0, room)));
}

export function findPageNeeds(
  states: readonly ScreenState[],
  options: PageNeedsOptions,
): PageNeeds {
  const { hasPainter, isLargerThanPicture, isLongAway, readPicture, woken } = options;
  const limit = hasPainter() ? PAGE_LIMIT_WITH_PAINTER : PAGE_LIMIT;
  const usedNames = new Set(listStayingNames(states, options));

  const keptNames = addNames(
    usedNames,
    woken.names.filter((name) => !isLongAway || woken.isTouched(name)),
  );

  const ranked = rankStates(states, { ...options, isInUse: (name) => keptNames.has(name) });

  const liveNames = addNames(
    keptNames,
    ranked.flatMap(({ isInView, state: { name } }) =>
      isInView && !isLongAway && isLargerThanPicture(name) ? [name] : [],
    ),
  );

  // Far out of view, a state without a picture waits until the person comes near.
  const wanted = ranked.filter(
    ({ isNeeded, state: { name } }, index) =>
      liveNames.has(name) || (readPicture(name) !== 'shown' && (isNeeded || index < limit)),
  );

  return { limit, liveNames, ranked, wanted };
}
