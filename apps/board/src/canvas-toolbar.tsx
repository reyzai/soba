import type { CanvasAction } from '@soba/bridge';
import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Separator } from '@soba/ui/components/ui/separator';
import { Toolbar, ToolbarButton } from '@soba/ui/components/ui/toolbar';
import { Tooltip, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { cn } from '@soba/ui/lib/utils';
import { useStore } from '@xyflow/react';

import type { CanvasMode } from './use-canvas-mode.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { ModeToggle } from './mode-toggle.tsx';
import { readSearchShortcut } from './read-search-shortcut.ts';
import { ToolHint } from './tool-hint.tsx';
import { MAX_ZOOM, MIN_ZOOM } from './use-zoom.ts';

const PERCENT = 100;

const ICON_BUTTON = (
  <ToolbarButton className={capsuleVariants({ variant: 'plain' })} size="icon-sm" variant="ghost" />
);

const DISABLED_ICON_BUTTON = (
  <ToolbarButton
    className={capsuleVariants({ variant: 'plain' })}
    disabled
    size="icon-sm"
    variant="ghost"
  />
);

const LEVEL_BUTTON = (
  <ToolbarButton
    className={cn(capsuleVariants({ variant: 'plain' }), 'w-9 px-0 tabular-nums')}
    size="sm"
    variant="ghost"
  />
);

export interface CanvasToolbarProps {
  readonly mode: CanvasMode;
  readonly onAction: (action: CanvasAction) => void;
  readonly onPresent: () => void;
  // The cards that a person put into the presentation. Zero stands for all of them.
  readonly chosenCount: number;
}

function describePresentation(chosenCount: number): string {
  if (chosenCount === 0) {
    return 'Present all states';
  }

  return chosenCount === 1 ? 'Present 1 state' : `Present ${chosenCount} states`;
}

export function CanvasToolbar(props: CanvasToolbarProps): JSX.Element {
  const { mode, onAction, onPresent, chosenCount } = props;
  const zoom = useStore(({ transform }) => transform[2]);
  const level = `${Math.round(zoom * PERCENT)}%`;

  return (
    <Toolbar
      aria-label="Canvas"
      className="pointer-events-auto flex items-center gap-0.5 rounded-full bg-toolbar p-1 shadow-raised"
    >
      <ModeToggle mode={mode} onChange={onAction} />
      <Separator className="mx-0.5 my-1" orientation="vertical" />

      <Tooltip>
        <TooltipTrigger
          aria-label="Zoom out"
          render={zoom <= MIN_ZOOM ? DISABLED_ICON_BUTTON : ICON_BUTTON}
          onClick={() => {
            onAction('zoom-out');
          }}
        >
          <BoardIcon symbol="minus" />
        </TooltipTrigger>

        <ToolHint label="Zoom out" shortcut="-" />
      </Tooltip>

      <Tooltip>
        <TooltipTrigger
          aria-label={`Zoom to 100%, now ${level}`}
          render={LEVEL_BUTTON}
          onClick={() => {
            onAction('zoom-reset');
          }}
        >
          {level}
        </TooltipTrigger>

        <ToolHint label="Zoom to 100%" shortcut="⇧0" />
      </Tooltip>

      <Tooltip>
        <TooltipTrigger
          aria-label="Zoom in"
          render={zoom >= MAX_ZOOM ? DISABLED_ICON_BUTTON : ICON_BUTTON}
          onClick={() => {
            onAction('zoom-in');
          }}
        >
          <BoardIcon symbol="plus" />
        </TooltipTrigger>

        <ToolHint label="Zoom in" shortcut="+" />
      </Tooltip>

      <Tooltip>
        <TooltipTrigger
          aria-label="Fit all states"
          render={ICON_BUTTON}
          onClick={() => {
            onAction('fit-all');
          }}
        >
          <BoardIcon symbol="arrow.up.left.and.down.right.magnifyingglass" />
        </TooltipTrigger>

        <ToolHint label="Fit all states" shortcut="⇧1" />
      </Tooltip>

      <Separator className="mx-0.5 my-1" orientation="vertical" />

      <Tooltip>
        <TooltipTrigger
          aria-label={describePresentation(chosenCount)}
          render={ICON_BUTTON}
          onClick={onPresent}
        >
          <BoardIcon symbol="play" />
        </TooltipTrigger>

        <ToolHint label={`${describePresentation(chosenCount)} and move with`} shortcut="← →" />
      </Tooltip>

      <Tooltip>
        <TooltipTrigger
          aria-label="Search"
          render={ICON_BUTTON}
          onClick={() => {
            onAction('search');
          }}
        >
          <BoardIcon symbol="magnifyingglass" />
        </TooltipTrigger>

        <ToolHint label="Search" shortcut={readSearchShortcut()} />
      </Tooltip>
    </Toolbar>
  );
}
