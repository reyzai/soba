import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@soba/ui/components/ui/empty';

import type { StoriesProblem } from './screens.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { isDesktopApp } from './is-desktop-app.ts';
import { readProjectInAddress, toProjectHref } from './projects.ts';
import { requestSignIn } from './session-renewal.ts';

type Failure = Exclude<StoriesProblem, 'missing'>;

interface FailureText {
  readonly action: string;
  readonly text: string;
  readonly title: string;
}

const NOT_LOADED = { action: 'Try again', title: 'The stories did not load' };

const FAILURE_TEXTS: Readonly<Record<Failure, FailureText>> = {
  deleted: {
    action: 'Open another board',
    text: 'Its stories and comments are gone.',
    title: 'This board was deleted',
  },
  failed: { ...NOT_LOADED, text: 'The server has a problem. Try again in a few minutes.' },
  'signed-out': {
    action: 'Sign in again',
    text: 'Sign in again to see this board.',
    title: 'Your sign-in ended',
  },
  unreachable: {
    ...NOT_LOADED,
    text: 'No answer from the server. Check your connection, then try again.',
  },
};

interface FailedStoriesProps {
  readonly problem: Failure;
}

export function FailedStories({ problem }: FailedStoriesProps): JSX.Element {
  const { action, text, title } = FAILURE_TEXTS[problem];

  return (
    <Empty role="alert">
      <EmptyHeader>
        <EmptyTitle>
          <h1>{title}</h1>
        </EmptyTitle>

        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>

      <EmptyContent>
        <Button
          className={capsuleVariants()}
          variant="outline"
          onClick={() => {
            if (problem === 'deleted') {
              // Without the board in the address, one opens that the project still has.
              location.assign(toProjectHref(readProjectInAddress()));
            } else if (problem === 'signed-out' && isDesktopApp()) {
              // The room then tells the version of the board, and the stories load.
              requestSignIn();
            } else {
              location.reload();
            }
          }}
        >
          {action}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
