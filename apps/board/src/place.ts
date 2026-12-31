import type { ScreenSize } from './screen-size.ts';
import type { SideBySide } from './view.ts';

import {
  FLOW_KEY,
  SCREEN_KEY,
  SELECTION_KEY,
  STATE_KEY,
  toFlowHref,
  toScreenHref,
  toSelectionHref,
  toStateHref,
  toTitle,
} from './place-href.ts';
import { SIDE_BY_SIDE, VIEW } from './view.ts';

export { toFlowHref, toScreenHref, toStateHref, toTitle } from './place-href.ts';

const SIDE_BY_SIDE_KEY = 'side-by-side';
const SIZE_KEY = 'size';

// The folder of the flows in the names that the board shows.
export const FLOWS_TITLE = 'Flows';

// What the board writes over the states that an address picks.
export const SELECTION_TITLE = 'Selected states';

export interface Place {
  // The name of the open flow. Its canvas shows states of several screens.
  readonly flow: string | null;
  // Set while the state stands side by side.
  readonly sideBySide: SideBySide | null;
  readonly screen: string | null;
  // The IDs of the states that the canvas shows alone, for example the ones that an agent picked. None on any other
  // canvas.
  readonly selection?: readonly string[];
  readonly state: string | null;
}

type ScreenPlace = Place & Readonly<Record<'screen', string>>;

// The hash of the address names the open screen or flow, and the state that the person picked.
export function readPlace(hash = location.hash): Place {
  const place = new URLSearchParams(hash.slice(1));
  const { data: sideBySide = null } = SIDE_BY_SIDE.safeParse(place.get(SIDE_BY_SIDE_KEY));

  return {
    flow: place.get(FLOW_KEY),
    sideBySide,
    screen: place.get(SCREEN_KEY),
    selection: [...new Set(place.getAll(SELECTION_KEY))],
    state: place.get(STATE_KEY),
  };
}

// The place in the address, without the size. A link of the board names no size.
export function readPlaceHash(): string {
  const place = new URLSearchParams(location.hash.slice(1));

  place.delete(SIZE_KEY);

  return place.size === 0 ? '' : `#${place.toString()}`;
}

// Null for an address that names no size.
export function readSize(): ScreenSize | null {
  const text = new URLSearchParams(location.hash.slice(1)).get(SIZE_KEY);

  return VIEW.shape.viewport.safeParse(text).data ?? null;
}

// A copied address opens the same size for each person. The new address takes the place of the open one, so the
// Back button gets no step, and no event tells it.
export function writeSize({ name }: ScreenSize): void {
  const place = new URLSearchParams(location.hash.slice(1));

  if (place.get(SIZE_KEY) !== name) {
    place.set(SIZE_KEY, name);
    history.replaceState(history.state, '', `${location.pathname}${location.search}#${place}`);
  }
}

// The names that the picked card can have. In a flow or a selection, two screens can have a state of the same name, so a
// card there also has the title of its screen. A link to a flow that is gone opens the screen alone. Side
// by side, each card shows the picked state.
export function listPickedCards(): readonly string[] {
  const { flow, selection = [], sideBySide, screen, state } = readPlace();

  if (sideBySide !== null || state === null) {
    return [];
  }

  return flow === null && selection.length === 0
    ? [state]
    : [toTitle([screen ?? '', state]), state];
}

// The address of a canvas with states of several screens. Null for the canvas of one screen.
function toMixedHref({ flow, selection = [] }: Pick<Place, 'flow' | 'selection'>): string | null {
  if (selection.length > 0) {
    return toSelectionHref(selection);
  }

  return flow === null ? null : toFlowHref(flow);
}

export function toPlaceHref({ sideBySide, screen, state, ...canvas }: ScreenPlace): string {
  const mixedHref = toMixedHref(canvas);

  if (state === null) {
    return mixedHref ?? toScreenHref(screen);
  }

  const stateHref = toStateHref(screen, state);
  const href = mixedHref === null ? stateHref : `${mixedHref}&${stateHref.slice(1)}`;

  return sideBySide === null ? href : `${href}&${SIDE_BY_SIDE_KEY}=${sideBySide}`;
}

// Two people see the same canvas only when its name is the same. A state side by side has its own.
export function toCanvasName(place: ScreenPlace): string {
  const { flow, selection = [], sideBySide, screen, state } = place;

  if (sideBySide !== null) {
    return toTitle([screen, state ?? '', sideBySide]);
  }

  if (selection.length > 0) {
    return toTitle([SELECTION_TITLE, ...selection]);
  }

  return flow === null ? screen : toTitle([FLOWS_TITLE, flow]);
}

// A link to the open place changes no hash, so the canvas hears of it through this event.
export function visitPlace(href: string): void {
  if (readPlaceHash() === href) {
    globalThis.dispatchEvent(new HashChangeEvent('hashchange'));

    return;
  }

  location.hash = href;
}
