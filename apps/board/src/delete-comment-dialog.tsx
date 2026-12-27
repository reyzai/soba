import type { JSX, RefObject } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@soba/ui/components/ui/alert-dialog';
import { Spinner } from '@soba/ui/components/ui/spinner';
import { useRef, useState, useTransition } from 'react';

import type { CommentAddress } from './use-thread-actions.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { useThreadActions } from './use-thread-actions.ts';

interface DeleteCommentDialogProps {
  readonly address: CommentAddress;
  readonly findNextFocus: () => HTMLElement | null;
  readonly isOpen: boolean;
  // Gets the focus back when the person keeps the comment.
  readonly menuButton: RefObject<HTMLElement | null>;
  readonly onOpenChange: (isOpen: boolean) => void;
  readonly replyCount: number;
}

export function DeleteCommentDialog(props: DeleteCommentDialogProps): JSX.Element {
  const { address, findNextFocus, isOpen, menuButton, onOpenChange, replyCount } = props;
  const { deleteComment } = useThreadActions();
  const hasDeleted = useRef(false);
  const popup = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startDeletion] = useTransition();

  function confirmDeletion(): void {
    startDeletion(async () => {
      const answer = await deleteComment(address);

      if ('error' in answer) {
        setError(answer.error);

        return;
      }

      hasDeleted.current = true;
      onOpenChange(false);

      // The live message of the deletion can come first. It takes the comment away with this dialog.
      if (popup.current === null) {
        findNextFocus()?.focus();
      }
    });
  }

  return (
    <AlertDialog onOpenChange={onOpenChange} open={isOpen}>
      <AlertDialogContent
        finalFocus={() => (hasDeleted.current ? findNextFocus() : menuButton.current)}
        ref={popup}
        size="sm"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this comment?</AlertDialogTitle>

          <AlertDialogDescription>
            {replyCount === 1 && 'Its reply goes with it. '}
            {replyCount > 1 && `Its ${replyCount} replies go with it. `}
            You can’t undo this.
          </AlertDialogDescription>

          <p className="pt-2 text-sm text-destructive empty:hidden" role="alert">
            {error}
          </p>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel className={capsuleVariants()}>Cancel</AlertDialogCancel>

          <AlertDialogAction
            className={capsuleVariants({ variant: 'filled' })}
            disabled={isPending}
            focusableWhenDisabled
            onClick={confirmDeletion}
            variant="destructive"
          >
            {isPending && <Spinner aria-hidden />}
            Delete comment
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
