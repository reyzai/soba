import type { CanvasAction } from '@soba/bridge';
import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@soba/ui/components/ui/breadcrumb';
import { Button } from '@soba/ui/components/ui/button';
import { Tooltip, TooltipTrigger } from '@soba/ui/components/ui/tooltip';
import { cn } from '@soba/ui/lib/utils';
import { useEffect, useRef } from 'react';

import type { CanvasCard } from './canvas.ts';
import type { SideBySide } from './view.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { openLayer } from './layers.ts';
import { SizeToggle } from './size-toggle.tsx';
import { ThemeAndLanguage } from './theme-and-language.tsx';
import { ToolHint } from './tool-hint.tsx';

const EXIT_BUTTON = <Button className={capsuleVariants()} size="icon-sm" variant="ghost" />;

const STEP_BUTTON = (
  <Button
    className={capsuleVariants({ variant: 'plain' })}
    focusableWhenDisabled
    size="icon-sm"
    variant="ghost"
  />
);

const DISABLED_STEP_BUTTON = (
  <Button
    className={cn(
      capsuleVariants({ variant: 'plain' }),
      'aria-disabled:pointer-events-none aria-disabled:opacity-50',
    )}
    disabled
    focusableWhenDisabled
    size="icon-sm"
    variant="ghost"
  />
);

interface FullViewHeaderProps {
  readonly card: CanvasCard;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly onAction: (action: CanvasAction) => void;
  readonly sideBySide: SideBySide | null;
}

// The title bar over a page that fills the window. The page is in the top layer, so this row is there too.
export function FullViewHeader(props: FullViewHeaderProps): JSX.Element {
  const { card, isFirst, isLast, onAction, sideBySide } = props;
  const layer = useRef<HTMLElement>(null);

  useEffect(() => {
    if (layer.current !== null) {
      openLayer(layer.current);
    }
  }, []);

  return (
    <section
      aria-label="Full view"
      className="fixed inset-x-0 top-0 bottom-auto h-titlebar-row w-full max-w-none items-center gap-2 border-b border-border bg-window px-4 pl-titlebar-start text-foreground select-none open:flex"
      data-layer="full-view-header"
      data-tauri-drag-region="deep"
      popover="manual"
      ref={layer}
    >
      <Tooltip>
        <TooltipTrigger
          aria-label="Exit full view"
          render={EXIT_BUTTON}
          onClick={() => {
            onAction('full-screen');
          }}
        >
          <BoardIcon symbol="arrow.down.right.and.arrow.up.left" />
        </TooltipTrigger>

        <ToolHint label="Exit full view" shortcut="Esc" />
      </Tooltip>

      <Breadcrumb aria-label="Open page" className="min-w-0 flex-auto">
        <BreadcrumbList className="flex-nowrap font-medium">
          <BreadcrumbItem className="block min-w-0 truncate">{card.screen}</BreadcrumbItem>
          <BreadcrumbSeparator>/</BreadcrumbSeparator>

          <BreadcrumbItem className="block min-w-0 truncate">
            <BreadcrumbPage className="font-medium">
              {sideBySide === null ? card.state : `${card.state}, ${card.label}`}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex">
        <Tooltip>
          <TooltipTrigger
            aria-label="Previous state"
            render={isFirst ? DISABLED_STEP_BUTTON : STEP_BUTTON}
            onClick={() => {
              onAction('previous-state');
            }}
          >
            <BoardIcon symbol="chevron.left" />
          </TooltipTrigger>

          <ToolHint label="Previous state" shortcut="←" />
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            aria-label="Next state"
            render={isLast ? DISABLED_STEP_BUTTON : STEP_BUTTON}
            onClick={() => {
              onAction('next-state');
            }}
          >
            <BoardIcon symbol="chevron.right" />
          </TooltipTrigger>

          <ToolHint label="Next state" shortcut="→" />
        </Tooltip>
      </div>

      {sideBySide !== 'viewport' && <SizeToggle />}
      <ThemeAndLanguage sideBySide={sideBySide} />
    </section>
  );
}
