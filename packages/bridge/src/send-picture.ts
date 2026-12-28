import type { MarkedTexts } from './marked-texts.ts';
import type { BoardMessage, PageMessage } from './messages.ts';
import type { PageAnchors } from './page-anchors.ts';
import type { PageMirror } from './page-mirror.ts';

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

// Answers the board with a picture of the story. A page that its person used, or that shows the page of another
// person, no longer shows the story, so it gives none.
export async function sendPicture(
  { anchors, id }: PictureRequest,
  source: PictureSource,
): Promise<void> {
  const { isUsed, markedTexts, mirror, sendMessage } = source;

  function isStory(): boolean {
    return !isUsed() && !mirror.isShown;
  }

  const drawn = isStory() ? await takePicture() : null;
  const messages = [...markedTexts.listAddresses()];
  const points = source.anchors.findPoints(anchors);

  sendMessage({
    id,
    picture: drawn !== null && isStory() ? { ...drawn, messages, points } : null,
    type: 'picture',
  });
}
