import type { Participant } from './room-state.ts';

import { FLOWS_TITLE, SELECTION_TITLE, toTitle } from './place.ts';

// A card of a flow has the title of its screen in its name.
export function describePlace({ place }: Participant): string {
  if (place === null) {
    return 'Opens the board';
  }

  const { flow, fullViewCard, screen, sideBySide, state } = place;
  // Side by side, each card shows the picked state.
  const shownState = sideBySide === null ? (fullViewCard ?? state) : state;

  if (flow === SELECTION_TITLE && sideBySide === null) {
    return fullViewCard ?? SELECTION_TITLE;
  }

  if (flow !== null && sideBySide === null) {
    return fullViewCard ?? toTitle(state === null ? [FLOWS_TITLE, flow] : [screen, state]);
  }

  return shownState === null ? screen : `${screen} / ${shownState}`;
}
