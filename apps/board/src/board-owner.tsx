import type { JSX } from 'react';

import { Avatar, AvatarFallback } from '@soba/ui/components/ui/avatar';

import type { PublishedBoard } from '#server/published-board.ts';

interface BoardOwnerProps {
  readonly board: PublishedBoard;
}

// The face of the person whose live work a board shows. A screen reader says the name. The board of a branch
// shows nobody.
export function BoardOwner({ board }: BoardOwnerProps): JSX.Element | null {
  const { name, owner, ownerId } = board;

  return owner === null ? null : (
    <span className="flex shrink-0">
      <Avatar size="xs">
        <AvatarFallback name={owner} seed={ownerId ?? name} />
      </Avatar>

      <span className="sr-only">{owner}</span>
    </span>
  );
}
