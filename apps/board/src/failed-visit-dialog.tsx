import type { JSX } from 'react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@soba/ui/components/ui/alert-dialog';

import type { VisitProblem } from './use-board-swap.ts';
import type { FailedVisit } from './use-open-board.ts';

import { capsuleVariants } from './capsule-variants.ts';

const TEXTS: Readonly<Record<VisitProblem, string>> = {
  gone: 'Somebody deleted it, or it has no pages yet. You stay on the branch that is open.',
  unreachable: 'The server did not give its pages. Try again in a few minutes.',
};

interface FailedVisitDialogProps {
  readonly failedVisit: FailedVisit;
  readonly onClose: () => void;
}

// The open branch stays on the screen behind it.
export function FailedVisitDialog(props: FailedVisitDialogProps): JSX.Element {
  const { failedVisit, onClose } = props;
  const { label, problem } = failedVisit;

  return (
    <AlertDialog onOpenChange={onClose} open>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {label === null ? 'The branch did not open' : `“${label}” did not open`}
          </AlertDialogTitle>

          <AlertDialogDescription>{TEXTS[problem]}</AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel className={capsuleVariants()}>Close</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
