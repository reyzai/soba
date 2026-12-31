import type { Canvas } from './canvas.ts';
import type { Screen, Stories } from './screens.ts';
import type { BoardChanges } from './state-changes.ts';
import type { View } from './view.ts';

import { toCanvas } from './canvas.ts';
import { toFlowCanvas, toSelectionCanvas } from './flow-canvas.ts';
import { readPlaceHash, toPlaceHref, toTitle } from './place.ts';
import { useCommentAddress } from './use-comment-address.ts';
import { useLeaderPlace } from './use-leader-place.ts';
import { usePlace } from './use-place.ts';

interface OpenCanvas {
  readonly canvas: Canvas | undefined;
  readonly pickedState: string | null;
  // Undefined on a board without stories.
  readonly screen: Screen | undefined;
}

interface CanvasSource {
  readonly changes: BoardChanges | null;
  readonly stories: Stories | undefined;
  readonly view: View;
}

// The canvas that the address names. The address goes where the followed person goes.
export function useOpenCanvas({ changes, stories, view }: CanvasSource): OpenCanvas {
  const { flows = [], screens = [] } = stories ?? {};

  useCommentAddress(stories);

  const visited = usePlace();
  const flow = flows.find(({ name }) => name === visited.flow);
  // Without its flow, the link still opens the screen that it names.
  const place = { ...visited, flow: flow?.name ?? null };
  // A screen that is gone opens only for a page from before.
  const removedScreens = place.sideBySide === 'version' ? (changes?.removedScreens ?? []) : [];

  const screen =
    [...screens, ...removedScreens].find(({ path }) => toTitle(path) === place.screen) ??
    screens[0];

  useLeaderPlace((followed) => {
    // The Back button keeps the own places of this person.
    const href = toPlaceHref(followed);

    if (href !== readPlaceHash()) {
      location.replace(href);
    }
  });

  const screenCanvas = screen && toCanvas(screen, place, { changes, view });
  const isMixed = screenCanvas?.sideBySide === null;
  const selection = toSelectionCanvas(place.selection ?? [], { place, screens, view });

  // Without any of its states, the link opens the board as a link to a flow that is gone does.
  if (isMixed && selection.cards.length > 0) {
    return {
      canvas: selection,
      pickedState: selection.pickedState,
      screen: screens.find(({ path }) => toTitle(path) === selection.screen),
    };
  }

  return {
    canvas:
      isMixed && flow !== undefined ? toFlowCanvas(flow, { place, screens, view }) : screenCanvas,
    pickedState: place.state,
    screen,
  };
}
