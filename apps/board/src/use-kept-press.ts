import type { Point } from '@soba/bridge';

import { useEffect, useRef } from 'react';

import type { LoadResult } from './load-states.ts';

import { sendToPage } from './page-messages.ts';

// After this, the person has something else in mind.
const LONGEST_KEPT_MS = 10_000;

interface KeptPress {
  readonly at: number;
  // Null for a press of the keyboard, which gives the page only the focus.
  readonly point: Point | null;
}

// Keeps a press on the picture of a page, and gives it to the page once that is there. A second press takes the
// place of the first one, because the person pressed again only as nothing happened.
export function useKeptPress(
  result: LoadResult | undefined,
  onWake: () => void,
): (point: Point | null) => void {
  const kept = useRef<KeptPress>(null);

  useEffect(() => {
    const press = kept.current;

    if (result === undefined || press === null) {
      return;
    }

    kept.current = null;

    if (result.error === null && performance.now() - press.at < LONGEST_KEPT_MS) {
      result.frame.focus();

      if (press.point !== null) {
        sendToPage(result.frame, { point: press.point, type: 'press' });
      }
    }
  }, [result]);

  return (point) => {
    kept.current = { at: performance.now(), point };
    onWake();
  };
}
