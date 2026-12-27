import type { AnchorPoint, NamedAnchor } from '@soba/bridge';

import { useEffect, useRef, useState } from 'react';

import type { PinName } from './open-comment.ts';

import { NEW_PIN } from './open-comment.ts';
import { sendToPage } from './page-messages.ts';

type AnchorPoints = ReadonlyMap<string, AnchorPoint['at']>;

const NO_POINTS: AnchorPoints = new Map();

interface PageAnchorsOptions {
  readonly anchors: readonly NamedAnchor[];
  // Undefined while the page loads.
  readonly frame: HTMLIFrameElement | undefined;
  // The pin that is open on this page.
  readonly openPinName: PinName | null;
}

// Asks a page where the elements of its comments are, and hears of it again each time one moves.
export function usePageAnchors(options: PageAnchorsOptions): AnchorPoints {
  const { anchors, frame, openPinName } = options;
  const [told, setTold] = useState({ frame, points: NO_POINTS });
  const lastQuestion = useRef<{ frame?: HTMLIFrameElement; text?: string }>({});

  useEffect(() => {
    if (frame === undefined) {
      return undefined;
    }

    const untilEnd = new AbortController();

    frame.addEventListener(
      'page-message',
      ({ message }) => {
        if (message.type === 'anchor-points') {
          setTold({ frame, points: new Map(message.points.map(({ at, name }) => [name, at])) });
        }
      },
      { signal: untilEnd.signal },
    );

    return (): void => {
      untilEnd.abort();
    };
  }, [frame]);

  // The page answers each question, and each answer renders this again with a new list. So only
  // another content asks again.
  useEffect(() => {
    const text = JSON.stringify(anchors);

    const isSameQuestion =
      lastQuestion.current.frame === frame && lastQuestion.current.text === text;

    if (frame !== undefined && !isSameQuestion) {
      lastQuestion.current = { frame, text };
      sendToPage(frame, { anchors: [...anchors], type: 'anchors' });
    }
  }, [anchors, frame]);

  // The element of an open thread can stand further down the page.
  useEffect(() => {
    if (frame !== undefined && openPinName !== null && openPinName !== NEW_PIN) {
      sendToPage(frame, { name: openPinName, type: 'show-anchor' });
    }
  }, [frame, openPinName]);

  // A new build or another view gives the state a new page. The picture of a page has the pins where the page had
  // them.
  return told.frame === frame || frame === undefined ? told.points : NO_POINTS;
}
