import type { AnchorPoint } from '@soba/bridge';
import type { JSX } from 'react';

import type { CanvasCard } from './canvas.ts';
import type { CanvasMode } from './use-canvas-mode.ts';
import type { SideBySide } from './view.ts';

import { BoardContext, useBoard } from './board-context.ts';
import { PageComments } from './page-comments.tsx';
import { PageTexts } from './page-texts.tsx';

interface CardOverlaysProps {
  readonly card: CanvasCard;
  // Undefined while the page loads.
  readonly frame: HTMLIFrameElement | undefined;
  readonly isCoverTarget: boolean;
  readonly isFullView: boolean;
  readonly mode: CanvasMode;
  // Undefined without a picture.
  readonly picturePoints: readonly AnchorPoint[] | undefined;
  readonly sideBySide: SideBySide | null;
}

// What the board shows over the page of a card: its comments, and the texts that a person can change.
export function CardOverlays(props: CardOverlaysProps): JSX.Element | null {
  const { card, frame, isCoverTarget, isFullView, mode, picturePoints, sideBySide } = props;
  const { isBaseline, name, screen, state, url, view } = card;
  const board = useBoard();

  // A comment and a new text are about the page now.
  if (isBaseline) {
    return null;
  }

  return (
    <BoardContext value={{ ...board, view }}>
      <PageComments
        card={name}
        frame={frame}
        isCoverTarget={isCoverTarget || isFullView}
        isFullView={isFullView}
        mode={mode}
        picturePoints={picturePoints}
        screen={screen}
        sideBySide={sideBySide}
        state={state}
      />

      {board.hasTexts && (
        <PageTexts
          card={name}
          frame={frame}
          isOn={mode === 'text' && !isFullView}
          isTarget={isCoverTarget}
          storyUrl={url}
        />
      )}
    </BoardContext>
  );
}
