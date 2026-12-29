import type { PageMessage, PagePicture } from '@soba/bridge';

import type { MeasuredHeight } from './page-height.ts';
import type { PageMessageEvent } from './page-messages.ts';
import type { PaintRequest } from './painter-messages.ts';

import { measureHeight } from './page-height.ts';
import { sendToPage } from './page-messages.ts';
import { PAGE_SANDBOX } from './page-sandbox.ts';
import { LONG_PAGE_HEIGHT } from './screen-size.ts';

const LONGEST_PAINT_MS = 30_000;

// A page can grow while it draws itself, and its picture then has the size of before.
const MOST_ASKS = 3;

type LoadEnd = Extract<PageMessage, { type: 'load-end' }>;

function createFrame({ screen, theme, url }: PaintRequest): HTMLIFrameElement {
  const frame = document.createElement('iframe');

  frame.setAttribute('sandbox', PAGE_SANDBOX);
  frame.style.border = '0';
  frame.style.colorScheme = theme;
  frame.style.height = `${screen.height}px`;
  frame.style.left = '0';
  frame.style.position = 'fixed';
  frame.style.top = '0';
  frame.style.width = `${screen.width}px`;
  frame.src = url;

  return frame;
}

// Loads one page at its own size, and asks it for its picture.
class PagePainting {
  #asksLeft = MOST_ASKS;
  readonly #frame: HTMLIFrameElement;
  #height: MeasuredHeight | undefined;
  readonly #request: PaintRequest;
  readonly #result = Promise.withResolvers<PagePicture | null>();

  public constructor(request: PaintRequest) {
    this.#frame = createFrame(request);
    this.#request = request;
  }

  public async start(): Promise<PagePicture | null> {
    const untilEnd = new AbortController();

    this.#frame.addEventListener('page-message', this.#takeMessage, { signal: untilEnd.signal });
    document.body.append(this.#frame);

    const timer = setTimeout(() => {
      this.#result.resolve(null);
    }, LONGEST_PAINT_MS);

    try {
      return await this.#result.promise;
    } finally {
      clearTimeout(timer);
      untilEnd.abort();
    }
  }

  readonly #takeMessage = ({ message }: PageMessageEvent): void => {
    if (message.type === 'page-height') {
      this.#height = measureHeight(this.#height, this.#request.screen, message);
      this.#fitFrame();
    } else if (message.type === 'load-end') {
      this.#endStory(message);
    } else if (message.type === 'picture' && message.id === this.#request.id) {
      this.#takePicture(message.picture);
    }
  };

  get #pageHeight(): number {
    const { isFullHeight, screen } = this.#request;

    return isFullHeight ? Math.max(screen.height, this.#height?.height ?? 0) : screen.height;
  }

  #fitFrame(): void {
    this.#frame.style.height = `${this.#pageHeight}px`;
  }

  #endStory({ canTakePicture, error, pressError }: LoadEnd): void {
    if (!canTakePicture || error !== null || pressError !== null) {
      this.#result.resolve(null);

      return;
    }

    // Only a page of an older Storybook tells no height.
    this.#height ??= { growthCount: 0, height: LONG_PAGE_HEIGHT };
    this.#fitFrame();
    sendToPage(this.#frame, { edits: this.#request.edits, type: 'edits' });
    this.#ask();
  }

  #ask(): void {
    const { anchors, id } = this.#request;

    this.#asksLeft -= 1;
    sendToPage(this.#frame, { anchors: [...anchors], id, type: 'take-picture' });
  }

  #takePicture(picture: PagePicture | null): void {
    if (picture === null || picture.page.height === this.#pageHeight) {
      this.#result.resolve(picture);
    } else if (this.#asksLeft > 0) {
      this.#ask();
    } else {
      this.#result.resolve(null);
    }
  }
}

// The page stays in the document after its picture. Null for a page that no picture shows as it is.
export async function drawPage(request: PaintRequest): Promise<PagePicture | null> {
  return new PagePainting(request).start();
}
