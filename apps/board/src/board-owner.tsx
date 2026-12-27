import type { JSX } from 'react';

import { Avatar, AvatarFallback } from '@soba/ui/components/ui/avatar';
import { cva } from 'class-variance-authority';

import type { PublishedBoard } from '#server/published-board.ts';

const ownerNameVariants = cva('', {
  variants: { isFaceOnly: { false: 'truncate', true: 'sr-only' } },
});

interface BoardOwnerProps {
  readonly board: PublishedBoard;
  // The face alone. A screen reader still says the name.
  readonly isFaceOnly?: boolean;
}

// The person whose live work a board shows. The board of a branch shows nobody.
export function BoardOwner({ board, isFaceOnly = false }: BoardOwnerProps): JSX.Element | null {
  const { name, owner, ownerId } = board;

  return owner === null ? null : (
    <span className="flex max-w-1/2 shrink-0 items-center gap-1">
      <Avatar size="xs">
        <AvatarFallback name={owner} seed={ownerId ?? name} />
      </Avatar>

      <span className={ownerNameVariants({ isFaceOnly })}>{owner}</span>
    </span>
  );
}
