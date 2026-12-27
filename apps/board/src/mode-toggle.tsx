import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { ToggleGroup, ToggleGroupItem } from '@soba/ui/components/ui/toggle-group';
import { Tooltip, TooltipTrigger } from '@soba/ui/components/ui/tooltip';

import type { CanvasMode } from './use-canvas-mode.ts';

import { useBoard } from './board-context.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { ToolHint } from './tool-hint.tsx';

const MODES: readonly CanvasMode[] = ['comment', 'hand', 'interact', 'text'];

const HAND = (
  <ToggleGroupItem className={capsuleVariants({ variant: 'plain' })} aria-label="Hand" value="hand">
    <BoardIcon symbol="hand.raised" />
  </ToggleGroupItem>
);

const INTERACT = (
  <ToggleGroupItem
    className={capsuleVariants({ variant: 'plain' })}
    aria-label="Interact"
    value="interact"
  >
    <BoardIcon symbol="cursorarrow" />
  </ToggleGroupItem>
);

const COMMENT = (
  <ToggleGroupItem
    className={capsuleVariants({ variant: 'plain' })}
    aria-label="Comment"
    value="comment"
  >
    <BoardIcon symbol="bubble.left" />
  </ToggleGroupItem>
);

const TEXT = (
  <ToggleGroupItem className={capsuleVariants({ variant: 'plain' })} aria-label="Text" value="text">
    <BoardIcon symbol="character.cursor.ibeam" />
  </ToggleGroupItem>
);

interface ModeToggleProps {
  readonly mode: CanvasMode;
  readonly onChange: (mode: CanvasMode) => void;
}

// What the pointer does on the canvas.
export function ModeToggle({ mode, onChange }: ModeToggleProps): JSX.Element {
  const { hasComments, hasTexts } = useBoard();

  // A press on the pressed mode leaves no value, so the mode stays.
  function pickMode([pressed]: readonly string[]): void {
    const picked = MODES.find((candidate) => candidate === pressed);

    if (picked !== undefined) {
      onChange(picked);
    }
  }

  return (
    <ToggleGroup
      aria-label="Mode"
      className="*:px-0"
      size="sm"
      spacing={0.5}
      value={[mode]}
      onValueChange={pickMode}
    >
      <Tooltip>
        <TooltipTrigger render={HAND} />
        <ToolHint label="Hand: move the canvas" shortcut="H" />
      </Tooltip>

      <Tooltip>
        <TooltipTrigger render={INTERACT} />
        <ToolHint label="Interact: use the pages" shortcut="V" />
      </Tooltip>

      {hasComments && (
        <Tooltip>
          <TooltipTrigger render={COMMENT} />
          <ToolHint label="Comment: press a page" shortcut="C" />
        </Tooltip>
      )}

      {hasTexts && (
        <Tooltip>
          <TooltipTrigger render={TEXT} />
          <ToolHint label="Text: press a text to change it" shortcut="T" />
        </Tooltip>
      )}
    </ToggleGroup>
  );
}
