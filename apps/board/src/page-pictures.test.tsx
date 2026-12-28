import type { PageMessage, PagePicture } from '@soba/bridge';

import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { Thread } from '#server/thread.ts';
import type { StoryPage } from '#test/render/story-page.ts';

import { BOARD, openRoom, sendMirrorFrame, sendToBoard } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { answerSignOut, watchApp } from '#test/render/mac-app.ts';
import { findCard, findFrame, renderBoard, SCREEN, toBoard } from '#test/render/render-board.tsx';
import { openStoryPage } from '#test/render/story-page.ts';
import { TEAMMATE, toTeammateMessage } from '#test/render/teammate.ts';
import {
  collectTextDrafts,
  findTextCover,
  INVITE,
  sendTextEdits,
  toTextEdit,
} from '#test/render/texts.ts';
import { toThread } from '#test/render/threads.ts';

import { pictures } from './pictures.ts';
import { room } from './room.ts';

type LoadEnd = Extract<PageMessage, { type: 'load-end' }>;

const LOAD_END: LoadEnd = {
  canTakePicture: true,
  error: null,
  hasMarks: true,
  pressError: null,
  type: 'load-end',
};

const openedFrames = new WeakSet<HTMLIFrameElement>();

async function openNewPage(state: string): Promise<StoryPage> {
  await waitFor(() => {
    expect(findFrame(state).src).not.toBe('');
  });

  const page = openStoryPage(findFrame(state));

  openedFrames.add(page.frame);

  return page;
}

async function startPage(state: string): Promise<StoryPage> {
  const page = await openNewPage(state);

  await page.send(LOAD_END);
  await page.send({ type: 'rest' });

  return page;
}

function findRequest({ received }: StoryPage): { id: string; size: string } | undefined {
  const request = received.findLast(({ type }) => type === 'take-picture');

  return request?.type === 'take-picture'
    ? { id: request.id, size: request.id.split(' ').at(-1) ?? '' }
    : undefined;
}

function countRequests({ received }: StoryPage): number {
  return received.filter(({ type }) => type === 'take-picture').length;
}

// No page draws itself or goes while another one loads.
async function endOtherLoads(): Promise<void> {
  const frames = [...document.querySelectorAll('iframe')].filter(
    (frame) => frame.src !== '' && !openedFrames.has(frame),
  );

  await Promise.all(
    frames.map(async (frame) => {
      openedFrames.add(frame);
      await openStoryPage(frame).send({ ...LOAD_END, canTakePicture: false });
    }),
  );
}

// The size of the last picture. Happy-dom reads no image, so the test says how large it is.
let sentSize = { height: 0, width: 0 };

// Answers the last request of the board with a picture, as the page would.
async function sendPicture(
  page: StoryPage,
  picture: Partial<PagePicture> | null = {},
): Promise<void> {
  await endOtherLoads();

  const request = await waitFor(() => {
    const found = findRequest(page);

    if (found === undefined) {
      throw new Error('The board asked for no picture.');
    }

    return found;
  });

  const [width = 0, height = 0] = request.size.split('x').map(Number);

  sentSize = { height, width };

  await page.send({
    id: request.id,
    picture: picture && {
      bytes: new Uint8Array([1]).buffer,
      messages: [],
      page: sentSize,
      points: [],
      type: 'image/jpeg',
      ...picture,
    },
    type: 'picture',
  });
}

// Answers the first request and the second chance with no picture.
async function refusePictures(page: StoryPage): Promise<void> {
  await sendPicture(page, null);

  await waitFor(() => {
    expect(countRequests(page)).toBe(2);
  });

  await sendPicture(page, null);
}

function findPicture(state: string): HTMLElement {
  const picture = findCard(state).querySelector('img');

  if (picture === null) {
    throw new Error(`The card of ${state} shows no picture.`);
  }

  return picture;
}

// The browser has the picture ready.
async function drawPicture(state: string, { height, width } = sentSize): Promise<void> {
  const picture = await waitFor(() => findPicture(state));

  Object.defineProperties(picture, {
    naturalHeight: { configurable: true, value: height },
    naturalWidth: { configurable: true, value: width },
  });

  fireEvent.load(picture);
}

async function showPicture(state: string, picture?: Partial<PagePicture>): Promise<StoryPage> {
  const page = await startPage(state);

  await sendPicture(page, picture);
  await drawPicture(state);

  return page;
}

afterEach(async () => {
  room.stopFollow();

  await act(async () => {
    await pictures.deleteAll();
  });
});

