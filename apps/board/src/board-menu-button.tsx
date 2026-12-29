import type { JSX, ReactNode } from 'react';

import { Popover, PopoverContent, PopoverTrigger } from '@soba/ui/components/ui/popover';
import { useRef, useState } from 'react';

import { useBoard } from './board-context.ts';
import { BoardMenu } from './board-menu.tsx';
import { useBoardVisit } from './board-visit.ts';
import { useUnopenedBranches } from './use-unopened-branches.ts';

interface BoardMenuButtonProps {
  readonly children: ReactNode;
  readonly className: string;
  // The name of a button whose own text is only the open board.
  readonly label?: string;
  readonly title?: string;
}

// The button in the header that opens the branches of the project.
export function BoardMenuButton(props: BoardMenuButtonProps): JSX.Element {
  const { children, className, label, title } = props;
  const { name: openBoard, projectBoards } = useBoard();
  const { visitBoard } = useBoardVisit();
  const unopened = useUnopenedBranches();
  const list = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Popover
      open={isOpen}
      onOpenChange={(willOpen) => {
        setIsOpen(willOpen);

        if (willOpen) {
          projectBoards.refresh();
        }
      }}
    >
      <PopoverTrigger aria-label={label} className={className} title={title}>
        {children}
      </PopoverTrigger>

      <PopoverContent
        align="start"
        aria-label="Branches"
        className="w-80 gap-0 p-0"
        initialFocus={() => list.current}
      >
        <BoardMenu
          boards={projectBoards.boards}
          listRef={list}
          openBoard={openBoard}
          unopened={unopened}
          onPick={(name) => {
            setIsOpen(false);

            if (name !== openBoard) {
              visitBoard(name);
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
