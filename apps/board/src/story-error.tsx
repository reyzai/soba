import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@soba/ui/components/ui/empty';

interface StoryErrorProps {
  readonly error: string;
}

// Stands over the page of a story that shows no state.
export function StoryError({ error }: StoryErrorProps): JSX.Element {
  return (
    <Empty className="absolute inset-0 bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <BoardIcon symbol="exclamationmark.triangle" />
        </EmptyMedia>

        <EmptyTitle>This story failed</EmptyTitle>
        <EmptyDescription className="wrap-anywhere">{error}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
