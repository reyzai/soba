// @vitest-environment happy-dom
import type { PagePicture } from '@soba/bridge';

import { waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, expect, it } from 'vitest';

import { openStoryPage } from '#test/render/story-page.ts';

import type { PainterMessage, PaintMessage, PaintRequest } from './painter-messages.ts';

import { PAINTER_CHANNEL } from './painter-messages.ts';
import { startPainter } from './start-painter.ts';

const SCREEN = { height: 900, width: 1440 };
const CONTENT_HEIGHT = 2100;

const LOAD_END = {
  canTakePicture: true,
  error: null,
  hasMarks: false,
  pressError: null,
  type: 'load-end',
} as const;

const port = new BroadcastChannel(PAINTER_CHANNEL);
let answers: PainterMessage[] = [];

port.addEventListener('message', ({ data }: MessageEvent<PainterMessage>) => {
  answers.push(data);
});

function toRequest(id: string, isFullHeight = false): PaintRequest {
  return {
    anchors: [],
    edits: [],
    id,
    isFullHeight,
    screen: SCREEN,
    theme: 'dark',
    url: `about:blank?${id}`,
  };
}

function toPicture(height: number): PagePicture {
  return {
    bytes: new Uint8Array([1]).buffer,
    messages: [],
    page: { ...SCREEN, height },
    points: [],
    type: 'image/jpeg',
  };
}

async function sendRequests(
  ...requests: readonly PaintRequest[]
): Promise<readonly HTMLIFrameElement[]> {
  port.postMessage({ requests, type: 'paint' } satisfies PaintMessage);

  return waitFor(() => {
    const frames = [...document.querySelectorAll('iframe')];

    expect(frames).toHaveLength(requests.length);

    return frames;
  });
}

async function waitForReady(): Promise<void> {
  await waitFor(() => {
    expect(answers.at(-1)).toStrictEqual({ type: 'ready' });
  });
}

beforeAll(async () => {
  startPainter();
  await waitForReady();
});

beforeEach(() => {
  answers = [];
});

it('draws each page, and lets all of them go together', async () => {
  const frames = await sendRequests(toRequest('one'), toRequest('two'));
  const [one, two] = frames.map((frame) => openStoryPage(frame));

  await one?.send(LOAD_END);
  await one?.send({ id: 'one', picture: toPicture(SCREEN.height), type: 'picture' });

  await waitFor(() => {
    expect(answers).toMatchObject([{ id: 'one', type: 'painted' }]);
  });

  expect(document.querySelectorAll('iframe')).toHaveLength(2);

  await two?.send({ ...LOAD_END, error: 'It found no button.' });
  await waitForReady();

  expect(answers[1]).toStrictEqual({ id: 'two', picture: null, type: 'painted' });
  expect(document.querySelectorAll('iframe')).toHaveLength(0);
});

it('gives a page its full height, and asks again for a picture from before', async () => {
  const [frame] = await sendRequests(toRequest('long', true));
  const page = frame && openStoryPage(frame);

  await page?.send({
    hiddenHeight: CONTENT_HEIGHT - SCREEN.height,
    page: SCREEN,
    type: 'page-height',
  });

  await page?.send(LOAD_END);

  expect(frame?.style.height).toBe(`${CONTENT_HEIGHT}px`);

  await page?.send({ id: 'long', picture: toPicture(SCREEN.height), type: 'picture' });
  await page?.send({ id: 'long', picture: toPicture(CONTENT_HEIGHT), type: 'picture' });
  await waitForReady();

  expect(answers[0]).toMatchObject({ picture: { page: { height: CONTENT_HEIGHT } } });
});
