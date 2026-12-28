import type { AnchorPoint, NamedAnchor } from '@soba/bridge';

import { useEffect, useRef, useState } from 'react';

import type { PinName } from './open-comment.ts';

import { NEW_PIN } from './open-comment.ts';
import { sendToPage } from './page-messages.ts';

type AnchorPoints = ReadonlyMap<string, AnchorPoint['at']>;

const NO_POINTS: AnchorPoints = new Map();

function toPoints(points: readonly AnchorPoint[]): AnchorPoints {
  return new Map(points.map(({ at, name }) => [name, at]));
}

interface PageAnchorsOptions {
  readonly anchors: readonly NamedAnchor[];
  // Undefined while the page loads.
  readonly frame: HTMLIFrameElement | undefined;
  // The pin that is open on this page.
  readonly openPinName: PinName | null;
  // Where the elements are in the picture of the page. Undefined without a picture.
  readonly picturePoints: readonly AnchorPoint[] | undefined;
}

// Asks a page where the elements of its comments are, and hears of it again each time one moves.
export function usePageAnchors(options: PageAnchorsOptions): AnchorPoints {
  const { anchors, frame, openPinName, picturePoints } = options;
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
          setTold({ frame, points: toPoints(message.points) });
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

  // The page can go scrolled or with another size, and its picture stays as it was. So the points of the page are only
  // for the page.
  return frame !== undefined && told.frame === frame ? told.points : toPoints(picturePoints ?? []);
}
