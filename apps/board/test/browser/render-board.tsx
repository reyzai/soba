import type { RenderResult } from 'vitest-browser-react';

import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';

import type { Flow } from '#src/flow.ts';
import type { OpenProject } from '#src/open-project.ts';
import type { Screen, Stories } from '#src/screens.ts';
import type { WatchStories } from '#src/use-stories.ts';

import { Board } from '#src/board.tsx';
import { OpenProjectContext } from '#src/open-project.ts';

export const WINDOW_HEIGHT = 800;

// No server has this name, so the page stays empty. The board finds the file of the texts beside it.
const STORY_URL = 'https://pages.invalid/iframe.html';

const SCREEN: Screen = {
  build: 0,
  path: ['Settings', 'Members', 'Pending invitations'],
  states: [
    {
      hasPresses: false,
      id: 'web/settings-members-pending-invitations--full',
      name: 'Full',
      url: STORY_URL,
    },
  ],
};

function toStates(names: readonly string[]): Screen['states'] {
  return names.map((name) => ({ hasPresses: false, id: name, name, url: STORY_URL }));
}

const STORIES: Stories = {
  flows: [],
  haveFlowsFailed: false,
  problem: null,
  screens: [SCREEN],
  version: null,
};

interface BoardOptions {
  // Without a name, the board is that of a computer with no server.
  readonly openBoard?: string;
  readonly openProject?: OpenProject;
  readonly stories?: Stories;
}

// The board in a window of this width.
export async function renderBoard(
  windowWidth: number,
  { openBoard, openProject, stories = STORIES }: BoardOptions = {},
): Promise<RenderResult> {
  await page.viewport(windowWidth, WINDOW_HEIGHT);

  function watchStories(onRead: Parameters<WatchStories>[0]): ReturnType<WatchStories> {
    onRead(Promise.resolve(stories));

    return () => undefined;
  }

  return render(
    <OpenProjectContext value={openProject ?? null}>
      <Board boards={[]} openBoard={openBoard} watchStories={watchStories} />
    </OpenProjectContext>,
  );
}

// Opens the page of a screen with these states, at the address that `toHref` makes from its title.
export async function renderStates(
  windowWidth: number,
  names: readonly string[],
  toHref: (title: string) => string,
): Promise<RenderResult> {
  location.hash = toHref(SCREEN.path.join(' / '));

  return renderBoard(windowWidth, {
    stories: { ...STORIES, screens: [{ ...SCREEN, states: toStates(names) }] },
  });
}

export type Way = readonly [from: string, to: string];

function toFlow(name: string, ways: readonly Way[]): Flow {
  return { name, steps: ways.map(([from, to]) => ({ action: `${from} to ${to}`, from, to })) };
}

// Opens a flow with these ways between its states. A second flow, with the name `Other`, has one of them.
export async function renderFlow(windowWidth: number, ways: readonly Way[]): Promise<RenderResult> {
  const states = [...new Set(ways.flat())];

  location.hash = '#flow=Flow';

  return renderBoard(windowWidth, {
    stories: {
      ...STORIES,
      flows: [toFlow('Flow', ways), toFlow('Other', ways.slice(0, 1))],
      screens: [
        {
          ...SCREEN,
          states: toStates(states),
        },
      ],
    },
  });
}
