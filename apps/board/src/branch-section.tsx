import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@soba/ui/components/ui/collapsible';
import { SidebarMenu, SidebarMenuButton } from '@soba/ui/components/ui/sidebar';
import { cn } from '@soba/ui/lib/utils';
import { useState } from 'react';
import { z } from 'zod';

import { BackToFirstBoard } from './back-to-first-board.tsx';
import { useBoard } from './board-context.ts';
import { BoardMenuButton } from './board-menu-button.tsx';
import { isFirstBoard } from './boards.ts';
import { BranchItem } from './branch-item.tsx';
import { capsuleVariants } from './capsule-variants.ts';
import { listBranches, pickRecentBranches } from './recent-branches.ts';
import { readSavedChoice, saveChoice } from './saved-choice.ts';
import { sidebarRowVariants } from './sidebar-row-variants.ts';
import { UnopenedDot } from './unopened-dot.tsx';
import { useMyPersonId } from './use-my-person-id.ts';

const STORAGE_KEY = 'soba-branches-expanded';

const ROW = <SidebarMenuButton />;
const SECTION = <section aria-label="Branches" />;

// The branches that somebody shared last, over the pages. A project with the default branch alone has no such section.
export function BranchSection(): JSX.Element | null {
  const { name: openBoard, openedBoards, projectBoards } = useBoard();
  const { boards } = projectBoards;

  const [isExpanded, setIsExpanded] = useState(
    () => readSavedChoice(z.boolean(), STORAGE_KEY) ?? true,
  );

  const myId = useMyPersonId();
  const branches = listBranches(boards);
  const rows = pickRecentBranches(branches, openBoard);
  const firstBoard = boards.find(({ name }) => isFirstBoard(name));
  const isBranchOpen = rows.some(({ name }) => name === openBoard);

  if (rows.length === 0) {
    return null;
  }

  const unopened = new Set(
    rows.flatMap(({ name, ownerId }) =>
      name === openBoard || ownerId === (myId ?? '') || openedBoards.has(name) ? [] : [name],
    ),
  );

  return (
    <Collapsible
      className="px-2.5 pb-3"
      open={isExpanded}
      render={SECTION}
      onOpenChange={(willExpand) => {
        setIsExpanded(willExpand);
        saveChoice(STORAGE_KEY, JSON.stringify(willExpand));
      }}
    >
      <div className="flex items-center gap-1">
        <CollapsibleTrigger
          className={cn(sidebarRowVariants({ variant: 'section' }), 'group/folder flex-1')}
          render={ROW}
        >
          <span className="flex min-w-0 flex-1 items-center gap-0.5">
            <span className="truncate">Branches</span>

            <BoardIcon
              symbol="chevron.right"
              className="size-3.5 text-muted-foreground transition-transform duration-200 group-data-panel-open/folder:rotate-90 motion-reduce:duration-0"
            />
          </span>

          {!isExpanded && unopened.size > 0 && <UnopenedDot />}
        </CollapsibleTrigger>

        {branches.length > rows.length && (
          <BoardMenuButton
            className={cn(
              capsuleVariants({ variant: 'plain' }),
              'h-6 shrink-0 px-2 text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring',
            )}
            side="right"
          >
            Show All
          </BoardMenuButton>
        )}
      </div>

      <CollapsibleContent>
        <SidebarMenu>
          {isBranchOpen && firstBoard !== undefined && <BackToFirstBoard board={firstBoard} />}

          {rows.map((board) => (
            <BranchItem
              board={board}
              isOpen={board.name === openBoard}
              isUnopened={unopened.has(board.name)}
              key={board.name}
            />
          ))}
        </SidebarMenu>
      </CollapsibleContent>
    </Collapsible>
  );
}
