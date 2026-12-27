import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { useEffect, useState } from 'react';

import { capsuleVariants } from './capsule-variants.ts';
import { room } from './room.ts';

// The server drops a second invitation of one person within this time, and does not say so.
const REST_MS = 10_000;

const ICON_BUTTON = <Button className={capsuleVariants()} size="icon-sm" variant="ghost" />;

export function InviteButton(): JSX.Element {
  const [hasJustInvited, setHasJustInvited] = useState(false);
  const label = hasJustInvited ? 'You asked the others' : 'Ask the others to follow you';

  useEffect(() => {
    if (!hasJustInvited) {
      return undefined;
    }

    const timer = setTimeout(() => {
      setHasJustInvited(false);
    }, REST_MS);

    return (): void => {
      clearTimeout(timer);
    };
  }, [hasJustInvited]);

  return (
    <Tooltip>
      <TooltipTrigger
        aria-disabled={hasJustInvited}
        aria-label={label}
        className="aria-disabled:opacity-50"
        closeOnClick={false}
        render={ICON_BUTTON}
        onClick={() => {
          if (!hasJustInvited) {
            room.sendInvitation();
            setHasJustInvited(true);
          }
        }}
      >
        {hasJustInvited ? <BoardIcon symbol="checkmark" /> : <BoardIcon symbol="megaphone" />}
      </TooltipTrigger>

      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
