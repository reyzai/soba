import type { JSX } from 'react';

import type { WatchStories } from './use-stories.ts';

import { Board } from './board.tsx';
import { LOCAL_PROJECT } from './local-project.ts';
import { OpenProjectContext } from './open-project.ts';

const OPEN_PROJECT = { project: LOCAL_PROJECT, serverName: null };

interface LocalPageProps {
  readonly watchStories: WatchStories;
}

// The page of the board on a computer, which no server holds.
export function LocalPage({ watchStories }: LocalPageProps): JSX.Element {
  return (
    <OpenProjectContext value={OPEN_PROJECT}>
      <Board boards={[]} openBoard={undefined} watchStories={watchStories} />
    </OpenProjectContext>
  );
}
