import { TaskQueue } from '@soba/bridge';

import type { PainterMessage, PaintMessage, PaintRequest } from './painter-messages.ts';

import { closePage, connectPages } from './page-messages.ts';
import { watchPageUses } from './page-uses.ts';
import { drawPage } from './paint-page.ts';
import { PAINTER_CHANNEL } from './painter-messages.ts';

// The page of the painter, in a web view of its own behind the board. It draws the pages that the board asks for.
export function startPainter(): void {
  const batches = new TaskQueue();
  const port = new BroadcastChannel(PAINTER_CHANNEL);

  function sendToBoard(message: PainterMessage): void {
    port.postMessage(message);
  }

  // Until the mock of a new page runs, the service worker can ask another page for its answers. So the pages go
  // together, once none of them loads.
  async function drawPages(requests: readonly PaintRequest[]): Promise<void> {
    await Promise.all(
      requests.map(async (request) => {
        const picture = await drawPage(request);

        sendToBoard({ id: request.id, picture, type: 'painted' });
      }),
    );

    for (const frame of document.querySelectorAll('iframe')) {
      closePage(frame);
      frame.remove();
    }

    sendToBoard({ type: 'ready' });
  }

  port.addEventListener('message', ({ data }: MessageEvent<PaintMessage>) => {
    batches.add(async () => drawPages(data.requests));
  });

  connectPages();
  watchPageUses();
  sendToBoard({ type: 'ready' });
}
