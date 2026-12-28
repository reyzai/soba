import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { cn } from '@soba/ui/lib/utils';

import { useBoard } from './board-context.ts';
import { BoardMenuButton } from './board-menu-button.tsx';
import { BoardOwner } from './board-owner.tsx';
import { isFirstBoard, toBoardLabel } from './boards.ts';
import { capsuleVariants } from './capsule-variants.ts';

interface BoardSwitchProps {
  readonly openBoard: string;
}

// Quiet text in front of the title on the default branch. Another branch stands out as a raised capsule.
export function BoardSwitch({ openBoard }: BoardSwitchProps): JSX.Element {
  const { boards } = useBoard().projectBoards;
  const shownBoard = boards.find(({ name }) => name === openBoard);
  const label = shownBoard === undefined ? 'Branch' : toBoardLabel(shownBoard);
  const isBranch = !isFirstBoard(openBoard);

  return (
    <BoardMenuButton
      className={cn(
        capsuleVariants({ variant: 'plain' }),
        'flex h-7 max-w-48 min-w-0 items-center gap-1 pr-1.5 pl-2 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring max-xl:max-w-40',
        { 'bg-raised text-foreground shadow-raised': isBranch },
      )}
      label={`Branch: ${label}`}
      title={[label, shownBoard?.owner].filter(Boolean).join('\n')}
    >
      {shownBoard !== undefined && <BoardOwner board={shownBoard} />}
      <span className="min-w-0 fade-overflow">{label}</span>
      <BoardIcon className="size-3.5 translate-y-px text-muted-foreground" symbol="chevron.down" />
    </BoardMenuButton>
  );
}
