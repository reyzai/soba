import { onTestFinished } from 'vitest';
import { page } from 'vitest/browser';

export const WIDE_WINDOW_PX = 1280;

// The panel starts at the edge of the sidebar, or 8 px from the window without a sidebar. It always ends
// 8 px before the window.
export const SIDEBAR_WIDTH_PX = 272;
export const WINDOW_MARGIN_PX = 8;
export const CANVAS_WIDTH_PX = 1000;
export const CANVAS_WIDTH_WITHOUT_SIDEBAR_PX = 1264;

export interface LayoutRecord {
  readonly canvasWidths: readonly number[];
  readonly panelStarts: readonly number[];
}

function findCanvas(): Element {
  const canvas = document.querySelector('.react-flow');

  if (canvas === null) {
    throw new Error('The board shows no canvas.');
  }

  return canvas;
}

export function measurePanelStart(): number {
  return page.getByRole('main').element().getBoundingClientRect().left;
}

// Records each new width of the canvas, and each place of the left edge of its panel, until the test ends.
export function recordLayout(): LayoutRecord {
  const canvas = findCanvas();
  const panel = page.getByRole('main').element();
  const canvasWidths = [canvas.clientWidth];
  const panelStarts: number[] = [];
  let nextFrame = 0;

  const observer = new ResizeObserver(() => {
    if (canvas.clientWidth !== canvasWidths.at(-1)) {
      canvasWidths.push(canvas.clientWidth);
    }
  });

  function recordFrame(): void {
    const start = panel.getBoundingClientRect().left;

    if (start !== panelStarts.at(-1)) {
      panelStarts.push(start);
    }

    nextFrame = requestAnimationFrame(recordFrame);
  }

  observer.observe(canvas);
  recordFrame();

  onTestFinished(() => {
    observer.disconnect();
    cancelAnimationFrame(nextFrame);
  });

  return { canvasWidths, panelStarts };
}
