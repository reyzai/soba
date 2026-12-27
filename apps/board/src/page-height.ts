import type { PageHeight } from '@soba/bridge';

import { MAX_PAGE_HEIGHT } from '@soba/config';

import type { CanvasCard } from './canvas.ts';
import type { ScreenSize } from './screen-size.ts';

import { LONG_PAGE_HEIGHT } from './screen-size.ts';

// A page with a part as high as the window gets longer each time that its card grows. After this many times in
// a row the card keeps its height, and the page scrolls. A list that loads more at its end shows all of
// itself in between, so it goes on to the largest height of a page.
const MAX_GROWTHS = 3;

export interface MeasuredHeight {
  readonly growthCount: number;
  readonly height: number;
}

// By the page and its width, because the same page has another height at each width.
export type PageHeights = ReadonlyMap<string, MeasuredHeight>;

// The last height that each page told, by the name of its card. Null for a page that ended its load and told
// none.
export type ToldHeights = ReadonlyMap<string, PageHeight | null>;

export function toHeightKey({ name, view }: CanvasCard): string {
  return JSON.stringify([name, view.viewport.width]);
}

// The height at which a page shows everything. Only a page with the height of its screen says it exactly,
// because a higher one does not tell that its content got shorter. From there on, the card only grows.
export function measureHeight(
  known: MeasuredHeight | undefined,
  screen: Pick<ScreenSize, 'height' | 'width'>,
  { hiddenHeight, page }: PageHeight,
): MeasuredHeight | undefined {
  if (page.width !== screen.width) {
    return known;
  }

  const height = Math.min(MAX_PAGE_HEIGHT, page.height + hiddenHeight);

  if (page.height === screen.height) {
    return known?.height === height ? known : { growthCount: 0, height };
  }

  if (known === undefined || page.height !== known.height) {
    return known;
  }

  if (hiddenHeight === 0) {
    return known.growthCount === 0 ? known : { ...known, growthCount: 0 };
  }

  return known.growthCount < MAX_GROWTHS && height > known.height
    ? { growthCount: known.growthCount + 1, height }
    : known;
}

// Takes what the pages told. Gives the same map back when no card changes.
export function measurePages(
  known: PageHeights,
  cards: readonly CanvasCard[],
  told: ToldHeights,
): PageHeights {
  const changed = cards.flatMap((card) => {
    const { isFullHeight } = card.view.viewport;
    const page = isFullHeight ? told.get(card.name) : undefined;

    if (page === undefined) {
      return [];
    }

    const key = toHeightKey(card);
    const before = known.get(key);

    const height =
      page === null
        ? (before ?? { growthCount: 0, height: LONG_PAGE_HEIGHT })
        : measureHeight(before, card.view.viewport, page);

    return height === undefined || height === before ? [] : [[key, height] as const];
  });

  return changed.length === 0 ? known : new Map([...known, ...changed]);
}
