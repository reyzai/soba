import { useEffect, useEffectEvent } from 'react';

import type { CanvasCard } from './canvas.ts';
import type { LoadResult } from './load-states.ts';
import type { ShownPicture } from './use-card-pictures.ts';
import type { SideBySide } from './view.ts';

import { isOnCard } from './board-thread.ts';
import { useTextEditing } from './open-text.ts';
import { toPageEdits } from './page-edits.ts';
import { sendToPage } from './page-messages.ts';
import { hasPictureSize } from './picture-key.ts';
import { pictures } from './pictures.ts';
import { useRoom } from './room.ts';
import { listThreadAnchors } from './thread-anchors.ts';
import { readThreads } from './threads.ts';
import { toEditsText } from './use-card-pictures.ts';

interface PictureRequest {
  readonly card: CanvasCard;
  readonly isFullView: boolean;
  readonly picture: Pick<ShownPicture, 'key' | 'pageId' | 'state'>;
  // Undefined while the page loads.
  readonly result: LoadResult | undefined;
  readonly sideBySide: SideBySide | null;
}

let requestCount = 0;

// The same page can still answer an earlier request, with the texts of that time.
function toRequestId(key: string): string {
  requestCount += 1;

  return `${String(requestCount)} ${key}`;
}

// Asks a page for a picture of itself while it has its turn, and the board has none that is right. The page answers
// once it rests. An answer about another size or other texts is no use.
export function usePictureRequest(request: PictureRequest): void {
  const { card, isFullView, picture, result, sideBySide } = request;
  const { isBaseline, name, view } = card;
  const { key, pageId, state } = picture;
  const { locale } = view;
  const saved = useRoom(({ textEdits }) => textEdits);
  // The page shows what the person writes now, and nobody saved that yet.
  const isWriting = useTextEditing(({ openText }) => openText?.card === name);
  const drawTurn = result?.drawTurn ?? null;
  const frame = result?.frame;
  const isWanted = ['none', 'old'].includes(state) && !isFullView && !isWriting;

  // Each comment, because the picture also stays while the board shows others than now.
  const listAnchors = useEffectEvent(() =>
    listThreadAnchors(
      [...readThreads().values()].filter(({ place }) => isOnCard(place, card, sideBySide)),
    ),
  );

  // What the picture would show now, with the new texts of the team.
  const readContent = useEffectEvent(() => {
    const edits = isBaseline ? [] : toPageEdits(saved, locale);

    return { edits, key, text: `${key} ${JSON.stringify(edits)}` };
  });

  useEffect(() => {
    if (drawTurn === null || frame === undefined || !isWanted) {
      return undefined;
    }

    const asked = readContent();
    const id = toRequestId(asked.key);
    const untilEnd = new AbortController();

    frame.addEventListener(
      'page-message',
      ({ message }) => {
        if (message.type !== 'picture' || message.id !== id) {
          return;
        }

        const { picture: answer } = message;
        const { edits, key: wantedKey, text } = readContent();

        // A text or the size can change while the page draws, and the page then gets another turn. The full view gives
        // it another size for a while.
        if (answer === null) {
          pictures.drop(pageId);
        } else if (text === asked.text && hasPictureSize(wantedKey, answer.page)) {
          const { bytes, messages, page, points, type } = answer;

          pictures.save(pageId, {
            editsText: toEditsText(messages, edits),
            image: new Blob([bytes], { type }),
            key: wantedKey,
            messages,
            page,
            points,
          });
        }
      },
      { signal: untilEnd.signal },
    );

    sendToPage(frame, { anchors: [...listAnchors()], id, type: 'take-picture' });

    return (): void => {
      untilEnd.abort();
    };
  }, [drawTurn, frame, isWanted, pageId]);
}
