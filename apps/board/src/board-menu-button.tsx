import type { JSX, ReactNode } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@soba/ui/components/ui/popover';
import { useRef, useState } from 'react';

import { useBoard } from './board-context.ts';
import { BoardMenu } from './board-menu.tsx';
import { useBoardVisit } from './board-visit.ts';
import { DeleteBoardDialog } from './delete-board-dialog.tsx';
import { useMyPersonId } from './use-my-person-id.ts';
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
  const myId = useMyPersonId();
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // A person deletes only their own live board, and only the one in view.
  const ownBoard = projectBoards.boards.find(
    ({ name, ownerId }) => name === openBoard && ownerId !== null && ownerId === myId,
  );

  return (
    <>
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

          {ownBoard !== undefined && (
            <div className="flex flex-col border-t p-2">
              <Button
                className="justify-start"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setIsOpen(false);
                  setIsDeleting(true);
                }}
              >
                Delete this board…
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>

      {ownBoard !== undefined && (
        <DeleteBoardDialog board={ownBoard} isOpen={isDeleting} onOpenChange={setIsDeleting} />
      )}
    </>
  );
}
