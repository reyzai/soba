import type { JSX } from 'react';

import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogFooter,
} from '@soba/ui/components/ui/alert-dialog';
import { Spinner } from '@soba/ui/components/ui/spinner';

import { capsuleVariants } from './capsule-variants.ts';

interface DestructiveFooterProps {
  // What the button does, such as `Delete comment`.
  readonly action: string;
  readonly isPending: boolean;
  readonly onConfirm: () => void;
}

// The buttons of a question before something goes away for good.
export function DestructiveFooter(props: DestructiveFooterProps): JSX.Element {
  const { action, isPending, onConfirm } = props;

  return (
    <AlertDialogFooter>
      <AlertDialogCancel className={capsuleVariants()}>Cancel</AlertDialogCancel>

      <AlertDialogAction
        className={capsuleVariants({ variant: 'filled' })}
        disabled={isPending}
        focusableWhenDisabled
        onClick={onConfirm}
        variant="destructive"
      >
        {isPending && <Spinner aria-hidden />}
        {action}
      </AlertDialogAction>
    </AlertDialogFooter>
  );
}
