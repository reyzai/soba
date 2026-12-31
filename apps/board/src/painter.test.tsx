import type { PagePicture } from '@soba/bridge';

import { screen as board, waitFor } from '@testing-library/react';
import { expect, it, onTestFinished, vi } from 'vitest';

import { openRoom } from '#test/render/board-server.ts';
import { readFullViewCard } from '#test/render/browser-screen.ts';
import { user } from '#test/render/commands.ts';
import { watchApp } from '#test/render/mac-app.ts';
import { findCard, findFrame, loadPage, renderBoard } from '#test/render/render-board.tsx';

import type { PainterMessage, PaintMessage, PaintRequest } from './painter-messages.ts';

import { PAINTER_CHANNEL } from './painter-messages.ts';

const LONG_SILENCE_MS = 50_000;

type AppCalls = ReturnType<typeof watchApp>;

interface PainterPage {
  readonly requests: readonly PaintRequest[];
  readonly send: (message: PainterMessage) => void;
}

// The other end of the channel, as the page of the painter has it.
function openPainterPage(): PainterPage {
  const port = new BroadcastChannel(PAINTER_CHANNEL);
  const requests: PaintRequest[] = [];

  port.addEventListener('message', ({ data }: MessageEvent<PaintMessage>) => {
    requests.push(...data.requests);
  });

  onTestFinished(() => {
    port.close();
    // The next test begins without a painter, as a new window does.
    globalThis.dispatchEvent(new Event('pagehide'));
  });

  return {
    requests,
    send: (message) => {
      port.postMessage(message);
    },
  };
}

function toPicture({ screen }: PaintRequest): PagePicture {
  return {
    bytes: new Uint8Array([1]).buffer,
    messages: [],
    page: screen,
    points: [],
    type: 'image/jpeg',
  };
}

function listPainterCalls(calls: AppCalls): readonly boolean[] {
  return calls.flatMap((call) => (call.command === 'change_painter' ? [call.isOpen] : []));
}

async function waitForPainter(calls: AppCalls): Promise<void> {
  await waitFor(() => {
    expect(listPainterCalls(calls).at(-1)).toBe(true);
  });
}

async function openPaintedBoard(states = ['Full', 'Empty']): Promise<PainterPage> {
  const calls = watchApp({ hasPainter: true });
  const page = openPainterPage();

  await openRoom();
  renderBoard({ states: states.map((name) => ({ hasPresses: false, name })) });
  await waitForPainter(calls);

  return page;
}

async function waitForRequests({ requests }: PainterPage, count: number): Promise<void> {
  await waitFor(() => {
    expect(requests).toHaveLength(count);
  });
}

function refuseLastPage({ requests, send }: PainterPage): void {
  send({ id: requests.at(-1)?.id ?? '', picture: null, type: 'painted' });
  send({ type: 'ready' });
}

// The painter answers its first requests with a picture each.
async function sendPictures(page: PainterPage, count: number): Promise<void> {
  page.send({ type: 'ready' });
  await waitForRequests(page, count);

  for (const request of page.requests) {
    page.send({ id: request.id, picture: toPicture(request), type: 'painted' });
  }
}

it('shows the pictures of the painter, and loads no page for them', async () => {
  const page = await openPaintedBoard();

  await sendPictures(page, 2);

  await waitFor(() => {
    expect(findCard('Full').querySelector('img')).not.toBeNull();
    expect(findCard('Empty').querySelector('img')).not.toBeNull();
  });

  expect(findFrame('Full').src).toBe('');
  expect(findFrame('Empty').src).toBe('');
});

// Opens the full view of a state that has only a picture.
async function openPictureInFullView(state: string): Promise<void> {
  const page = await openPaintedBoard([state]);

  await sendPictures(page, 1);

  await waitFor(() => {
    expect(findCard(state).querySelector('img')).not.toBeNull();
  });

  await user.click(board.getByRole('button', { name: `Show ${state} in full view` }));

  await waitFor(() => {
    expect(readFullViewCard()).toBe(state);
  });
}

it('fills the window with the picture at once, and tells that the live page loads', async () => {
  await openPictureInFullView('Cabin');

  expect(board.getByText('Loading the live page')).toBeTruthy();

  const { received } = await loadPage('Cabin');

  await waitFor(() => {
    expect(board.queryByText('Loading the live page')).toBeNull();
  });

  expect(readFullViewCard()).toBe('Cabin');
  expect(received.findLast(({ type }) => type === 'mode')).toMatchObject({ mode: 'full-screen' });
});

it('leaves the full view while the live page still loads', async () => {
  await openPictureInFullView('Ticket');

  await waitFor(() => {
    expect(findFrame('Ticket').src).not.toBe('');
  });

  await user.keyboard('{Escape}');

  await waitFor(() => {
    expect(readFullViewCard()).toBeUndefined();
  });

  await loadPage('Ticket');

  expect(readFullViewCard()).toBeUndefined();
  expect(findFrame('Ticket').closest('[popover]')).toBeNull();
});

it('shows the page itself once the painter gave no picture of it two times', async () => {
  const page = await openPaintedBoard(['Film']);

  page.send({ type: 'ready' });

  await waitForRequests(page, 1);
  refuseLastPage(page);
  await waitForRequests(page, 2);
  refuseLastPage(page);

  await loadPage('Film');

  expect(page.requests).toHaveLength(2);
});

// Its web view keeps its memory until the app ends it.
it('ends the painter when the canvas has every picture', async () => {
  const calls = watchApp({ hasPainter: true });
  const page = openPainterPage();

  await openRoom();
  renderBoard({ states: [{ hasPresses: false, name: 'Report' }] });
  await waitForPainter(calls);
  await sendPictures(page, 1);

  page.send({ type: 'ready' });

  await waitFor(() => {
    expect(listPainterCalls(calls)).toStrictEqual([true, false]);
  });
});

it('shows the pages as in a browser when no painter answers', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });

  onTestFinished(() => {
    vi.useRealTimers();
  });

  const calls = watchApp({ hasPainter: true });

  openPainterPage();
  await openRoom();
  renderBoard({ states: [{ hasPresses: false, name: 'Quiet' }] });
  await waitForPainter(calls);
  vi.advanceTimersByTime(LONG_SILENCE_MS);
  vi.advanceTimersByTime(LONG_SILENCE_MS);

  await loadPage('Quiet');

  expect(listPainterCalls(calls)).toStrictEqual([true, false, true, false]);
});
