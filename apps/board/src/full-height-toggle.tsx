import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import { Tooltip, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { cn } from '@soba/ui/lib/utils';

import { capsuleVariants } from './capsule-variants.ts';
import { ToolHint } from './tool-hint.tsx';
import { useScreenSize } from './use-screen-size.ts';

const TOGGLE = (
  <Button
    className={cn(
      capsuleVariants({ variant: 'choice' }),
      'h-6 w-8 border-0 text-muted-foreground hover:bg-transparent aria-pressed:text-foreground aria-pressed:hover:bg-raised dark:hover:bg-transparent dark:aria-pressed:hover:bg-raised',
    )}
    size="icon-sm"
    variant="ghost"
  />
);

// The part of the size control that sets the height.
export function FullHeightToggle(): JSX.Element {
  const { size, switchFullHeight } = useScreenSize();
  const { isFullHeight: isOn } = size;

  return (
    <Tooltip>
      <TooltipTrigger
        aria-label="Full height"
        aria-pressed={isOn}
        onClick={switchFullHeight}
        render={TOGGLE}
      >
        <BoardIcon symbol="arrow.up.and.down" />
      </TooltipTrigger>

      <ToolHint
        label={isOn ? 'Full height is on' : 'Full height: show each page without scrolling'}
        shortcut="⇧H"
      />
    </Tooltip>
  );
}
