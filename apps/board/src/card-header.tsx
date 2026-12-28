import type { JSX, ReactNode } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Tooltip, TooltipTrigger } from '@soba/ui/components/ui/tooltip';

import type { CanvasCard } from './canvas.ts';
import type { SideBySide } from './view.ts';

import { useBoard } from './board-context.ts';
import { cardButtonVariants } from './card-button-variants.ts';
import { CardMenu } from './card-menu.tsx';
import { visitPlace } from './place.ts';
import { ToolHint } from './tool-hint.tsx';

export interface CardHeaderProps {
  readonly card: CanvasCard;
  // What stands beside the name.
  readonly children: ReactNode;
  // The cards of a flow come from several screens, so each one says which.
  readonly isInFlow: boolean;
  // The link to the card on the board. Side by side, no card has one.
  readonly href: string | undefined;
  readonly isInPresentation: boolean;
  readonly onSideBySide: (card: CanvasCard, sideBySide: SideBySide) => void;
  readonly onFullView: (name: string) => void;
  readonly onPresentationChange: (name: string, isInPresentation: boolean) => void;
}

// The name of a card, and what a person does with it. It keeps its size on the screen, and it ends where
// its card ends.
export function CardHeader(props: CardHeaderProps): JSX.Element {
  const { card, children, href, isInFlow, isInPresentation } = props;
  const { onSideBySide, onFullView, onPresentationChange } = props;
  const { id, label, name, screen, url } = card;
  const { changes } = useBoard();

  return (
    <header
      className="absolute bottom-full left-0 flex h-7 origin-bottom-left items-center gap-1.5"
      style={{
        transform: 'scale(calc(1 / var(--label-zoom)))',
        width: 'calc(100% * var(--label-zoom))',
      }}
    >
      <h2
        className="min-w-0 truncate text-sm font-medium"
        title={isInFlow ? `${screen} / ${label}` : undefined}
      >
        {href === undefined ? (
          label
        ) : (
          <a
            className="rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring"
            href={href}
            onClick={() => {
              visitPlace(href);
            }}
          >
            {label}
          </a>
        )}
      </h2>

      {isInPresentation && (
        <span className="flex shrink-0 text-muted-foreground">
          <BoardIcon symbol="play" />
          <span className="sr-only">In the presentation</span>
        </span>
      )}

      {/* A few letters of the screen say nothing. Without room for more, it wraps to a line that nobody sees. */}
      {isInFlow && (
        <span className="flex h-5 max-w-max min-w-0 flex-1 basis-0 flex-wrap overflow-hidden text-sm text-muted-foreground before:h-5 before:w-0">
          <span className="max-w-max grow basis-24 truncate">{screen}</span>
        </span>
      )}

      {children}

      {/* A small card needs its width for the name, so only the keyboard finds the buttons until they show.
          An open menu keeps them in place. It opens with the press, which the canvas takes everywhere
          outside `nopan`. */}
      <span className="nopan sr-only flex shrink-0 rounded-full bg-toolbar shadow-raised group-focus-within/state:not-sr-only group-hover/state:not-sr-only has-data-popup-open:not-sr-only">
        <CardMenu
          isInPresentation={isInPresentation}
          name={name}
          hasVersions={changes?.baselineStates.has(id) === true}
          onSideBySide={(sideBySide) => {
            onSideBySide(card, sideBySide);
          }}
          onPresentationChange={(isIn) => {
            onPresentationChange(name, isIn);
          }}
        />

        <Tooltip>
          <TooltipTrigger
            aria-label={`Show ${name} in full view`}
            className={cardButtonVariants()}
            onClick={() => {
              onFullView(name);
            }}
          >
            <BoardIcon symbol="arrow.up.left.and.arrow.down.right" />
          </TooltipTrigger>

          <ToolHint label="Full view" shortcut="F" />
        </Tooltip>

        <a
          aria-label={`Open ${name} in a new tab`}
          className={cardButtonVariants()}
          href={url}
          rel="noreferrer"
          target="_blank"
        >
          <BoardIcon symbol="arrow.up.right" />
        </a>
      </span>
    </header>
  );
}
