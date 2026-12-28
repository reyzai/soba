import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@soba/ui/components/ui/tooltip';

import { footIconVariants } from './foot-icon-variants.ts';
import { showDialog } from './open-dialog.ts';

export function SettingsButton(): JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label="Settings"
        className={footIconVariants()}
        onClick={() => {
          showDialog('settings');
        }}
      >
        <BoardIcon symbol="gearshape" />
      </TooltipTrigger>

      <TooltipContent>Settings</TooltipContent>
    </Tooltip>
  );
}
