import type { SeenPage } from '#server/page-uses.ts';

import { MAX_PAGES } from '#server/page-uses.ts';

import { PAGE_USES_PATH } from './change-scope.ts';
import { PAGES_ORIGIN } from './screens.ts';

// The pages of one look at the canvas go together.
const SEND_DELAY_MS = 2000;

const PAGE_PATH =
  /^(?:\/boards\/(?<board>[^/]+)\/versions\/(?<version>[\da-f]{64}))?\/(?<name>[^/]+)\/iframe\.html$/u;

interface Destination {
  readonly build: string;
  readonly id: string;
  // Where the server of the page takes its use.
  readonly path: string;
}

// Takes the address that the board gave to the frame, because a page can tell anything.
function findDestination(address: string): Destination | undefined {
  const { origin, pathname, searchParams } = new URL(address, location.origin);
  const { board, name = '', version } = PAGE_PATH.exec(pathname)?.groups ?? {};
  const story = searchParams.get('id');

  if (origin !== PAGES_ORIGIN || name === '' || story === null) {
    return undefined;
  }

  const [prefix = ''] = name.split('~', 1);

  return {
    build: version ?? name,
    id: `${prefix}/${story}`,
    path: board === undefined ? PAGE_USES_PATH : `/api/boards/${board}/page-uses`,
  };
}

async function sendPages(path: string, pages: readonly SeenPage[]): Promise<void> {
  try {
    await fetch(path, {
      body: JSON.stringify({ pages }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    });
  } catch {
    // The next look at the page tells the same again.
  }
}

// Tells the server which code each page ran and what it looked like. The board loads the pages anyway, so a comparison
// of two versions needs no browser of its own.
export function watchPageUses(): void {
  const waiting = new Map<string, SeenPage[]>();
  let lastSend: Promise<void> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | null = null;

  async function sendWaiting(previous: Promise<void>): Promise<void> {
    await previous;

    const parts = [...waiting].flatMap(([path, pages]) =>
      Array.from({ length: Math.ceil(pages.length / MAX_PAGES) }, (_page, part) => ({
        pages: pages.slice(part * MAX_PAGES, (part + 1) * MAX_PAGES),
        path,
      })),
    );

    waiting.clear();
    timer = null;

    await Promise.all(parts.map(async ({ pages, path }) => sendPages(path, pages)));
  }

  globalThis.addEventListener('page-message', ({ frame, message }) => {
    const destination = message.type === 'page-use' ? findDestination(frame.src) : undefined;

    if (message.type === 'page-use' && destination !== undefined) {
      const { path, ...page } = destination;

      waiting.set(path, [...(waiting.get(path) ?? []), { ...message.use, ...page }]);

      timer ??= setTimeout(() => {
        lastSend = sendWaiting(lastSend);
      }, SEND_DELAY_MS);
    }
  });
}
