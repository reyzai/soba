// A chart that draws itself changes the page at least this often.
const QUIET_MS = 300;

// The browser stops the frames of a page out of view, and a chart then stands still in the middle of its
// drawing. So a long time without a frame counts only as this much.
const LONGEST_FRAME_MS = 50;

const COPY_SIDE = 256;

function isInView(element: Element): boolean {
  const { bottom, left, right, top } = element.getBoundingClientRect();

  return bottom > 0 && right > 0 && left < innerWidth && top < innerHeight;
}

// A loop has no end, so nothing waits for it. An animation of the scroll position never ends by itself.
function isMovingToEnd({ effect, playState, timeline }: Animation): boolean {
  return (
    playState === 'running' &&
    timeline === document.timeline &&
    effect?.getComputedTiming().iterations !== Number.POSITIVE_INFINITY
  );
}

// The browser loads a lazy picture only near the view.
function isWorking(): boolean {
  return (
    document.fonts.status === 'loading' ||
    [...document.images].some((image) => !image.complete && isInView(image)) ||
    document.getAnimations().some((animation) => isMovingToEnd(animation))
  );
}

// A small copy is enough to see whether something moves. A canvas with a part of another origin has none.
function copyCanvas(canvas: HTMLCanvasElement): string {
  const copy = document.createElement('canvas');

  copy.width = COPY_SIDE;
  copy.height = COPY_SIDE;
  copy.getContext('2d')?.drawImage(canvas, 0, 0, COPY_SIDE, COPY_SIDE);

  try {
    return copy.toDataURL();
  } catch {
    return '';
  }
}

// A canvas draws without any other change of the page.
function readCanvases(): string {
  const canvases = [...document.querySelectorAll('canvas')].filter(
    (canvas) => canvas.width > 0 && canvas.height > 0 && isInView(canvas),
  );

  return canvases.map((canvas) => copyCanvas(canvas)).join(' ');
}

// What the page shows now, to compare with a later moment. The library that draws the page leaves a frame of its own
// in it, and that is no change.
export function readPage(): string {
  const ownParts = [...document.querySelectorAll('[data-snapdom-internal]')];

  const html = ownParts.reduce(
    (text, { outerHTML }) => text.replace(outerHTML, ''),
    document.documentElement.outerHTML,
  );

  return `${html} ${readCanvases()}`;
}

// Waits until the page stops to change. False when it does not, such as a page with a clock.
export async function waitForRest(longestWaitMs: number): Promise<boolean> {
  const { promise, resolve } = Promise.withResolvers<boolean>();
  let canvases = '';
  let quietMs = 0;
  let shownAt = performance.now();
  let waitedMs = 0;

  function restart(): void {
    quietMs = 0;
  }

  // Says so also for the first look at a canvas, and the page is then quiet once more before the answer.
  function hasNewDrawing(): boolean {
    const before = canvases;

    canvases = readCanvases();
    restart();

    return canvases !== before;
  }

  function checkFrame(now: number): void {
    const frameMs = Math.min(now - shownAt, LONGEST_FRAME_MS);

    shownAt = now;
    waitedMs += frameMs;
    quietMs = isWorking() ? 0 : quietMs + frameMs;

    const isTooLate = waitedMs >= longestWaitMs;

    if (isTooLate || (quietMs >= QUIET_MS && !hasNewDrawing())) {
      resolve(!isTooLate);
    } else {
      requestAnimationFrame(checkFrame);
    }
  }

  const observer = new MutationObserver(restart);

  observer.observe(document.documentElement, {
    attributes: true,
    characterData: true,
    childList: true,
    subtree: true,
  });

  globalThis.addEventListener('resize', restart);
  requestAnimationFrame(checkFrame);

  try {
    return await promise;
  } finally {
    observer.disconnect();
    globalThis.removeEventListener('resize', restart);
  }
}
