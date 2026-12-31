import { cleanup, render, screen } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';

import { BOARD, closeRoom, openRoom, server } from '#test/render/board-server.ts';
import { toScreen } from '#test/render/render-board.tsx';

import type { Stories } from './screens.ts';
import type { WatchStories } from './use-stories.ts';

import { Board } from './board.tsx';
import { watchVersions } from './version-stories.ts';

// The close codes of the server.
const DELETED = 4410;
const SIGN_IN_ENDED = 3000;

const NOT_LOADED = 'The stories did not load';

function showStories(stories: Stories, openBoard?: string): void {
  function watchStories(onRead: Parameters<WatchStories>[0]): ReturnType<WatchStories> {
    onRead(Promise.resolve(stories));

    return () => undefined;
  }

  render(<Board boards={[]} openBoard={openBoard} watchStories={watchStories} />);
}

function openServerBoard(name = BOARD): void {
  render(<Board boards={[]} openBoard={name} watchStories={watchVersions(name)} />);
}

it('says how to publish the first stories of a board', async () => {
  await openRoom();
  openServerBoard();

  expect(await screen.findByRole('heading', { name: 'No stories yet' })).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();

  expect(
    screen.getByText(`npx -y @reyzai/soba@latest share --server ${location.origin}`),
  ).toBeTruthy();
});

it('says how to build the stories on a board with no server', async () => {
  showStories({
    flows: [],
    haveFlowsFailed: false,
    problem: 'missing',
    screens: [],
    version: null,
  });

  expect(await screen.findByRole('heading', { name: 'No stories yet' })).toBeTruthy();
  expect(screen.getByText('npx -y @reyzai/soba@latest start')).toBeTruthy();
});

describe('A board that cannot show its stories', () => {
  it('says that the board of a link is gone, when the server holds no version of it', async () => {
    await openRoom();
    openServerBoard('live:person-bob:0123456789abcdef');

    expect(await screen.findByRole('heading', { name: 'This board was deleted' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open another board' })).toBeTruthy();
  });

  it.each([
    { action: 'Open another board', code: DELETED, title: 'This board was deleted' },
    { action: 'Sign in again', code: SIGN_IN_ENDED, title: 'Your sign-in ended' },
  ])('says so after the server closes the connection: $title', async ({ action, code, title }) => {
    await openRoom();
    await closeRoom(code);
    openServerBoard();

    expect(await screen.findByRole('heading', { name: title })).toBeTruthy();
    expect(screen.getByRole('button', { name: action })).toBeTruthy();
  });

  it.each([
    { answer: HttpResponse.error(), text: /Check your connection/u, title: NOT_LOADED },
    {
      answer: new HttpResponse(null, { status: 500 }),
      text: /The server has a problem/u,
      title: NOT_LOADED,
    },
    {
      answer: new HttpResponse(null, { status: 401 }),
      text: /Sign in again/u,
      title: 'Your sign-in ended',
    },
  ])('gives the reason why no connection opens: $text', async ({ answer, text, title }) => {
    await openRoom();
    await closeRoom();
    server.use(http.get('/api/boards', () => answer));
    openServerBoard();

    const alert = await screen.findByRole('alert');

    expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    expect(alert.textContent).toMatch(text);
  });
});

it('offers another try when the stories did not load', async () => {
  showStories({ flows: [], haveFlowsFailed: false, problem: 'failed', screens: [], version: null });

  const alert = await screen.findByRole('alert');

  expect(alert.textContent).toMatch(/^The stories did not load/u);
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});

it('keeps the pages that loaded, and says that others did not', async () => {
  showStories({
    flows: [],
    haveFlowsFailed: false,
    problem: 'failed',
    screens: [toScreen(0)],
    version: null,
  });

  expect(await screen.findByText('Some stories did not load.')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Members' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});

it('says that some flows did not load, and not that a story did not', async () => {
  showStories({
    flows: [],
    haveFlowsFailed: true,
    problem: null,
    screens: [toScreen(0)],
    version: null,
  });

  expect(await screen.findByText('Some flows did not load.')).toBeTruthy();
  expect(screen.queryByText('Some stories did not load.')).toBeNull();
});

it('tells a published Storybook without stories from one that nobody built', async () => {
  const stories = {
    flows: [],
    haveFlowsFailed: false,
    problem: 'missing',
    screens: [toScreen(0)],
    version: null,
  } as const satisfies Stories;

  await openRoom();
  showStories(stories);

  expect(await screen.findByText('Some Storybooks are not built yet.')).toBeTruthy();

  cleanup();
  showStories(stories, BOARD);

  expect(await screen.findByText('Some Storybooks were published without stories.')).toBeTruthy();
});
