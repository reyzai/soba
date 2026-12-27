import type { JSX } from 'react';

import { Spinner } from '@soba/ui/components/ui/spinner';

import type { Stories } from './screens.ts';

import { FailedStories } from './failed-stories.tsx';
import { NoStories } from './no-stories.tsx';

interface EmptyBoardProps {
  readonly hasServer: boolean;
  // Undefined while the stories load.
  readonly stories: Stories | undefined;
}

export function EmptyBoard({ hasServer, stories }: EmptyBoardProps): JSX.Element {
  const problem = stories?.problem ?? 'missing';

  const page =
    problem === 'missing' ? (
      <NoStories hasServer={hasServer} />
    ) : (
      <FailedStories problem={problem} />
    );

  return (
    <main className="fixed inset-2 flex overflow-y-auto rounded-panel bg-panel shadow-panel">
      <div className="fixed inset-x-0 top-0 h-titlebar-row" data-tauri-drag-region="deep" />

      {/* The margins go to 0 in a short window, so the page then starts at its top and scrolls. */}
      <div className="m-auto flex w-full">
        {stories === undefined ? <Spinner className="m-auto" label="Loading the stories" /> : page}
      </div>
    </main>
  );
}
