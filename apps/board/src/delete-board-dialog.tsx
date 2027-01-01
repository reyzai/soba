import type { JSX } from 'react';

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@soba/ui/components/ui/alert-dialog';
import { useState } from 'react';

import type { PublishedBoard } from '#server/published-board.ts';

import { useBoard } from './board-context.ts';
import { useBoardVisit } from './board-visit.ts';
import { toBoardLabel, toOrderedBoards } from './boards.ts';
import { deleteBoard } from './delete-board.ts';
import { DestructiveFooter } from './destructive-footer.tsx';
import { usePendingAction } from './use-pending-action.ts';

interface DeleteBoardDialogProps {
  // The open live board of this person.
  readonly board: PublishedBoard;
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
}

export function DeleteBoardDialog(props: DeleteBoardDialogProps): JSX.Element {
  const { board, isOpen, onOpenChange } = props;
  const { boards } = useBoard().projectBoards;
  const { visitBoard } = useBoardVisit();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startDeletion] = usePendingAction();

  function confirmDeletion(): void {
    startDeletion(async () => {
      const failure = await deleteBoard(board.name);

      if (failure !== null) {
        setError(failure.error);

        return;
      }

      const [next] = toOrderedBoards(boards.filter(({ name }) => name !== board.name));

      if (next === undefined) {
        // Without a name in the address, a project opens that the server still has.
        location.assign(location.pathname);
      } else {
        onOpenChange(false);
        visitBoard(next.name);
      }
    });
  }

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(willOpen) => {
        setError(null);
        onOpenChange(willOpen);
      }}
    >
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete the board of “{toBoardLabel(board)}”?</AlertDialogTitle>

          <AlertDialogDescription>
            It goes away for everybody, with its comments. Your git branch stays. You can’t undo
            this.
          </AlertDialogDescription>

          <p className="pt-2 text-sm text-destructive empty:hidden" role="alert">
            {error}
          </p>
        </AlertDialogHeader>

        <DestructiveFooter
          action="Delete board"
          isPending={isPending}
          onConfirm={confirmDeletion}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}
