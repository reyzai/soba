import type { BoardMessage, PageMessage } from '@soba/bridge';

import { PAGE_OPENED } from '@soba/bridge';
import { act } from '@testing-library/react';

import { PAGES_ORIGIN } from '#src/screens.ts';

import { waitForNextTask } from './next-task.ts';

// The page of a story, as the board sees it: a frame with the other end of its channel.
export interface StoryPage {
  readonly frame: HTMLIFrameElement;
  readonly received: readonly BoardMessage[];
  readonly send: (message: PageMessage) => Promise<void>;
}

// Opens the channel of a page, as the script of `@soba/bridge` does in a browser.
export function openStoryPage(frame: HTMLIFrameElement): StoryPage {
  const { port1: port, port2: boardPort } = new MessageChannel();
  const received: BoardMessage[] = [];

  port.addEventListener('message', ({ data }: MessageEvent<BoardMessage>) => {
    received.push(data);
  });

  port.start();

  globalThis.dispatchEvent(
    Object.assign(new Event('message'), {
      data: PAGE_OPENED,
      origin: PAGES_ORIGIN,
      ports: [boardPort],
      source: frame.contentWindow,
    }),
  );

  return {
    frame,
    received,
    send: async (message): Promise<void> => {
      await act(async () => {
        port.postMessage(message);
        await waitForNextTask();
      });
    },
  };
}
