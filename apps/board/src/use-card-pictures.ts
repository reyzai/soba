import type { AnchorPoint } from '@soba/bridge';
import type { Dimensions } from '@xyflow/react';

import { startTransition, useEffect, useState } from 'react';

import type { CanvasCard } from './canvas.ts';
import type { PictureState } from './load-states.ts';
import type { PageEdits } from './page-edits.ts';
import type { Picture } from './pictures.ts';

import { useBoard } from './board-context.ts';
import { useExternalStore } from './external-store.ts';
import { isSameMessage, toPageEdits } from './page-edits.ts';
import { toPageId, toPictureKey } from './picture-key.ts';
import { pictures } from './pictures.ts';
import { findMe } from './room-state.ts';
import { useRoom } from './room.ts';

export interface ShownPicture {
  // What a right picture shows, with the new texts of the team in the language of the card.
  readonly drawKey: string;
  // Undefined without a picture. An old one stays until the page has a new one.
  readonly image: Blob | undefined;
  // The page in one version, at one size.
  readonly key: string;
  // The same for each version of the page, so a new picture takes the place of the old one.
  readonly pageId: string;
  // Where the elements of the comments are in it.
  readonly points: readonly AnchorPoint[] | undefined;
  readonly state: PictureState;
}

interface CardPicturesOptions {
  readonly build: number;
  readonly cards: readonly CanvasCard[];
  readonly readPageSize: (card: CanvasCard) => Dimensions;
}

// The new texts that a page with these messages shows.
export function toEditsText(messages: Picture['messages'], edits: PageEdits): string {
  return JSON.stringify(
    edits.filter((edit) => messages.some((message) => isSameMessage(message, edit))),
  );
}

function findState(
  picture: Picture | 'none' | undefined,
  key: string,
  edits: PageEdits,
): PictureState {
  if (picture === undefined) {
    return 'reading';
  }

  if (picture === 'none') {
    return 'none';
  }

  if (picture.key !== key || picture.editsText !== toEditsText(picture.messages, edits)) {
    return 'old';
  }

  return picture.isDrawn ? 'shown' : 'reading';
}

// The board that was open before this one.
function useEarlierBoard(board: string | undefined): string | undefined {
  const [boards, setBoards] = useState<{ earlier?: string | undefined; open: string | undefined }>({
    open: board,
  });

  if (boards.open !== board) {
    setBoards({ earlier: boards.open, open: board });
  }

  return boards.earlier;
}

// The picture of each page, by the name of its card.
export function useCardPictures(options: CardPicturesOptions): ReadonlyMap<string, ShownPicture> {
  const { build, cards, readPageSize } = options;
  const { name: board } = useBoard();
  const earlierBoard = useEarlierBoard(board);
  const personId = useRoom((state) => findMe(state)?.personId);
  const known = useExternalStore(pictures, (state) => state);
  const saved = useRoom(({ textEdits }) => textEdits);
  const localBuild = board === undefined ? build : null;

  const locales = new Set(cards.map(({ view }) => view.locale));

  const edits = new Map(
    [...locales].map((locale) => {
      const pageEdits = toPageEdits(saved, locale);

      return [locale, { pageEdits, text: JSON.stringify(pageEdits) }];
    }),
  );

  const cardPictures = new Map(
    cards.map((card): [string, ShownPicture] => {
      const key = toPictureKey(card, readPageSize(card), localBuild);
      const pageId = toPageId(card, board);
      const picture = known.get(pageId);
      const shown = picture === 'none' ? undefined : picture;
      // A page of the version before shows its own texts.
      const cardEdits = card.isBaseline ? undefined : edits.get(card.view.locale);
      const state = findState(picture, key, cardEdits?.pageEdits ?? []);

      // The same page of the board before stays until this one is here, so no card is empty in between.
      const earlier =
        shown === undefined && earlierBoard !== undefined
          ? known.get(toPageId(card, earlierBoard))
          : undefined;

      const standIn = earlier === 'none' ? undefined : earlier?.image;

      return [
        card.name,
        {
          drawKey: `${key} ${cardEdits?.text ?? ''}`,
          image: shown?.image ?? standIn,
          key,
          pageId,
          points: shown?.points,
          state: standIn !== undefined && state === 'none' ? 'old' : state,
        },
      ];
    }),
  );

  const pageIds = [...cardPictures.values()].map(({ pageId }) => pageId);

  useEffect(() => {
    pictures.setPerson(personId);
  }, [personId]);

  useEffect(() => {
    startTransition(async () => {
      await pictures.show(pageIds);
    });
  }, [pageIds]);

  return cardPictures;
}
