// A chart that draws itself changes the page at least this often.
const QUIET_MS = 300;

const LONGEST_WAIT_MS = 8000;

// The browser stops the frames of a page out of view, and a chart then stands still in the middle of its
// drawing. So a long time without a frame counts only as this much.
const LONGEST_FRAME_MS = 50;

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

// Waits until the page stops to change. False when it does not, such as a page with a clock.
export async function waitForRest(): Promise<boolean> {
  const { promise, resolve } = Promise.withResolvers<boolean>();
  let quietMs = 0;
  let shownAt = performance.now();
  let waitedMs = 0;

  function restart(): void {
    quietMs = 0;
  }

  function checkFrame(now: number): void {
    const frameMs = Math.min(now - shownAt, LONGEST_FRAME_MS);

    shownAt = now;
    waitedMs += frameMs;
    quietMs = isWorking() ? 0 : quietMs + frameMs;

    if (quietMs >= QUIET_MS) {
      resolve(true);
    } else if (waitedMs >= LONGEST_WAIT_MS) {
      resolve(false);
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
