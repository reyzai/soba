import type { JSX } from 'react';

import { Avatar, AvatarFallback } from '@soba/ui/components/ui/avatar';

import type { PublishedBoard } from '#server/published-board.ts';

import { SidebarIcon } from './sidebar-icon.tsx';

interface BranchFaceProps {
  readonly board: PublishedBoard;
}

// The person who shares the branch. A branch that CI publishes belongs to nobody.
export function BranchFace({ board }: BranchFaceProps): JSX.Element {
  const { name, owner, ownerId } = board;

  return owner === null ? (
    <SidebarIcon symbol="arrow.triangle.branch" />
  ) : (
    <span className="flex w-4.5 shrink-0 justify-center">
      <Avatar size="xs">
        <AvatarFallback name={owner} seed={ownerId ?? name} />
      </Avatar>
    </span>
  );
}
