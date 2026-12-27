import type { Dimensions } from '@xyflow/react';

import { startTransition, useEffect } from 'react';

import type { CanvasCard } from './canvas.ts';
import type { PictureState } from './load-states.ts';
import type { PageEdits } from './page-edits.ts';
import type { Picture } from './pictures.ts';

import { useBoard } from './board-context.ts';
import { useExternalStore } from './external-store.ts';
import { isSameMessage, toPageEdits } from './page-edits.ts';
import { pictures } from './pictures.ts';
import { useRoom } from './room.ts';
import { useMyPersonId } from './use-my-person-id.ts';

export interface ShownPicture {
  // Undefined without a picture. A picture that is no longer right stays until the page has a new one.
  readonly image: Blob | undefined;
  readonly key: string;
  readonly state: PictureState;
}

interface CardPicturesOptions {
  readonly build: number;
  readonly cards: readonly CanvasCard[];
  readonly readPageSize: (card: CanvasCard) => Dimensions;
}

function toSizeName({ height, width }: Dimensions): string {
  return `${String(width)}x${String(height)}`;
}

// The address of a page on a server names its version, and a version never changes. The pages of this computer
// change with each build.
export function toPictureKey(
  { url }: Pick<CanvasCard, 'url'>,
  size: Dimensions,
  localBuild: number | null,
): string {
  const build = localBuild === null ? '' : ` build ${String(localBuild)}`;

  return `${url}${build} ${toSizeName(size)}`;
}

export function hasPictureSize(key: string, page: Dimensions): boolean {
  return key.endsWith(` ${toSizeName(page)}`);
}

// The new texts that a page with these messages shows.
export function toEditsText(messages: Picture['messages'], edits: PageEdits): string {
  return JSON.stringify(
    edits.filter((edit) => messages.some((message) => isSameMessage(message, edit))),
  );
}

function findState(picture: Picture | 'none' | undefined, edits: PageEdits): PictureState {
  if (picture === undefined) {
    return 'reading';
  }

  if (picture === 'none' || picture.editsText !== toEditsText(picture.messages, edits)) {
    return 'none';
  }

  return picture.isDrawn ? 'shown' : 'reading';
}

// The picture of each page, by the name of its card.
export function useCardPictures(options: CardPicturesOptions): ReadonlyMap<string, ShownPicture> {
  const { build, cards, readPageSize } = options;
  const { name: board } = useBoard();
  const personId = useMyPersonId();
  const known = useExternalStore(pictures, (state) => state);
  const saved = useRoom(({ textEdits }) => textEdits);
  const localBuild = board === undefined ? build : null;

  const locales = new Set(cards.map(({ view }) => view.locale));
  const edits = new Map([...locales].map((locale) => [locale, toPageEdits(saved, locale)]));

  const cardPictures = new Map(
    cards.map((card): [string, ShownPicture] => {
      const key = toPictureKey(card, readPageSize(card), localBuild);
      const picture = known.get(key);

      // A page of the version before shows its own texts.
      const cardEdits = card.isBaseline ? [] : (edits.get(card.view.locale) ?? []);

      return [
        card.name,
        {
          key,
          image: picture === undefined || picture === 'none' ? undefined : picture.image,
          state: findState(picture, cardEdits),
        },
      ];
    }),
  );

  const keys = [...cardPictures.values()].map(({ key }) => key);

  useEffect(() => {
    pictures.setPerson(personId);
  }, [personId]);

  useEffect(() => {
    startTransition(async () => {
      await pictures.show(keys);
    });
  }, [keys]);

  return cardPictures;
}
