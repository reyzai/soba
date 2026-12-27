import { useEffect } from 'react';

import type { PinDraft } from './open-comment.ts';

import { setNewPinElement } from './open-comment.ts';
import { sendToPage } from './page-messages.ts';

// Asks the page of the new pin for the element at its point, once the page is there. Only this page can
// answer, only for this point, and only until it did.
export function useNewPinElement(
  frame: HTMLIFrameElement | undefined,
  newPin: PinDraft | null,
): void {
  const point = newPin?.element === undefined ? newPin?.point : undefined;

  useEffect(() => {
    if (frame === undefined || point === undefined) {
      return undefined;
    }

    const untilAnswer = new AbortController();

    frame.addEventListener(
      'page-message',
      ({ message }) => {
        const isAnswer =
          message.type === 'anchor' && message.point.x === point.x && message.point.y === point.y;

        if (isAnswer) {
          setNewPinElement(message.anchor);
        }
      },
      { signal: untilAnswer.signal },
    );

    sendToPage(frame, { point, type: 'find-anchor' });

    return (): void => {
      untilAnswer.abort();
    };
  }, [frame, point]);
}
