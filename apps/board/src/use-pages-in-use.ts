import { useReactFlow } from '@xyflow/react';

import type { Canvas } from './canvas.ts';
import type { ParticipantPlace } from './participant-place.ts';
import type { Slides } from './use-slides.ts';

import { hasOpenComment, hasUnsentComment } from './commented-pages.ts';
import { toMirrorKey } from './mirror-frame.ts';
import { useOpenComment } from './open-comment.ts';
import { readOpenText } from './open-text.ts';
import { listPickedCards, toCanvasName } from './place.ts';
import { listFollowPartners } from './room-state.ts';
import { room, useRoom } from './room.ts';
import { usePartnerArea } from './use-partner-area.ts';

export interface PagesInUse {
  readonly commentedCard: string | undefined;
  // The window of a partner in the same follow can show more of the canvas than this one.
  readonly isInPartnerView: (name: string) => boolean;
  // The pages of the followed person that this board has the changes of.
  readonly mirroredPages: ReadonlySet<string>;
  // The page has an unsent comment or the text in the editor, fills the window of a partner, shows what a followed
  // person did in it, or is the slide before or after.
  readonly isInUse: (name: string) => boolean;
  // The card to show in the full view, the picked one, and those with the open comment.
  readonly readPriorityNames: () => readonly string[];
}

interface UsedCanvas {
  readonly canvas: Canvas;
  readonly slides: Slides;
  // The name of the size.
  readonly viewport: string;
}

export function usePagesInUse({ canvas, slides, viewport }: UsedCanvas): PagesInUse {
  const { cards, name: canvasName } = canvas;
  const { isNodeIntersecting } = useReactFlow();
  const toOwnArea = usePartnerArea();

  const mirroredPages = useRoom((state) => state.mirroredPages);
  const commentedCard = useOpenComment(() => cards.find((card) => hasOpenComment(card))?.name);

  function listPartnerPlaces(): readonly ParticipantPlace[] {
    return listFollowPartners(room.state).flatMap(({ place }) =>
      place !== null && toCanvasName(place) === canvasName && place.view.viewport.name === viewport
        ? [place]
        : [],
    );
  }

  return {
    commentedCard,
    isInPartnerView: (name) =>
      listPartnerPlaces().some((place) => isNodeIntersecting({ id: name }, toOwnArea(place))),
    mirroredPages,
    isInUse: (name) =>
      mirroredPages.has(toMirrorKey({ canvas: canvasName, card: name, viewport })) ||
      slides.isNextToRequested(name) ||
      readOpenText()?.card === name ||
      cards.some((card) => card.name === name && hasUnsentComment(card)) ||
      listPartnerPlaces().some(({ fullViewCard }) => fullViewCard === name),
    readPriorityNames: () => {
      const picked = new Set(listPickedCards());

      return cards.flatMap((card) =>
        card.name === slides.requestedCard || picked.has(card.name) || hasOpenComment(card)
          ? [card.name]
          : [],
      );
    },
  };
}
