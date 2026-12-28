import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import { Tooltip, TooltipTrigger } from '@soba/ui/components/ui/tooltip';

import { capsuleVariants } from './capsule-variants.ts';
import { visitPlace } from './place.ts';
import { ToolHint } from './tool-hint.tsx';

const LABEL = 'Back to all states';
const EXIT_BUTTON = <Button className={capsuleVariants()} size="icon-sm" variant="ghost" />;

interface SideBySideExitProps {
  // The state on the canvas that it came from.
  readonly href: string;
}

export function SideBySideExit({ href }: SideBySideExitProps): JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={LABEL}
        render={EXIT_BUTTON}
        onClick={() => {
          visitPlace(href);
        }}
      >
        <BoardIcon symbol="chevron.left" />
      </TooltipTrigger>

      <ToolHint label={LABEL} shortcut="Esc" />
    </Tooltip>
  );
}
