import type { JSX, ReactNode } from 'react';

import { Popover, PopoverContent, PopoverTrigger } from '@soba/ui/components/ui/popover';
import { useRef, useState } from 'react';

import { useBoard } from './board-context.ts';
import { BoardMenu } from './board-menu.tsx';
import { visitBoard } from './boards.ts';

interface BoardMenuButtonProps {
  readonly children: ReactNode;
  readonly className: string;
  // The name of a button whose own text is only the open board.
  readonly label?: string;
  readonly side?: 'bottom' | 'right';
  readonly title?: string;
}

// The header and the sidebar open the same menu.
export function BoardMenuButton(props: BoardMenuButtonProps): JSX.Element {
  const { children, className, label, side = 'bottom', title } = props;
  const { name: openBoard, projectBoards } = useBoard();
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
        side={side}
      >
        <BoardMenu
          boards={projectBoards.boards}
          listRef={list}
          openBoard={openBoard}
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
