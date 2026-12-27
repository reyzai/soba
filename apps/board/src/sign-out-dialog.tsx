import type { JSX } from 'react';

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
import { useState } from 'react';

import { capsuleVariants } from './capsule-variants.ts';
import { hasDraft } from './drafts.ts';
import { closeDialog, useOpenDialog } from './open-dialog.ts';
import { requestSignOut } from './sign-out.ts';

export function SignOutDialog(): JSX.Element {
  const [hasFailed, setHasFailed] = useState(false);
  const isOpen = useOpenDialog() === 'sign-out';

  return (
    <AlertDialog
      onOpenChange={() => {
        setHasFailed(false);
        closeDialog();
      }}
      open={isOpen}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Sign out on this Mac?</AlertDialogTitle>

          <AlertDialogDescription>
            {isOpen &&
              hasDraft() &&
              'You have a comment that is not sent, and its text goes away. '}
            Your browser stays signed in, so the next sign-in can pass without a question.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <p className="text-sm text-destructive empty:hidden" role="alert">
          {hasFailed && 'The app could not sign you out. Try again.'}
        </p>

        <AlertDialogFooter>
          <AlertDialogCancel className={capsuleVariants()}>Cancel</AlertDialogCancel>

          <AlertDialogAction
            className={capsuleVariants({ variant: 'filled' })}
            onClick={() => {
              requestSignOut(() => {
                setHasFailed(true);
              });
            }}
          >
            Sign out
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
