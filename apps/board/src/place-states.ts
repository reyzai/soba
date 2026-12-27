import type { Dimensions, Rect } from '@xyflow/react';

// The padding and the borders of the card on two sides. Without it the page gets a smaller viewport.
const CARD_EDGE = 10;

const COLUMN_GAP = 80;

// Room for the header of a card in `card-header.tsx`. The header keeps its 28 pixels (`h-7`) on the screen
// down to a zoom of 10 %, and there they take all of the gap.
const ROW_GAP = 280;

// The canvas on a laptop, so the grid keeps its columns when the window changes.
const CANVAS = { height: 900, width: 1300 };

// The columns that show the whole grid at the largest zoom.
function countColumns(count: number, { height, width }: Dimensions): number {
  let best = { columns: 1, zoom: 0 };

  for (let columns = 1; columns <= count; columns += 1) {
    const rows = Math.ceil(count / columns);

    const zoom = Math.min(
      CANVAS.width / (columns * (width + COLUMN_GAP)),
      CANVAS.height / (rows * (height + ROW_GAP)),
    );

    if (zoom > best.zoom) {
      best = { columns, zoom };
    }
  }

  return best.columns;
}

export function toCardSize({ height, width }: Dimensions): Dimensions {
  return { height: height + CARD_EDGE, width: width + CARD_EDGE };
}

// The page inside its card.
export function toPageRect({ height, width, x, y }: Rect): Rect {
  return {
    height: height - CARD_EDGE,
    width: width - CARD_EDGE,
    x: x + CARD_EDGE / 2,
    y: y + CARD_EDGE / 2,
  };
}

// Cards of different sizes in one row, side by side.
export function placeInRow(pages: readonly Dimensions[]): readonly Rect[] {
  let nextX = 0;

  return pages.map((page) => {
    const { height, width } = toCardSize(page);
    const x = nextX;

    nextX += width + COLUMN_GAP;

    return { height, width, x, y: 0 };
  });
}

// The top of each row. A row is as high as its highest card.
export function placeRows(
  rows: readonly (readonly Dimensions[])[],
  gap = ROW_GAP,
): readonly number[] {
  let nextY = 0;

  return rows.map((pages) => {
    const y = nextY;

    nextY += Math.max(0, ...pages.map((page) => toCardSize(page).height)) + gap;

    return y;
  });
}

// A tidy grid in the order of the stories. The number of columns comes from the usual page, so a page that
// grows moves no card to another column.
export function placeStates(pages: readonly Dimensions[], usualPage: Dimensions): readonly Rect[] {
  const columnCount = countColumns(pages.length, usualPage);
  const rows = Map.groupBy(pages, (_page, index) => Math.floor(index / columnCount));
  const tops = placeRows([...rows.values()]);

  return pages.map((page, index) => {
    const { height, width } = toCardSize(page);

    return {
      height,
      width,
      x: (index % columnCount) * (width + COLUMN_GAP),
      y: tops[Math.floor(index / columnCount)] ?? 0,
    };
  });
}
