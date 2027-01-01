import type { MarkedTexts } from './marked-texts.ts';
import type { BoardMessage, PageMessage } from './messages.ts';
import type { PageAnchors } from './page-anchors.ts';
import type { PageMirror } from './page-mirror.ts';

import { readPageUse } from './read-page-use.ts';
import { takePicture } from './take-picture.ts';

type PictureRequest = Pick<Extract<BoardMessage, { type: 'take-picture' }>, 'anchors' | 'id'>;

export interface PictureSource {
  readonly anchors: PageAnchors;
  // The person pressed, typed or scrolled in the page.
  readonly isUsed: () => boolean;
  readonly markedTexts: MarkedTexts;
  readonly mirror: PageMirror;
  readonly sendMessage: (message: PageMessage) => void;
}

function isStory({ isUsed, mirror }: Pick<PictureSource, 'isUsed' | 'mirror'>): boolean {
  return !isUsed() && !mirror.isShown;
}

// Tells the board which code the page ran, for the comparison of two versions. A page that does not rest looks
// different at each moment.
export async function sendPageUse(source: PictureSource, isAtRest: boolean): Promise<void> {
  if (isStory(source)) {
    const use = await readPageUse(isAtRest && !source.markedTexts.hasEdits);

    source.sendMessage({ type: 'page-use', use });
  }
}

// Answers the board with a picture of the story. A page that its person used, or that shows the page of another
// person, no longer shows the story, so it gives none.
export async function sendPicture(
  { anchors, id }: PictureRequest,
  source: PictureSource,
): Promise<void> {
  const { markedTexts, sendMessage } = source;
  const drawn = isStory(source) ? await takePicture() : null;

  await sendPageUse(source, drawn !== null);

  const messages = [...markedTexts.listAddresses()];
  const points = source.anchors.findPoints(anchors);

  sendMessage({
    id,
    picture: drawn !== null && isStory(source) ? { ...drawn, messages, points } : null,
    type: 'picture',
  });
}