async function waitForUnload(state: string): Promise<void> {
  await waitFor(() => {
    expect(findFrame(state).src).toBe('');
  });
}

// The page of a state, and then its picture in its place.
async function replacePage(state: string, picture?: Partial<PagePicture>): Promise<StoryPage> {
  const page = await showPicture(state, picture);

  await waitForUnload(state);

  return page;
}

// The page got exactly one press, on its picture.
async function waitForPress({ received }: StoryPage): Promise<void> {
  await waitFor(() => {
    expect(received.filter(({ type }) => type === 'press')).toHaveLength(1);
  });
}

async function pressPicture(state: string): Promise<StoryPage> {
  await user.click(screen.getByRole('button', { name: `Use ${state}` }));

  const page = await startPage(state);

  await waitForPress(page);

  return page;
}

async function startPages([state, ...others]: readonly string[]): Promise<readonly StoryPage[]> {
  return state === undefined ? [] : [await startPage(state), ...(await startPages(others))];
}

async function sendPictures([page, ...others]: readonly StoryPage[]): Promise<void> {
  if (page !== undefined) {
    await sendPicture(page);
    await drawPicture(page.frame.title);
    await waitForUnload(page.frame.title);
    await sendPictures(others);
  }
}

// The board asks one page after the other, in the order of their loads.
async function replacePages(states: readonly string[]): Promise<void> {
  await sendPictures(await startPages(states));
}

describe('A page that gave its picture', () => {
  it('goes, and leaves the picture in its card', async () => {
    renderBoard();

    const page = await replacePage('Full');

    await waitFor(() => {
      expect(page.isClosed()).toBe(true);
    });

    expect(findPicture('Full')).toBeDefined();
    expect(findCard('Full').getAttribute('aria-busy')).toBe('false');
  });

  it('comes back for a press on its picture, and gets that press', async () => {
    renderBoard();
    await replacePage('Full');
    await user.keyboard('v');
    await user.click(screen.getByRole('button', { name: 'Use Full' }));

    expect(findCard('Full').getAttribute('aria-busy')).toBe('true');

    const page = await startPage('Full');

    await waitForPress(page);

    expect(document.activeElement).toBe(page.frame);
    expect(findCard('Full').getAttribute('aria-busy')).toBe('false');
  });

  it('gets a second chance for its picture, and no third one', async () => {
    renderBoard();

    const page = await startPage('Full');

    await refusePictures(page);
    await page.send({ type: 'rest' });

    expect(countRequests(page)).toBe(2);
    expect(findFrame('Full').src).not.toBe('');
  });

  it('keeps the canvas where it is while the person presses its picture', async () => {
    renderBoard();
    await replacePage('Full');
    await user.keyboard('v');

    await user.pointer({
      keys: '[MouseLeft>]',
      target: screen.getByRole('button', { name: 'Use Full' }),
    });

    expect(document.querySelector('[data-moving]')).toBeNull();
  });

  it('comes back once the pointer rests on its card, and gets no press', async () => {
    renderBoard();
    await replacePage('Full');
    await user.keyboard('v');
    await user.hover(screen.getByRole('button', { name: 'Use Full' }));

    const page = await startPage('Full');

    expect(page.received.filter(({ type }) => type === 'press')).toHaveLength(0);
  });

  it('comes back for a text that the person presses on its picture', async () => {
    collectTextDrafts();
    await openRoom();
    renderBoard();
    await replacePage('Full');
    await user.keyboard('t');
    await user.click(await findTextCover());

    const page = await startPage('Full');

    await waitFor(() => {
      expect(page.received.some(({ type }) => type === 'find-text')).toBe(true);
    });

    await page.send({ text: INVITE, type: 'text' });

    expect(await screen.findByRole('dialog', { name: 'Change the text' })).toBeDefined();
  });

  it('comes back when the person whom the board follows does something in it', async () => {
    await openRoom();
    renderBoard();
    await replacePage('Full');
    await sendToBoard(toTeammateMessage({}));

    act(() => {
      room.follow(TEAMMATE.id);
    });

    await sendMirrorFrame({
      canvas: SCREEN,
      card: 'Full',
      event: { data: { height: 1000, width: 1440 }, timestamp: 1, type: 4 },
      viewport: 'desktop',
    });

    const page = await startPage('Full');

    await waitFor(() => {
      expect(page.received.some(({ type }) => type === 'mirror')).toBe(true);
    });
  });

  it('comes back for a new text of the team, and only when it shows that text', async () => {
    await openRoom();
    renderBoard();

    const full = await startPage('Full');
    const empty = await startPage('Empty');

    await sendPicture(full, { messages: [{ catalog: INVITE.catalog, key: INVITE.key }] });
    await drawPicture('Full');
    await waitForUnload('Full');
    await sendPicture(empty);
    await drawPicture('Empty');
    await waitForUnload('Empty');
    await sendTextEdits([toTextEdit()]);

    const page = await startPage('Full');

    await sendPicture(page);
    await drawPicture('Full');
    await waitForUnload('Full');

    expect(findFrame('Empty').src).toBe('');
  });
});

