import type { PagePicture } from '@soba/bridge';

import { useStoreApi } from '@xyflow/react';
import { useEffect } from 'react';

import type { Canvas, CanvasCard } from './canvas.ts';
import type { PaintJob } from './painter.ts';
import type { ShownPicture } from './use-card-pictures.ts';

import { useBoard } from './board-context.ts';
import { isOnCard } from './board-thread.ts';
import { useExternalStore } from './external-store.ts';
import { toPageEdits } from './page-edits.ts';
import { painter } from './painter.ts';
import { toPictureKey } from './picture-key.ts';
import { pictures } from './pictures.ts';
import { useRoom } from './room.ts';
import { listThreadAnchors } from './thread-anchors.ts';
import { readThreads } from './threads.ts';
import { toEditsText } from './use-card-pictures.ts';

interface PainterOptions {
  readonly canvas: Canvas;
  readonly shownPictures: ReadonlyMap<string, ShownPicture>;
}

// Asks the painter for each picture that the canvas needs. Gives the cards that need no page on the board for it.
export function usePainter({ canvas, shownPictures }: PainterOptions): ReadonlySet<string> {
  const { build, cards, sideBySide } = canvas;
  const { name: board } = useBoard();
  const store = useStoreApi();
  const saved = useRoom(({ textEdits }) => textEdits);
  const hasSession = useRoom(({ connection }) => connection !== 'signed-out');
  const refusedIds = useExternalStore(painter, (state) => state.refusedIds);
  const isAvailable = useExternalStore(painter, () => painter.isAvailable);
  const localBuild = board === undefined ? build : null;

  function listEdits({ isBaseline, view }: CanvasCard): PaintJob['edits'] {
    return isBaseline ? [] : toPageEdits(saved, view.locale);
  }

  function toJobId(card: CanvasCard): string {
    const { theme, viewport } = card.view;

    return JSON.stringify([card.url, localBuild, theme, viewport.name, listEdits(card)]);
  }

  function savePicture(card: CanvasCard, picture: PagePicture): void {
    const { bytes, messages, page, points, type } = picture;
    const pageId = shownPictures.get(card.name)?.pageId;

    if (pageId !== undefined) {
      pictures.save(pageId, {
        editsText: toEditsText(messages, listEdits(card)),
        image: new Blob([bytes], { type }),
        key: toPictureKey(card, page, localBuild),
        messages,
        page,
        points,
      });
    }
  }

  function toJob(card: CanvasCard): PaintJob {
    const { hasPresses, name, url, view } = card;
    const { height, isFullHeight, width } = view.viewport;

    return {
      card: name,
      edits: listEdits(card),
      hasPresses,
      id: toJobId(card),
      isFullHeight,
      listAnchors: () =>
        listThreadAnchors(
          [...readThreads().values()].filter(({ place }) => isOnCard(place, card, sideBySide)),
        ),
      save: (picture) => {
        savePicture(card, picture);
      },
      screen: { height, width },
      theme: view.theme,
      url,
    };
  }

  const canPaint = isAvailable && hasSession;

  const jobs = cards.flatMap((card) => {
    const { state = 'none' } = shownPictures.get(card.name) ?? {};

    return canPaint && ['none', 'old'].includes(state) ? [toJob(card)] : [];
  });

  useEffect(() => {
    painter.show(jobs);
  }, [jobs]);

  useEffect(() => {
    const stopWatch = store.subscribe(({ transform }, { transform: before }) => {
      if (transform !== before) {
        painter.checkSoon();
      }
    });

    return (): void => {
      stopWatch();
      painter.show([]);
    };
  }, [store]);

  return new Set(
    isAvailable ? cards.flatMap((card) => (refusedIds.has(toJobId(card)) ? [] : [card.name])) : [],
  );
}
