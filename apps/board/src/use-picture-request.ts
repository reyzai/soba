import { useEffect } from 'react';

import type { CanvasCard } from './canvas.ts';
import type { LoadResult } from './load-states.ts';
import type { ShownPicture } from './use-card-pictures.ts';

import { useTextEditing } from './open-text.ts';
import { toPageEdits } from './page-edits.ts';
import { sendToPage } from './page-messages.ts';
import { pictures } from './pictures.ts';
import { useRoom } from './room.ts';
import { hasPictureSize, toEditsText } from './use-card-pictures.ts';

interface PictureRequest {
  readonly card: CanvasCard;
  readonly isFullView: boolean;
  readonly picture: ShownPicture;
  // Undefined while the page loads.
  readonly result: LoadResult | undefined;
}

// Asks a loaded page for a picture of itself when the board has none that is right. The page answers once it
// rests. An answer about another size or other texts is no use, and the board asks again.
export function usePictureRequest(request: PictureRequest): void {
  const { card, isFullView, picture, result } = request;
  const { isBaseline, name, view } = card;
  const { key, pageId, state } = picture;
  const { locale } = view;
  const saved = useRoom(({ textEdits }) => textEdits);
  // The page shows what the person writes now, and nobody saved that yet.
  const isWriting = useTextEditing(({ openText }) => openText?.card === name);
  const frame = result?.mayDraw === true ? result.frame : undefined;
  const isWanted = ['none', 'old'].includes(state) && !isFullView && !isWriting;

  useEffect(() => {
    if (frame === undefined || !isWanted) {
      return undefined;
    }

    const edits = isBaseline ? [] : toPageEdits(saved, locale);
    const untilEnd = new AbortController();
    let hasSecondChance = true;

    frame.addEventListener(
      'page-message',
      ({ message }) => {
        if (message.type !== 'picture' || message.id !== key) {
          return;
        }

        const { picture: answer } = message;

        // A page can rest too late on a busy computer. After that, an old picture would never get a new one.
        if (answer === null && hasSecondChance) {
          hasSecondChance = false;
          sendToPage(frame, { id: key, type: 'take-picture' });
        } else if (answer === null) {
          pictures.drop(pageId);
        }

        // The full view gives the page another size for a while.
        if (answer !== null && hasPictureSize(key, answer.page)) {
          const { bytes, messages, type } = answer;

          pictures.save(pageId, {
            editsText: toEditsText(messages, edits),
            image: new Blob([bytes], { type }),
            key,
            messages,
          });
        }
      },
      { signal: untilEnd.signal },
    );

    sendToPage(frame, { id: key, type: 'take-picture' });

    return (): void => {
      untilEnd.abort();
    };
  }, [frame, isBaseline, isWanted, key, locale, pageId, saved]);
}
