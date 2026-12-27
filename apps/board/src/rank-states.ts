import type { LoadOptions } from './load-states.ts';
import type { ScreenState } from './screens.ts';

interface RankOptions extends Pick<
  LoadOptions,
  'findFrame' | 'isInPartnerView' | 'isInUse' | 'measureCanvas' | 'readPriorityNames'
> {
  readonly hasPage: (state: ScreenState) => boolean;
}

export interface RankedState {
  readonly isInView: boolean;
  // False for a state that only loads early, before a person moves there.
  readonly isNeeded: boolean;
  readonly state: ScreenState;
}

const PRIORITY = 0;
const IN_USE = 1;
const IN_VIEW = 2;
const AT_EDGE = 3;
const OUT_OF_VIEW = 4;

// The part of a page that can stand on either side of the edge. There a loaded page keeps its place, so a
// small movement never unloads it.
const EDGE_PART = 0.25;

interface Position {
  readonly distance: number;
  // The part of the page in view. Below zero, it is how far away the page is.
  readonly shownPart: number;
}

const NOT_MOUNTED: Position = { distance: Number.MAX_VALUE, shownPart: Number.NEGATIVE_INFINITY };

function measurePage(page: DOMRect, canvas: DOMRect, hasPage: boolean): Position {
  const x = page.x + page.width / 2 - canvas.x - canvas.width / 2;
  const y = page.y + page.height / 2 - canvas.y - canvas.height / 2;
  const shownWidth = Math.min(page.right - canvas.left, canvas.right - page.left);
  const shownHeight = Math.min(page.bottom - canvas.top, canvas.bottom - page.top);

  // A loaded page counts as one page nearer, so a small movement never swaps two pages.
  const lead = hasPage ? Math.hypot(page.width, page.height) : 0;

  return {
    distance: Math.hypot(x, y) - lead,
    shownPart: Math.min(shownWidth / page.width, shownHeight / page.height),
  };
}

// The states with priority, then those in use, in view, at the edge and out of view. Each group goes from the middle of the canvas outwards.
export function rankStates(
  states: readonly ScreenState[],
  options: RankOptions,
): readonly RankedState[] {
  const canvas = options.measureCanvas();
  const priorityNames = new Set(options.readPriorityNames());

  function findTier(name: string, shownPart: number): number {
    if (priorityNames.has(name)) {
      return PRIORITY;
    }

    if (options.isInUse(name)) {
      return IN_USE;
    }

    if (options.isInPartnerView(name)) {
      return IN_VIEW;
    }

    if (shownPart > EDGE_PART) {
      return IN_VIEW;
    }

    return shownPart > -EDGE_PART ? AT_EDGE : OUT_OF_VIEW;
  }

  return states
    .map((state) => {
      const page = options.findFrame(state.name)?.getBoundingClientRect();

      const { distance, shownPart } =
        page === undefined ? NOT_MOUNTED : measurePage(page, canvas, options.hasPage(state));

      const tier = findTier(state.name, shownPart);
      const isInView = shownPart > 0;
      const isNeeded = isInView || tier < AT_EDGE;

      return { distance, isInView, isNeeded, state, tier };
    })
    .toSorted((one, other) => one.tier - other.tier || one.distance - other.distance);
}
