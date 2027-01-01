import type { JSX, RefObject } from 'react';

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandList,
} from '@soba/ui/components/ui/command';

import type { PublishedBoard } from '#server/published-board.ts';

import { BoardMenuItem } from './board-menu-item.tsx';
import { isFirstBoard, toOrderedBoards } from './boards.ts';

// More boards than this need a search. Fewer are all in view.
const MAX_BOARDS_WITHOUT_SEARCH = 7;

interface BoardMenuProps {
  readonly boards: readonly PublishedBoard[];
  // Empty while the menu has a search, which then takes the keys.
  readonly listRef: RefObject<HTMLDivElement | null>;
  readonly onPick: (name: string) => void;
  readonly openBoard: string | undefined;
  readonly unopened: ReadonlySet<string>;
}

// A board without a version has no pages to show. Only the default branch can wait for its first one.
function canOpenBoard({ name, version }: PublishedBoard, openBoard: string | undefined): boolean {
  return version !== null || name === openBoard || isFirstBoard(name);
}

// Every branch of the project that has pages: the default one first, and then the others from new to old.
export function BoardMenu(props: BoardMenuProps): JSX.Element {
  const { boards, listRef, onPick, openBoard, unopened } = props;
  const hasSearch = boards.length > MAX_BOARDS_WITHOUT_SEARCH;

  return (
    <Command defaultValue={openBoard ?? ''} label="Branches">
      {hasSearch && <CommandInput placeholder="Find a branch or a person" />}

      <CommandList className="max-h-96" ref={hasSearch ? undefined : listRef}>
        <CommandEmpty>No branch has this name.</CommandEmpty>

        <CommandGroup heading="Branches">
          {toOrderedBoards(boards.filter((board) => canOpenBoard(board, openBoard))).map(
            (board) => (
              <BoardMenuItem
                board={board}
                isOpen={board.name === openBoard}
                isUnopened={unopened.has(board.name)}
                key={board.name}
                onPick={onPick}
              />
            ),
          )}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