describe('A card after a new build', () => {
  it('keeps its picture until the new page rests, and says that it waits', async () => {
    const { publish } = renderBoard({ boards: [] });

    await replacePage('Full');
    await publish();

    expect(findPicture('Full')).toBeDefined();
    expect(findCard('Full').getAttribute('aria-busy')).toBe('true');

    const page = await openNewPage('Full');

    await page.send(LOAD_END);

    expect(findCard('Full').getAttribute('aria-busy')).toBe('true');

    await page.send({ type: 'rest' });

    expect(findCard('Full').getAttribute('aria-busy')).toBe('false');
  });

  it('gets the picture of the new page', async () => {
    const { publish } = renderBoard({ boards: [] });

    await replacePage('Full');

    const before = findPicture('Full').getAttribute('src');

    await publish();
    await replacePage('Full');

    expect(findPicture('Full').getAttribute('src')).not.toBe(before);
    expect(findCard('Full').getAttribute('aria-busy')).toBe('false');
  });

  it('shows no old picture any more once the new page gave none', async () => {
    const { publish } = renderBoard({ boards: [] });

    await replacePage('Full');
    await publish();

    const page = await startPage('Full');

    await refusePictures(page);

    await waitFor(() => {
      expect(findCard('Full').querySelector('img')).toBeNull();
    });
  });
});

it('shows no picture any more after a sign-out', async () => {
  watchApp();
  await openRoom();
  renderBoard();
  await replacePage('Full');
  await user.click(await screen.findByRole('button', { name: /, you$/u }));
  await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
  await user.click(await screen.findByRole('button', { name: 'Sign out' }));

  await waitFor(() => {
    expect(findCard('Full').querySelector('img')).toBeNull();
  });

  answerSignOut(true);
});

it.each([
  ['that it cannot draw', null],
  ['of another size', { page: { height: 1, width: 1 } }],
])('keeps a page %s', async (_name, picture) => {
  renderBoard();

  const page = await startPage('Full');

  await sendPicture(page, picture);

  expect(findFrame('Full')).toBe(page.frame);
  expect(findCard('Full').querySelector('img')).toBeNull();
});

// A person can press, type and open a dialog in more pages than the board keeps.
it('gets the press on its picture also after three used pages, and only the oldest one goes', async () => {
  const names = ['Full', 'Empty', 'Error', 'Search'];

  renderBoard({ states: names.map((name) => ({ hasPresses: false, name })) });
  await replacePages(names);
  await user.keyboard('v');

  const oldest = await pressPicture('Full');

  await pressPicture('Empty');
  await pressPicture('Error');
  await pressPicture('Search');
  await waitForUnload('Full');

  await waitFor(() => {
    expect(oldest.isClosed()).toBe(true);
  });

  expect(findFrame('Empty').src).not.toBe('');
  expect(findFrame('Error').src).not.toBe('');
});

it('asks a page that the person uses for no other picture after a new text', async () => {
  await openRoom();
  renderBoard();
  await user.keyboard('v');

  const page = await startPage('Full');

  await sendPicture(page, { messages: [{ catalog: INVITE.catalog, key: INVITE.key }] });

  act(() => {
    page.frame.focus();
  });

  await page.send({ type: 'input' });
  await drawPicture('Full');
  await sendTextEdits([toTextEdit()]);

  expect(countRequests(page)).toBe(1);
  expect(findFrame('Full')).toBe(page.frame);
});

it('keeps an answer from before a new text out of the card', async () => {
  const messages = [{ catalog: INVITE.catalog, key: INVITE.key }];

  await openRoom();
  renderBoard();

  const page = await startPage('Full');

  await endOtherLoads();

  await waitFor(() => {
    expect(countRequests(page)).toBe(1);
  });

  await sendTextEdits([toTextEdit()]);
  await sendPicture(page, { messages });

  expect(findCard('Full').querySelector('img')).toBeNull();

  await waitFor(() => {
    expect(countRequests(page)).toBe(2);
  });

  await sendPicture(page, { messages });

  expect(findPicture('Full')).toBeDefined();
});

