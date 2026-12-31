import { useCallback } from 'react';

import type { Canvas, CanvasCard } from './canvas.ts';
import type { StateFlowNode } from './state-node.tsx';
import type { CanvasMode } from './use-canvas-mode.ts';
import type { CanvasPages } from './use-canvas-pages.ts';
import type { FullView } from './use-full-view.ts';
import type { Slides } from './use-slides.ts';
import type { SideBySide } from './view.ts';

import { findPickedCard } from './canvas.ts';
import { toPlaceHref, visitPlace } from './place.ts';

export interface StateNodesOptions {
  readonly canvas: Canvas;
  readonly coverTarget: string | undefined;
  readonly fullView: Pick<FullView, 'enterFullView' | 'fullViewCard' | 'slideNote'>;
  readonly mode: CanvasMode;
  readonly pages: CanvasPages;
  readonly slides: Pick<Slides, 'isChosen' | 'setIsChosen'>;
}

// The cards as the nodes of React Flow. Most changes are about one card, so the data of the others keeps
// each of its values, and they do not render again.
export function useStateNodes(options: StateNodesOptions): StateFlowNode[] {
  const { canvas, coverTarget, fullView, mode, pages, slides } = options;
  const { loads, pictures, places } = pages;
  const { addressFlow: flow, addressSelection: selection, cards, name: canvasName, steps } = canvas;
  const { readFrameKey, results, setFrame, unloadedNames, wake } = loads;
  const { enterFullView, fullViewCard, slideNote } = fullView;

  const showSideBySide = useCallback(
    ({ screen, state }: CanvasCard, sideBySide: SideBySide) => {
      visitPlace(toPlaceHref({ flow, screen, selection, sideBySide, state }));
    },
    [flow, selection],
  );

  // Side by side, each card shows the picked state. The cards that compare the sizes keep them.
  function isResizable(card: CanvasCard): boolean {
    return canvas.sideBySide === null
      ? card === findPickedCard(canvas)
      : canvas.sideBySide !== 'viewport';
  }

  return cards.map((card) => {
    const { name, screen, state, view } = card;
    const { fillsWindow, width: pageWidth } = view.viewport;
    const picture = pictures.get(name);
    const { height = 0, width = 0, x = 0, y = 0 } = places.cards.get(name) ?? {};

    return {
      // A pin or a hint at the edge of a page stands over the next card.
      className: 'hover:z-1! has-focus-visible:z-1!',
      data: {
        canvasName,
        card,
        frameKey: readFrameKey(name),
        href:
          canvas.sideBySide === null
            ? toPlaceHref({ flow, screen, selection, sideBySide: null, state })
            : undefined,
        isInFlow: steps.length > 0,
        isCoverTarget: name === coverTarget,
        isFullView: name === fullViewCard,
        isInPresentation: slides.isChosen(name),
        isResizable: isResizable(card),
        isUnloaded: unloadedNames.has(name),
        maxPageWidth: fillsWindow ? undefined : pageWidth,
        mode,
        onFullView: enterFullView,
        onPresentationChange: slides.setIsChosen,
        onSideBySide: showSideBySide,
        onWake: wake,
        pictureImage: picture?.image,
        pictureKey: picture?.key ?? '',
        picturePageId: picture?.pageId ?? '',
        picturePoints: picture?.points,
        pictureState: picture?.state ?? 'none',
        result: results.get(name),
        setFrame,
        sideBySide: canvas.sideBySide,
        slideNote: name === fullViewCard ? slideNote : null,
      },
      height,
      id: name,
      // Without it React Flow measures the cards again after each render, and draws no arrow until then.
      measured: { height, width },
      position: { x, y },
      type: 'state',
      width,
    };
  });
}
