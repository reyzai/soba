import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { SidebarFooter } from '@soba/ui/components/ui/sidebar';

import type { StoriesProblem } from './screens.ts';

import { useBoard } from './board-context.ts';
import { capsuleVariants } from './capsule-variants.ts';

interface ProblemNoteProps {
  readonly haveFlowsFailed: boolean;
  readonly storiesProblem: StoriesProblem | null;
}

// Stands under the list of the sidebar, which holds the pages that are here. It says what is not here.
export function ProblemNote(props: ProblemNoteProps): JSX.Element | null {
  const { haveFlowsFailed, storiesProblem } = props;
  const { haveChangesFailed, name } = useBoard();
  let text: string | null = null;

  if (storiesProblem !== null && storiesProblem !== 'missing') {
    text = 'Some stories did not load.';
  } else if (haveChangesFailed) {
    text = 'The new and removed states did not load.';
  } else if (haveFlowsFailed) {
    text = 'Some flows did not load.';
  }

  if (text === null && storiesProblem === null) {
    return null;
  }

  const missingText =
    name === undefined
      ? 'Some Storybooks are not built yet.'
      : 'Some Storybooks were published without stories.';

  return (
    <SidebarFooter className="flex-row items-center justify-between pl-4">
      <output className="text-xs text-muted-foreground">{text ?? missingText}</output>

      {text !== null && (
        <Button
          className={capsuleVariants()}
          size="sm"
          variant="outline"
          onClick={() => {
            location.reload();
          }}
        >
          Try again
        </Button>
      )}
    </SidebarFooter>
  );
}
