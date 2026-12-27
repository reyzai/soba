import type { MarkedTexts } from './marked-texts.ts';
import type { PageMessage } from './messages.ts';
import type { PageMirror } from './page-mirror.ts';

import { takePicture } from './take-picture.ts';

export interface PictureSource {
  // The person pressed, typed or scrolled in the page.
  readonly isUsed: () => boolean;
  readonly markedTexts: MarkedTexts;
  readonly mirror: PageMirror;
  readonly sendMessage: (message: PageMessage) => void;
}

// Answers the board with a picture of the story. A page that its person used, or that shows the page of another
// person, no longer shows the story, so it gives none.
export async function sendPicture(id: string, source: PictureSource): Promise<void> {
  const { isUsed, markedTexts, mirror, sendMessage } = source;

  function isStory(): boolean {
    return !isUsed() && !mirror.isShown;
  }

  const drawn = isStory() ? await takePicture() : null;
  const messages = [...markedTexts.listAddresses()];

  sendMessage({
    id,
    picture: drawn !== null && isStory() ? { ...drawn, messages } : null,
    type: 'picture',
  });
}
