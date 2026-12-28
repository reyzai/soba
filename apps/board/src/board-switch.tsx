import type { JSX } from 'react';

import { Badge } from '@soba/ui/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@soba/ui/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { cn } from '@soba/ui/lib/utils';
import { startTransition, useState } from 'react';

import type { PublishedBoard } from '#server/published-board.ts';

import { BoardOwner } from './board-owner.tsx';
import {
  findSiblingBoards,
  readBoards,
  toBoardLabel,
  toOrderedBoards,
  visitBoard,
} from './boards.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { useProjects } from './projects-context.ts';
import { PublishTime } from './publish-time.tsx';

// Quiet text in front of the title. It keeps room for the title, also with the name of a long branch.
const TRIGGER = (
  <SelectTrigger
    aria-label="Board"
    className={cn(
      capsuleVariants({ variant: 'plain' }),
      '-mr-1.5 -ml-2 max-w-48 min-w-0 gap-0.5 border-transparent bg-transparent pr-1 pl-2 font-medium shadow-none max-xl:max-w-32 dark:bg-transparent',
      // The arrow stands level with the small letters.
      '*:data-[slot=select-icon]:translate-y-px',
    )}
    size="sm"
  />
);

interface BoardSwitchProps {
  readonly boards: readonly PublishedBoard[];
  readonly openBoard: string;
}

export function BoardSwitch({ boards, openBoard }: BoardSwitchProps): JSX.Element {
  const [shownBoards, setShownBoards] = useState(boards);
  const shownBoard = shownBoards.find(({ name }) => name === openBoard);

  const projects = useProjects();
  const label = shownBoard === undefined ? 'Board' : toBoardLabel(shownBoard);

  function refresh(isOpen: boolean): void {
    startTransition(async () => {
      const boardsNow = isOpen ? await readBoards() : null;
      const read = findSiblingBoards(boardsNow ?? [], openBoard);

      // A server that fails gives an empty list, and the last one stays.
      if (read.length > 0) {
        setShownBoards(read);
      }
    });
  }

  return (
    <Select
      items={shownBoards.map((board) => ({ label: toBoardLabel(board), value: board.name }))}
      value={openBoard}
      onOpenChange={refresh}
      onValueChange={(picked) => {
        if (picked !== null) {
          visitBoard(picked);
        }
      }}
    >
      <Tooltip>
        <TooltipTrigger render={TRIGGER}>
          <SelectValue className="flex min-w-0 gap-1.5">
            {shownBoard !== undefined && (
              <>
                <BoardOwner board={shownBoard} isFaceOnly />
                <span className="min-w-0 fade-overflow">{label}</span>
              </>
            )}
          </SelectValue>
        </TooltipTrigger>

        <TooltipContent className="flex-col items-start gap-0 wrap-anywhere">
          <span>{label}</span>
          {shownBoard !== undefined && shownBoard.owner !== null && <span>{shownBoard.owner}</span>}
        </TooltipContent>
      </Tooltip>

      <SelectContent align="start" alignItemWithTrigger={false} className="max-w-96">
        <SelectGroup>
          {projects !== null && (
            <SelectLabel>
              Boards of <bdi>{projects.openProject.name}</bdi>
            </SelectLabel>
          )}

          {toOrderedBoards(shownBoards).map((board) => (
            <SelectItem key={board.name} value={board.name}>
              <span className="flex min-w-0 flex-col">
                <span className="flex items-center gap-2">
                  <span className="truncate font-medium">{toBoardLabel(board)}</span>

                  {board.isInUse && (
                    <Badge size="xs" variant="success-light">
                      In use
                    </Badge>
                  )}
                </span>

                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <BoardOwner board={board} />
                  {board.owner !== null && <span aria-hidden>·</span>}
                  <PublishTime time={board.publishedAt} />
                </span>
              </span>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
