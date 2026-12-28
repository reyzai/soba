import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';

import { capsuleVariants } from './capsule-variants.ts';
import { isDesktopApp } from './is-desktop-app.ts';
import { RENEWAL_TEXT, requestSignIn, useSessionRenewal } from './session-renewal.ts';

// The Mac app gives the open page another session. A browser signs in at a load.
export function SignedOutStatus(): JSX.Element {
  const renewal = useSessionRenewal();
  const canRenew = isDesktopApp();

  return (
    <>
      <BoardIcon className="mt-0.5 size-4 shrink-0" symbol="exclamationmark.triangle" />

      <p className="flex-1">
        {canRenew ? RENEWAL_TEXT[renewal] : RENEWAL_TEXT.idle}

        <span className="block text-xs text-muted-foreground">
          {canRenew
            ? 'After the sign-in, you go on here.'
            : 'Reload the page to sign in. Your work in the terminal goes on.'}
        </span>
      </p>

      {canRenew && (
        <Button className={capsuleVariants({ variant: 'filled' })} onClick={requestSignIn}>
          Sign In
        </Button>
      )}
    </>
  );
}
