import type { JSX } from 'react';

import { SidebarMenuButton, SidebarMenuItem } from '@soba/ui/components/ui/sidebar';
import { cn } from '@soba/ui/lib/utils';
import { useMemo } from 'react';

import type { PublishedBoard } from '#server/published-board.ts';

import { toBoardLabel, toBoardSearch, visitBoard } from './boards.ts';
import { BranchFace } from './branch-face.tsx';
import { NewStateCount } from './new-state-count.tsx';
import { OpenCommentCount } from './open-comment-count.tsx';
import { PublishTime } from './publish-time.tsx';
import { sidebarRowVariants } from './sidebar-row-variants.ts';
import { UnopenedDot } from './unopened-dot.tsx';

interface BranchItemProps {
  readonly board: PublishedBoard;
  readonly isOpen: boolean;
  readonly isUnopened: boolean;
}

export function BranchItem({ board, isOpen, isUnopened }: BranchItemProps): JSX.Element {
  const { name, newStateCount, openCommentCount, owner, publishedAt } = board;
  const label = toBoardLabel(board);

  const link = useMemo(
    () => (
      <a
        href={toBoardSearch(name)}
        title={owner === null ? label : `${label}\n${owner}`}
        onClick={(event) => {
          // With a key, the browser opens the link in a tab of its own.
          if (!event.metaKey && !event.shiftKey) {
            event.preventDefault();
            visitBoard(name);
          }
        }}
      >
        <BranchFace board={board} />

        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex h-4 items-center gap-1.5">
            <span className={cn('min-w-0 flex-1 fade-overflow', { 'font-semibold': isUnopened })}>
              {label}
            </span>

            {isUnopened && <UnopenedDot />}
          </span>

          <span className="flex h-4 items-center gap-1 text-xs text-muted-foreground">
            {owner !== null && <span className="sr-only">{owner}</span>}
            <NewStateCount count={newStateCount} />

            <span className="flex-1 truncate">
              <PublishTime isShort time={publishedAt} />
            </span>

            <OpenCommentCount count={openCommentCount} />
          </span>
        </span>
      </a>
    ),
    [board, isUnopened, label, name, newStateCount, openCommentCount, owner, publishedAt],
  );

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        aria-current={isOpen ? 'true' : undefined}
        className={sidebarRowVariants({ variant: 'branch' })}
        isActive={isOpen}
        render={link}
      />
    </SidebarMenuItem>
  );
}
