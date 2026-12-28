import type { Point } from '@soba/bridge';

import { startTransition, useEffect, useRef } from 'react';

import { loadCatalogs } from './catalogs.ts';
import { openText } from './open-text.ts';
import { sendToPage } from './page-messages.ts';

interface KeptTextPressOptions {
  readonly card: string;
  // Undefined while the page loads.
  readonly frame: HTMLIFrameElement | undefined;
  // The Text mode is on.
  readonly isOn: boolean;
  readonly storyUrl: string;
}

// Keeps a press on the picture of a page. Once the page is there and says which text stands at that point, it opens
// the text.
export function useKeptTextPress(options: KeptTextPressOptions): (point: Point) => void {
  const { card, frame, isOn, storyUrl } = options;
  const kept = useRef<Point>(null);

  useEffect(() => {
    const point = kept.current;

    if (!isOn) {
      kept.current = null;
    }

    if (frame === undefined || !isOn || point === null) {
      return undefined;
    }

    const untilAnswer = new AbortController();

    frame.addEventListener(
      'page-message',
      ({ message }) => {
        if (message.type !== 'text') {
          return;
        }

        const { text: found } = message;

        kept.current = null;
        untilAnswer.abort();

        if (found !== null) {
          startTransition(async () => {
            const catalogs = await loadCatalogs(storyUrl);

            if (catalogs?.[found.catalog]?.messages[found.key] !== undefined) {
              openText({ card, found });
            }
          });
        }
      },
      { signal: untilAnswer.signal },
    );

    sendToPage(frame, { point, type: 'find-text' });

    return (): void => {
      untilAnswer.abort();
    };
  }, [card, frame, isOn, storyUrl]);

  return (point) => {
    kept.current = point;
  };
}
