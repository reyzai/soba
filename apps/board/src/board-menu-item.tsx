import type { JSX } from 'react';

import { Badge } from '@soba/ui/components/ui/badge';
import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { CommandItem } from '@soba/ui/components/ui/command';

import type { PublishedBoard } from '#server/published-board.ts';

import { toBoardLabel } from './boards.ts';
import { BranchFace } from './branch-face.tsx';
import { NewStateCount } from './new-state-count.tsx';
import { OpenCommentCount } from './open-comment-count.tsx';
import { PublishTime } from './publish-time.tsx';
import { UnopenedDot } from './unopened-dot.tsx';

interface BoardMenuItemProps {
  readonly board: PublishedBoard;
  readonly isOpen: boolean;
  readonly isUnopened: boolean;
  readonly onPick: (name: string) => void;
}

export function BoardMenuItem(props: BoardMenuItemProps): JSX.Element {
  const { board, isOpen, isUnopened, onPick } = props;
  const { isInUse, name, newStateCount, openCommentCount, owner, publishedAt } = board;
  const label = toBoardLabel(board);

  return (
    <CommandItem
      className="rounded-md py-1"
      keywords={owner === null ? [label] : [label, owner]}
      value={name}
      onSelect={() => {
        onPick(name);
      }}
    >
      <BranchFace board={board} />

      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-medium">{label}</span>

          {isInUse && (
            <Badge size="xs" variant="success-light">
              In use
            </Badge>
          )}
        </span>

        <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          {owner !== null && (
            <>
              <span className="truncate">{owner}</span>
              <span aria-hidden>·</span>
            </>
          )}

          <NewStateCount count={newStateCount} />

          <span className="shrink-0">
            <PublishTime isShort time={publishedAt} />
          </span>
        </span>
      </span>

      <OpenCommentCount count={openCommentCount} />

      <span className="flex size-4 shrink-0 items-center justify-center">
        {isUnopened && <UnopenedDot />}

        {isOpen && (
          <>
            <BoardIcon className="size-4" symbol="checkmark" />
            <span className="sr-only">Open</span>
          </>
        )}
      </span>
    </CommandItem>
  );
}
