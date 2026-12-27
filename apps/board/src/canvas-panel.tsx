import type { JSX } from 'react';

import { Panel } from '@xyflow/react';

import type { CanvasToolbarProps } from './canvas-toolbar.tsx';
import type { CanvasCard } from './canvas.ts';
import type { SideBySide } from './view.ts';

import { CanvasNote } from './canvas-note.tsx';
import { CanvasToolbar } from './canvas-toolbar.tsx';
import { FullViewHeader } from './full-view-header.tsx';
import { TextBar } from './text-bar.tsx';

function describeUnloadedCards(count: number): string | null {
  if (count === 0) {
    return null;
  }

  return count === 1
    ? '1 page is empty, to save memory. Zoom in or move to load it.'
    : `${count} pages are empty, to save memory. Zoom in or move to load them.`;
}

interface CanvasPanelProps extends CanvasToolbarProps {
  // The card whose page fills the window.
  readonly fullViewCard: CanvasCard | undefined;
  readonly sideBySide: SideBySide | null;
  // The cards that a person reaches with the arrow keys, in their order.
  readonly slideNames: readonly string[];
  // Null while a page fills the window, which says it over the page.
  readonly slideNote: string | null;
  // What a screen reader hears with each slide.
  readonly slideTitle: string | null;
  // How many cards in view have no page, to save memory.
  readonly unloadedCount: number;
}

// The toolbar at the bottom of the canvas, what the canvas says above it, and the header of the full view.
export function CanvasPanel(props: CanvasPanelProps): JSX.Element {
  const { chosenCount, fullViewCard, mode, onAction, onPresent, sideBySide, slideNames } = props;
  const { slideNote, slideTitle, unloadedCount } = props;

  return (
    <>
      <Panel
        className="pointer-events-none! m-4 flex flex-col items-center gap-2"
        data-panel-align="center"
        position="bottom-center"
        onMouseDown={(event) => {
          // The focus stays where it is, so Space gives the Hand mode also after a press here.
          event.preventDefault();
        }}
      >
        <output className="sr-only">{slideTitle}</output>
        <CanvasNote text={slideNote} />
        <CanvasNote text={describeUnloadedCards(unloadedCount)} />
        {mode === 'text' && <TextBar />}

        <CanvasToolbar
          mode={mode}
          chosenCount={chosenCount}
          onAction={onAction}
          onPresent={onPresent}
        />
      </Panel>

      {fullViewCard && (
        <FullViewHeader
          card={fullViewCard}
          isFirst={fullViewCard.name === slideNames[0]}
          isLast={fullViewCard.name === slideNames.at(-1)}
          onAction={onAction}
          sideBySide={sideBySide}
        />
      )}
    </>
  );
}
