import { act, render, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

import type { PublishedBoard } from '#server/published-board.ts';
import type { Thread } from '#server/thread.ts';
import type { Flow } from '#src/flow.ts';
import type { BoardVersion, Screen, ScreenState, Stories } from '#src/screens.ts';

import { Board } from '#src/board.tsx';

import type { StoryPage } from './story-page.ts';

import { BOARD, openRoom, STORY_URL } from './board-server.ts';
import { openStoryPage } from './story-page.ts';

export function toBoard(name: string): PublishedBoard {
  return {
    commit: null,
    isInUse: false,
    name,
    owner: null,
    ownerId: null,
    publishedAt: '2026-12-26T12:00:00.000Z',
    title: null,
    version: 'one',
  };
}

export const SCREEN = 'Settings / Members';

type TestState = Pick<ScreenState, 'hasPresses' | 'name'>;

const STATES: readonly TestState[] = [
  { hasPresses: false, name: 'Full' },
  { hasPresses: false, name: 'Empty' },
];

// The ID of a state in the lists of a version.
export function toStateId(name: string): string {
  return `web/settings-members--${name.toLowerCase().replaceAll(' ', '-')}`;
}

export function toScreen(build: number, states = STATES): Screen {
  return {
    build,
    path: SCREEN.split(' / '),
    states: states.map((state) => ({
      ...state,
      id: toStateId(state.name),
      url: `${STORY_URL}?${state.name}`,
    })),
  };
}

export interface BoardPages {
  readonly empty: StoryPage;
  readonly full: StoryPage;
}

export function findFrame(state: string): HTMLIFrameElement {
  const frame = document.querySelector<HTMLIFrameElement>(`iframe[title="${state}"]`);

  if (frame === null) {
    throw new Error(`The board shows no page of ${state}.`);
  }

  return frame;
}

export function findCard(name: string): HTMLElement {
  const card = document.querySelector<HTMLElement>(`[data-card-name="${name}"]`);

  if (card === null) {
    throw new Error(`The board shows no card of ${name}.`);
  }

  return card;
}

async function endLoad(state: string, error: string | null): Promise<StoryPage> {
  await waitFor(() => {
    expect(findFrame(state).src).not.toBe('');
  });

  const page = openStoryPage(findFrame(state));

  await page.send({
    canTakePicture: false,
    error,
    hasMarks: true,
    pressError: null,
    type: 'load-end',
  });

  return page;
}

// Runs the page of a state in the frame that the board has for it now.
export async function loadPage(state: string): Promise<StoryPage> {
  return endLoad(state, null);
}

// The same for a page whose story has an error.
export async function failPage(state: string): Promise<StoryPage> {
  return endLoad(state, 'It found no button.');
}

// Loads the pages one after the other.
export async function loadInOrder([name, ...others]: readonly string[]): Promise<void> {
  if (name !== undefined) {
    await loadPage(name);
    await loadInOrder(others);
  }
}

export async function loadPages(): Promise<BoardPages> {
  const full = await loadPage('Full');

  return { empty: await loadPage('Empty'), full };
}

export interface RenderedBoard {
  // Gives the board a new build, of the same states or of others, in the same version or in a new one.
  readonly publish: (states?: readonly TestState[], version?: BoardVersion) => Promise<void>;
  // Reads the stories again after a new build of another Storybook.
  readonly publishOther: () => Promise<void>;
}

interface BoardOptions {
  // Empty where no server is.
  readonly boards?: readonly PublishedBoard[];
  readonly flows?: readonly Flow[];
  readonly screens?: readonly Screen[];
  readonly states?: readonly TestState[];
  readonly version?: BoardVersion;
}

export function renderBoard(options: BoardOptions = {}): RenderedBoard {
  const { boards = [toBoard(BOARD)], flows = [], screens } = options;
  let build = 0;
  let { states, version = null } = options;
  let onRead: ((reading: Promise<Stories>) => void) | null = null;

  function readStories(): Stories {
    return {
      flows,
      haveFlowsFailed: false,
      problem: null,
      screens: screens ?? [toScreen(build, states)],
      version,
    };
  }

  async function publishOther(): Promise<void> {
    await act(async () => {
      const reading = Promise.resolve(readStories());

      onRead?.(reading);
      await reading;
    });
  }

  async function publish(newStates = states, newVersion = version ?? undefined): Promise<void> {
    build += 1;
    states = newStates;
    version = newVersion ?? null;
    await publishOther();
  }

  function watchStories(listener: (reading: Promise<Stories>) => void): () => void {
    onRead = listener;
    listener(Promise.resolve(readStories()));

    return () => {
      onRead = null;
    };
  }

  render(<Board boards={boards} openBoard={boards[0]?.name} watchStories={watchStories} />);

  return { publish, publishOther };
}

// The board with its threads, once each page runs.
export async function openBoard(
  threads: readonly Thread[] = [],
): Promise<BoardPages & RenderedBoard> {
  await openRoom(threads);

  const board = renderBoard();

  return { ...board, ...(await loadPages()) };
}