describe('A picture that is not what the page says', () => {
  it.each([
    [
      'the browser cannot show it',
      async (): Promise<void> => {
        fireEvent.error(await waitFor(() => findPicture('Full')));
      },
    ],
    [
      'it has another size',
      async (): Promise<void> => {
        await drawPicture('Full', { height: 1, width: 1 });
      },
    ],
  ])('leaves the page live after two tries when %s', async (_name, showBroken) => {
    renderBoard();

    const page = await startPage('Full');
    const other = await startPage('Empty');

    await sendPicture(page);
    await showBroken();
    await sendPictures([other]);

    await waitFor(() => {
      expect(countRequests(page)).toBe(2);
    });

    await sendPicture(page);
    await showBroken();
    await page.send({ type: 'rest' });

    expect(countRequests(page)).toBe(2);
    expect(findCard('Full').querySelector('img')).toBeNull();
    expect(findFrame('Full')).toBe(page.frame);
  });
});

function readCardHeight(): number {
  const card = findCard('Full').closest<HTMLElement>('.react-flow__node');

  return Number(card?.style.height.replace('px', ''));
}

describe('The full height of a page with a picture', () => {
  const DESKTOP = { height: 1000, width: 1440 };
  const HIDDEN_HEIGHT = 700;

  it('comes from the page, and stays with the new picture at the next visit', async () => {
    renderBoard();
    await replacePages(['Full', 'Empty']);

    const screenHeight = readCardHeight();

    await user.click(screen.getByRole('button', { name: 'Full height' }));

    const page = await openNewPage('Full');

    await page.send({ hiddenHeight: HIDDEN_HEIGHT, page: DESKTOP, type: 'page-height' });
    await page.send(LOAD_END);

    await waitFor(() => {
      expect(readCardHeight()).toBe(screenHeight + HIDDEN_HEIGHT);
    });

    await sendPicture(page);
    await drawPicture('Full');
    await waitForUnload('Full');
    cleanup();
    renderBoard();

    await waitFor(() => {
      expect(readCardHeight()).toBe(screenHeight + HIDDEN_HEIGHT);
    });

    expect(findFrame('Full').src).toBe('');
  });
});

describe('A comment on a picture', () => {
  const ON_BUTTON: Thread['anchor'] = JSON.stringify({
    element: { offset: { x: 0.5, y: 0.5 }, row: null, selector: 'main > button', tag: 'button' },
    page: { height: 1000, width: 1440 },
  });

  const NAME = '7';
  const COMMENT = /^Comment by Bob/u;

  function toPoints(isSeen: boolean): PagePicture['points'] {
    return [{ at: { isSeen, point: { x: 200, y: 500 } }, name: NAME }];
  }

  // The page of another size can hide the element, and its pin with it. So can a page that the person scrolled.
  it('stands where the picture of this size has its element, and not where the last page had it', async () => {
    await openRoom([toThread({ anchor: ON_BUTTON, id: Number(NAME) })]);
    renderBoard();
    await user.keyboard('h');
    await user.click(screen.getByRole('button', { name: 'Phone' }));
    await replacePage('Full', { points: toPoints(true) });
    await user.click(screen.getByRole('button', { name: 'Desktop' }));

    const page = await startPage('Full');

    await page.send({ points: toPoints(false), type: 'anchor-points' });

    expect(screen.queryByRole('button', { name: COMMENT })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Phone' }));

    expect(await screen.findByRole('button', { name: COMMENT })).toBeDefined();
  });

  it('says also at the next visit that its element is gone', async () => {
    await openRoom([toThread({ anchor: ON_BUTTON, id: Number(NAME) })]);
    renderBoard();
    await replacePage('Full', { points: [{ at: null, name: NAME }] });
    cleanup();
    renderBoard();
    await user.keyboard('h');
    await user.click(await screen.findByRole('button', { name: COMMENT }));

    expect(await screen.findByText(/is not on the page now/u)).toBeDefined();
  });
});

it('gives the page of another project a picture of its own', async () => {
  renderBoard({ boards: [toBoard(BOARD)] });
  await replacePage('Full');
  cleanup();
  renderBoard({ boards: [toBoard(`shop:${BOARD}`)] });
  await openNewPage('Full');

  expect(findCard('Full').querySelector('img')).toBeNull();
});
